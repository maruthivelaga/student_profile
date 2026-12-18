# Manual installation, rehearsal, migration and rollback

For the operator-run localhost MongoDB-to-PostgreSQL script and exact commands,
start with [SERVER_LOCAL_MIGRATION.md](SERVER_LOCAL_MIGRATION.md).

All commands below are for the operator to review and execute. The coding agent does
not access the VPS, install PostgreSQL, manage users/services, run backups or deploy.
The original MongoDB service, configuration, database and storage directory must remain
unchanged. No MongoDB stop/restart, account creation, topology conversion or cleanup is
part of this procedure. PostgreSQL 15 or newer is required by the generated DDL.

## 1. Establish capacity and a recoverable baseline yourself

Run read-only host checks in your own terminal:

```sh
cat /etc/os-release
uname -m
nproc
uptime
free -m
vmstat 1 5
df -hT
df -i
ps -eo pid,comm,%cpu,%mem,rss --sort=-rss | head -25
systemctl is-active mongod
systemctl show mongod -p ActiveState -p SubState -p MainPID -p FragmentPath
mongod --version
ss -lnt
command -v psql
psql --version
```

Inspect MongoDB's effective bind address, port and storage path from its existing
configuration/service arguments, without printing credentials or environment dumps.
Measure that resolved storage path with `du -sh -- /actual/mongodb/storage/path`.
Inspect PM2, Nginx, Docker, timers, crontabs, the self-hosted CI runner, Atlas backup
scheduler and standalone import scripts privately. Avoid `pm2 env`, `pm2 jlist`, raw
`docker inspect`, full environment dumps and commands displaying secret-bearing URIs.
Record service resource peaks during normal and busy periods, not only one idle sample.

Record actual MongoDB database identity from the running application's private
configuration. The repository previously mixed MONGO_URI/MONGODB_URI and three database
defaults. Never choose the source database from a guessed default. Use an already
available authenticated read-only account; the utility refuses write-capable credentials.
If none exists, arrange an approved independent snapshot/account yourself before proceeding.

Verify an independent, encrypted backup and the uploaded proof/document files exist.
Record backup destination, timestamp, completeness, checksums and restore-test evidence.
A mutable Atlas mirror and untested JSON directory do not establish recoverability.
Restore-test only in a separate environment/database, never into the original database.
A plain filesystem copy of a running MongoDB storage directory is not a verified backup.
For a standalone source, arrange an application write freeze for a consistent logical
backup. Replica-set backup consistency/oplog permissions require topology-specific review.

Capacity worksheet, per filesystem:

```text
additional_space = measured_PostgreSQL_tables_and_indexes
                 + measured_canonical_source_archive_and_indexes
                 + measured_WAL_peak + temporary_workspace
                 + independent_backup_copies + recovery_export_space
                 + growth_and_operating_headroom
```

Measure these in rehearsal with a representative snapshot; do not infer gigabytes from
student counts or compressed WiredTiger storage. Source archives and the application
change journal intentionally add storage. Preserve both until a reviewed retention plan
exists. If safe capacity is unavailable, provision separate storage rather than deleting
MongoDB, shrinking its files or reducing backups.

## 2. Install PostgreSQL alongside MongoDB

Choose packages supported by your actual distribution. The following is a Debian/Ubuntu
example only; do not run it on another distribution or an existing unreviewed cluster:

```sh
sudo apt-get update
sudo apt-get install postgresql postgresql-client
pg_lsclusters
```

Select the installed major version and an unused port. For a **new cluster only**, use
a dedicated persistent path on a verified mount, for example:

```sh
sudo install -d -o postgres -g postgres -m 700 /data/postgresql/REPLACE_MAJOR/student_profile
sudo pg_createcluster REPLACE_MAJOR student_profile \
  --datadir=/data/postgresql/REPLACE_MAJOR/student_profile --port=5432 --start
```

Package installation may create a default cluster. Inspect it first and reuse it if
appropriate; do not create a conflicting second 5432 listener or remove any cluster.
Keep PostgreSQL data outside the repository, PM2 directories, uploads and MongoDB storage.
For other distributions, use their supported equivalent cluster initialization tooling.

Configure only the selected PostgreSQL cluster. Candidate shared-VPS starting settings,
to be reduced or revised based on measured headroom:

```conf
listen_addresses = '127.0.0.1'
port = 5432
password_encryption = 'scram-sha-256'
shared_buffers = 128MB
work_mem = 2MB
maintenance_work_mem = 32MB
autovacuum_work_mem = 16MB
max_connections = 30
max_parallel_workers_per_gather = 0
log_statement = 'none'
log_min_error_statement = 'panic'
log_parameter_max_length = 0
log_parameter_max_length_on_error = 0
```

These are not a total RAM bound: work_mem multiplies by query operations/connections,
and PostgreSQL needs backend/maintenance memory and OS cache. Account for MongoDB,
Node.js, Redis, other tenants, swap, WAL and peak workload. Keep pool size 5 initially
and budget aggregate connections across all PM2 workers. Migration needs at least two
pool slots because its dedicated advisory-lock connection remains open. Use a conservative
WAL/temporary-file budget based on your measured disk space; do not disable fsync,
full_page_writes, autovacuum or synchronous_commit to make migration faster.

In this cluster's `pg_hba.conf`, allow only dedicated database roles over loopback with
SCRAM (and local peer administration if already intended). Do not add a public firewall
allowance or Docker published port. Check the actual listen socket after your PostgreSQL-only
configuration/startup change. Configure startup on reboot through your distribution's
PostgreSQL service. No MongoDB service command is necessary.

## 3. Separate ownership, migration, runtime and recovery credentials

As the PostgreSQL administrator, create fresh roles/database manually. Replace the
database name for each rehearsal or changed source snapshot; never clear an older run.

```sql
CREATE ROLE student_setup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE student_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE student_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE DATABASE student_profile_pg OWNER student_setup;
REVOKE ALL ON DATABASE student_profile_pg FROM PUBLIC;
GRANT CONNECT ON DATABASE student_profile_pg TO student_setup, student_migrator, student_runtime;
```

Use psql's interactive `\password student_setup`, `\password student_migrator` and
`\password student_runtime` prompts; do not place passwords in shell history or SQL files.
Inside the selected database, revoke public CREATE on schema public. Store role-specific
URLs in private files with mode 600. URL-encode password characters. Preserve the original
MongoDB configuration and existing JWT secrets privately. Never copy source secrets into
frontend environment variables. `.env.postgres.example` contains placeholders only.

Build the repository before any migration command:

```sh
cd /your/reviewed/release/backend
npm ci
npm run build
npm test
```

Use separate private, shell-compatible environment files, never committed. For example:

```sh
set -a
. /private/student-profile-setup.env
set +a
export MIGRATION_ALLOW_SCHEMA_SETUP=yes
npm run db:migration:schema:print
npm run db:migration:schema
unset MIGRATION_ALLOW_SCHEMA_SETUP
```

The setup environment's DATABASE_URL uses student_setup. Schema creation is additive;
there are no DROP/TRUNCATE/DELETE statements. Review `schema.sql` before executing.
After setup, grant only these required privileges as the owner/administrator:

```sql
GRANT USAGE ON SCHEMA app, migration TO student_migrator, student_runtime;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA app TO student_migrator;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA migration TO student_migrator;
REVOKE INSERT, UPDATE ON app.change_journal FROM student_migrator;
REVOKE UPDATE ON migration.source_documents, migration.validation_seen, migration.validation_issues FROM student_migrator;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA app TO student_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO student_runtime;
GRANT SELECT ON migration.approvals TO student_runtime;
GRANT SELECT (id, status, mapping_version) ON migration.runs TO student_runtime;
REVOKE UPDATE ON app.change_journal FROM student_runtime;
```

Neither role receives DELETE, TRUNCATE, DDL, superuser, CREATE DATABASE or ownership.
Runtime cannot access the source archive, failures or checkpoints. Use a separately
approved read-only PostgreSQL role with archive/journal SELECT privileges for recovery
exports and capacity checks if desired. Do not put setup/migration credentials in PM2.

## 4. Inspect and rehearse

Your private migration environment must explicitly define DATABASE_URL with the migration
role, MIGRATION_MONGO_URI with the independent read-only source account, the verified
MIGRATION_MONGO_DATABASE, an absolute private MIGRATION_OUTPUT_DIR, MIGRATION_RUN_ID and
PG_POOL_MAX of at least 2. Prefer localhost for both databases. Do not reuse MONGO_URI.

```sh
set -a
. /private/student-profile-migration.env
set +a
npm run db:migration:catalog
npm run db:migration:inspect
npm run db:migration:dry-run
```

Inspect/dry-run do not connect to PostgreSQL. They report actual source collection
names, streamed counts, fields/types, indexes, database stats where authorized, and
unsupported BSON. Dry-run is a source preflight, not proof that all SQL constraints pass.
Inspect unique/partial/sparse/collation/TTL indexes and special collection options.
If source TTL or another autonomous writer can mutate data, use an independent consistent
snapshot; never disable TTL or reconfigure the original MongoDB to satisfy this procedure.

Rehearse on an isolated consistent source snapshot and a fresh destination database.
Copy, validate, exercise APIs, test interruption/resume, run twice, and test recovery.
Do not assume live production documents match declared schemas. Unknown collections,
unsafe numeric mappings, invalid dates, duplicate unique keys and orphan references
must be investigated without repairing the source. Keep failed destinations for review.

## 5. Final source freeze, copy and validation

Notify users/admins of the window yourself. Block every writer: public APIs (including
GET paths with side effects), workers, cron/systemd timers, CI jobs, imports, score
warmup, administrative scripts and pending requests. Preserve uploads. Keep MongoDB
running. Confirm no external writer remains; this flag is operator attestation, not
a script that enforces or detects a complete write freeze.

```sh
export MIGRATION_WRITES_FROZEN=I_CONFIRM_ALL_WRITERS_ARE_BLOCKED
npm run db:migration:execute
npm run db:migration:validate
```

Repeat the same execute command/run to resume after interruption. Never change the
source identity/mapping under an existing run. Changed source data after checkpointing
requires a fresh database/run; there is no destructive reset command. Keep the freeze
through validation, approval, read-only smoke testing and your final write enablement.

The timestamp-adapter update changes the mapping version. Preserve any older partial
run and use a fresh isolated destination/run for the corrected rehearsal; do not
edit its recorded fingerprint to force resumption. See the
[timestamp fix and test report](TIMESTAMP_FIX_AND_TEST_REPORT.md).

Review the private validation report: every source/destination count, archive/content
hash, missing/mismatched/extra/failed record and reference check must pass. Zero source
records in an expected collection is recorded explicitly; it is not invented data.
Validation failure exits nonzero and prevents approval. Only after reviewing a PASS:

```sh
export MIGRATION_APPROVE="$MIGRATION_RUN_ID"
npm run db:migration:approve
unset MIGRATION_APPROVE
```

Approval requires validation under the maintained freeze within the previous 15 minutes.
It records an approval in PostgreSQL only; it does not deploy or switch traffic.

## 6. Manually deploy and enable PostgreSQL

Retain the original release, private configuration, independent backups and all uploads.
The workflow is manually dispatched and no longer runs the legacy MongoDB grade sync.
Do not start Docker's legacy Mongo/Atlas backup services for this cutover.

Set the runtime environment to student_runtime DATABASE_URL, DATABASE_DRIVER=postgres,
PG_APPROVED_RUN_ID matching the approval, existing JWT values, and AUTO_SEED=false.
Leave APP_ALLOW_WRITES blank for read-only checks. Build the backend and frontend;
copy/publish all backend `database/` modules and the `scripts/migration/` directory alongside
dist, because they are runtime dependencies. This repository's Dockerfile copies them.

```sh
npm run build
npm start
```

Start/reload your selected PM2 release manually using your existing configuration.
Verify `/health`, login, token refresh, role dashboards, existing marks/attendance,
profiles/proof URLs, institution searches and placement views. Missing-profile creation
and score persistence can be rejected during read-only checks; test such workflows in
rehearsal rather than enabling writes prematurely. Database readiness/approval is checked
before the HTTP listener starts. Preserve existing reverse-proxy paths.

When satisfied and after your rollback decision:

```sh
export APP_ALLOW_WRITES=I_APPROVE_POSTGRES_WRITES
```

Persist that value in your private PM2 environment and reload your application process
yourself. No source MongoDB connection is made in PostgreSQL mode. Monitor errors,
connection count, RSS, disk/WAL growth, latency, journal growth and backup success.
Configure private PostgreSQL logical backups and, where required, WAL/PITR separately;
restore-test them. Keep PostgreSQL logs private and suppress statement/parameter logging.

## 7. Rollback without modifying original MongoDB

Before PostgreSQL accepts writes, the old release and unchanged source can support a
rollback decision, subject to your policy on resuming source writes. This new release
supports only mongodb-readonly comparison, never automatic writable fallback.

After PostgreSQL accepts writes, switching to stale source MongoDB loses access to new
changes. Freeze PostgreSQL writers, preserve a PostgreSQL backup, and export recovery:

```sh
export RECOVERY_WRITES_FROZEN=I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED
export RECOVERY_OUTPUT_DIR=/private/recovery/student-profile-UNIQUE-SNAPSHOT
npm run db:migration:export-recovery
```

Recovery export requires a validated or approved run with a matching mapping version;
partial or failed migration archives cannot be labelled complete recovery exports.
Use an archive/journal-readable PostgreSQL credential. The destination directory must
be new, outside the repository, and under an existing private parent. The exporter reads
a repeatable-read snapshot, replays latest committed after-images/tombstones over the
original BSON archive, preserves unchanged BSON values, streams files, and writes a
complete checksummed manifest only on success. No MongoDB connection is used.

Restore these canonical EJSONL files into a **new, separate recovery database on a
separate MongoDB instance with its own data directory**, using
operator-managed recovery credentials. Review manifest collection/file mappings. For
each mapped file, the MongoDB Database Tools command is:

```sh
mongoimport --config /private/recovery-import.yml \
  --db student_profile_recovery_UNIQUE --collection REPLACE_COLLECTION \
  --file /private/recovery/REPLACE_EJSONL_FILE --mode insert --stopOnError
```

The private tools config holds the recovery endpoint/authentication; never use the
original source instance or its storage directory. Do not pass --drop, merge/upsert modes, or delete anything.
Create the reviewed indexes on that separate recovery database yourself. Compare
manifest counts/checksums, IDs, relationships, BSON contents and post-cutover changes;
test the old release against recovery before switching traffic. Keep both originals.
An actual MongoDB restore/service rollback must be rehearsed by the operator; local
tests establish export fidelity, not a production restore certification.

## 8. Performance and remaining release gates

Use your controlled rehearsal data and identical representative workloads to compare
existing MongoDB and PostgreSQL endpoint timings, memory and concurrency. Capture
PostgreSQL SELECT plans manually with:

```sh
node scripts/migration/benchmark.js
```

Set BENCHMARK_ROLL_NUMBER, BENCHMARK_STUDENT_ID, BENCHMARK_DEPARTMENT and BENCHMARK_YEAR
privately for representative rows. Plans may include identifiers, so reports are private.
Default synthetic no-match cases are connectivity checks, not useful performance evidence.
Record cold/warm caches, dataset size, concurrency, p50/p95, failures, buffers, query
count, migration throughput, source read load and peak storage. No production performance
improvement is claimed from local fixture tests.

Remaining operator gates: real data rehearsal; review of live source indexes/features;
capacity sizing; independent backup verification and restore rehearsal; actual service
restart/reconnection checks; file-reference checks; full dashboard/business acceptance;
performance comparison; and explicit manual cutover/write-enable approval.
