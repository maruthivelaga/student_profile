# Manual cutover after explicit legacy-reference approval

Use the existing fully migrated v4 database and run
`local-183c956c37876f9d88138408`. No new database, schema setup or recopy is needed
for this workflow update. Its mapping fingerprint is unchanged. Neither PM2
`online` nor old MongoDB log lines prove that a backend is serving requests.

The repository changes do not connect to the VPS, enable writes, restart PM2 or
deploy anything. Run the following yourself on the server, one step at a time.

## Approve the existing run

1. Preserve the original release/configuration, MongoDB and independent backups.
   Copy recovery export off the VPS and test restoration in an isolated database.
   Pause all relevant application/job writers and maintain the freeze. If source
   data changed after copying, approval must fail; do not bypass that failure.
2. Commit/push this workflow fix, pull it on the server and rebuild:

   ```bash
   cd ~/actions-runner-student/_work/student_profile/student_profile/backend
   npm install --include=dev
   npm run build
   ```

3. Keep the existing two SERVER_MIGRATION_* URI values pointing at the original
   source and the successfully migrated destination. Keep APP_ALLOW_WRITES empty.
   Do not run schema, migrate or resume again. Execute:

   ```bash
   node scripts/migration/server.js approve --confirm-ready --approve-run local-183c956c37876f9d88138408 --accept-legacy-reference-count 31 --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans --preserve-legacy-profile-orphans
   ```

   This performs the existing connection/identity/grant checks, acquires the
   migration session lock and fence, checks run/source/manifest/fingerprint, and
   revalidates all records and hashes. It refuses any data mismatch or an actual
   unresolved count different from 31. Both per-type opt-ins remain required.
   Approval updates only existing migration metadata and writes a private report;
   source records remain read-only. The role must already be allowed to insert/
   update migration.approvals and update migration.runs; permissions are not
   automatically granted. Success is `RUN_APPROVED_WITH_LEGACY_REFERENCES`.
   This records `approved_with_legacy_references`, not an ordinary clean approval.
   Approved runs are immutable to migration/resumption/revalidation commands.
   Repeating approval is refused; it does not recopy anything.

## Prepare runtime permissions and private configuration

Use a dedicated existing runtime login, separate from the migration owner. An
administrator can grant its required privileges with these SQL templates, replacing
the database and role identifiers. Never paste passwords into chat or SQL logs.

```sql
GRANT CONNECT ON DATABASE YOUR_MIGRATED_DATABASE TO YOUR_RUNTIME_ROLE;
GRANT USAGE ON SCHEMA app,migration TO YOUR_RUNTIME_ROLE;
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA app TO YOUR_RUNTIME_ROLE;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA app TO YOUR_RUNTIME_ROLE;
GRANT SELECT ON migration.runs,migration.approvals TO YOUR_RUNTIME_ROLE;
```

No superuser, schema-owner, MongoDB write or migration-metadata write privileges
are needed for runtime. These grants do not enable writes in application policy.
If no runtime account exists, its creation/password configuration is a separate
administrator operation. Keep PostgreSQL published only on localhost:4829.

Set these values privately in the deployed backend `.env` (or the private PM2
configuration you actually use), using the SAME database as the successful migration:

```dotenv
DATABASE_DRIVER=postgres
DATABASE_URL="postgresql://YOUR_RUNTIME_ROLE:URL_ENCODED_PASSWORD@localhost:4829/YOUR_MIGRATED_DATABASE"
PG_APPROVED_RUN_ID=local-183c956c37876f9d88138408
PG_ACCEPTED_LEGACY_REFERENCE_COUNT=31
PG_POOL_MAX=5
APP_ALLOW_WRITES=
AUTO_SEED=false
AUTO_WARMUP_SCORES=false
```

Preserve JWT secrets, uploads, API port and other application settings. Keep the
private `.env` at mode 0600 and out of Git. Do not set SERVER_MIGRATION_MODE,
SERVER_MIGRATION_PROFILE_FILE or rehearsal mode/profile variables for the app.
The two migration URI inputs may stay private for operator commands; they are
not the application's DATABASE_URL.

Runtime requires the approval row, exact run ID, current mapping fingerprint,
exception approval status and explicit accepted count. The count is a maximum:
it may decrease through legitimate updates, but must never exceed 31. Missing
approval/acceptance, wrong run/version or excessive counts prevents listening.
Source data is not accessed during PostgreSQL runtime startup. The exception
does not change the explicit application-write gate.

## Restart read-only and verify

PM2 can retain old environment values even after editing `.env`. From the deployed
backend directory, the following refreshes only the `profile` application using
the private dotenv values without printing them, and forces writes disabled:

```bash
node -e 'const fs=require("fs");const cfg=require("dotenv").parse(fs.readFileSync(".env"));if(cfg.APP_ALLOW_WRITES)throw Error("Keep APP_ALLOW_WRITES empty");const r=require("child_process").spawnSync("pm2",["restart","profile","--update-env"],{env:{...process.env,...cfg,APP_ALLOW_WRITES:""},stdio:"inherit"});process.exit(r.status??1);'
curl -sS --max-time 5 http://127.0.0.1:6002/health
pm2 logs profile --lines 30 --nostream
```

Do not share full logs, environments, URLs, secrets or student records. The
expected startup message is `PostgreSQL connected; explicit legacy-reference
approval verified`. Safe failure codes identify missing approval/acceptance,
exceeded count, connection refusal, invalid authentication or denied permissions.
An HTTP health response alone does not validate business behavior. Check existing
accounts, authorization, dashboards, marks/attendance, profile displays and proof
URLs; some flows that create/update state are intentionally blocked read-only.
Do not restart/change unrelated services or the shared PostgreSQL container.

The deployment workflow restores `backend/.env` from
`/root/student_profile_server.env`. After successful read-only verification,
preserve that file for rollback and update the authoritative private copy so the
next deployment does not restore stale settings:

```bash
cp -n /root/student_profile_server.env /root/student_profile_server.before-pg.env
chmod 600 /root/student_profile_server.before-pg.env
install -m 600 .env /root/student_profile_server.env
```

If the authoritative file does not exist or another deployment manager owns it,
stop and verify that configuration source rather than guessing. Do not commit
either private file. APP_ALLOW_WRITES stays empty in the copied configuration.

Writes stay disabled in all steps above. Enabling APP_ALLOW_WRITES with
`I_APPROVE_POSTGRES_WRITES` is a separate, explicit operator cutover decision after
read-only checks, restore verification and rollback review. Do not enable it to
hide a failed test. No automation introduced here enables it.

Before PostgreSQL writes, rollback can restore the saved original release and
private configuration. After PostgreSQL writes, MongoDB is stale: restoring the
old configuration alone would lose new changes. Retain the PostgreSQL journal,
backups and recovery exports and plan reconciliation; never overwrite original
MongoDB automatically.

## Offline verification

Backend build and full test suite: 82 passed, 0 failed, 1 gated remote test skipped
(83 total). The extended synthetic PostgreSQL test checks fresh validation, exact
source/run/count, rejected mismatched counts, independent runtime opt-in,
wrong run/version rejection, immutable approved exception runs, recovery after
approval and APP_ALLOW_WRITES remaining empty. Existing lock-loss, data-preservation
and API regression tests remain passing. The approval helper uses the existing
session fence in production; the synthetic approval test injects a lock wrapper.
Real-database approval and runtime startup remain operator checks, not completed
by these tests. Mapping fingerprints compared equal to the pre-change Git version.
No schema creation, data migration, production connection, restart or cutover was
performed by the coding agent. `git diff --check` passed.
