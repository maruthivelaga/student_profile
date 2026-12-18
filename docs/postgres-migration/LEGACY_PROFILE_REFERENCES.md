# Preserve the audited legacy relationships

After successful validation and recovery export, use the separately guarded
[manual exception-approval and cutover procedure](EXCEPTION_CUTOVER.md). It needs
no new database or mapping upgrade. Earlier statements below about the original
strict startup/approval gate describe behavior before that workflow addition;
an exception run is still rejected unless explicitly approved with a pinned
count and separately accepted by runtime configuration.

The operator's full source audit reported 31 missing reference occurrences: 30
counsellor assigned-student occurrences and one profile student reference. It
reported zero malformed references and zero missing references for other checked
relationships. These counts are not distinct students. The read-only scan was
not an atomic snapshot and did not attest that writers were frozen. Confirm a
write freeze and rerun the audit before copying for definitive counts.

## V4 representation and acceptance

Profiles now keep a valid resolved student in the existing foreign-key column
`studentId`. An explicitly accepted missing student ID is preserved in a separate
`legacy_student_id` column while the FK column is null. A required-identity CHECK
prevents losing the original student ID; another CHECK rejects simultaneous
resolved and legacy values or malformed legacy IDs. The unique student index is
on `COALESCE(studentId,legacy_student_id)`, retaining identity uniqueness across
both representations. The FK is retained for resolved values; there are no fake
students or disabled constraints.

The profile view exposes the original logical `studentId` as a normal column and
inside its document JSON. Existing filters, projection, sorting, joins, distinct
and aggregation keep their original identity semantics. Original unknown fields
and BSON archives remain intact. Runtime updates can preserve the same already
stored legacy reference, but cannot introduce a new orphan or change its ID to a
different missing student. A later real matching student can be normalized into
the constrained column by a normal write. Runtime startup/write safety gates are
unchanged.

Two separate explicit server flags are required to accept both audited types:

```text
--preserve-legacy-counsellor-orphans
--preserve-legacy-profile-orphans
```

Both are disabled by default. Permission acceptance with
`--allow-privileged-source` is separate and does not allow MongoDB writes.
No `.env` fields were added. Unrelated orphan types still fail migration.

Record counts, BSON/content hashes and recovery completeness must still pass.
The report and final console summary distinguish total unresolved occurrences,
distinct unresolved student IDs and per-type occurrences. With faithful data and
explicitly accepted legacy references, `dataIntegrityPassed:true`,
`relationshipsPassed:false`, and `success:false` are deliberate. The run status
is `validated_with_legacy_references`, and the console status is
`MIGRATION_VALIDATED_WITH_LEGACY_REFERENCES`. This means a preserved copy with
exceptions, not complete relationship integrity. The existing application approval
gate refuses this exception status; no cutover or write enablement is performed.

## Manual server commands

Do not resume old v2/v3 runs with this mapping, alter their schemas, or remove
their databases. Keep both partial copies (including `stuprofile`) untouched.
The v4 fingerprint deliberately rejects old checkpoints. There is no automatic
upgrade or destructive reset.

1. Commit/push the repository fix, pull it on the server and run `npm run build`
   from `backend` (install dependencies first if needed).
2. In an authenticated administrator session for `attend-postgres`, create a new
   database owned by the existing migration login, replacing the role placeholder:

   ```sql
   CREATE DATABASE profile_migration_v4 OWNER YOUR_MIGRATION_ROLE;
   ```

   Only an existing administrator with the required privileges can do this. The
   utility does not create users, obtain privileges or manage the container.
3. Change only the database path of `SERVER_MIGRATION_DATABASE_URL` in the private
   server `.env` to `/profile_migration_v4`, retaining your existing login,
   password, `localhost:4829` endpoint and any required TLS options. Leave the
   MongoDB URI unchanged and keep file mode 0600 and APP_ALLOW_WRITES empty.
4. Confirm independent backup/restore readiness and sufficient capacity for
   MongoDB, ALL retained PostgreSQL copies, the new copy, indexes, WAL, exports and
   backups. The last partial PostgreSQL destination was approximately 414 MB;
   this is not an upper bound for a complete copy. Check the actual Docker data
   filesystem, not only the reports filesystem. Pause every relevant application
   and scheduled-job writer; leave MongoDB and the shared PostgreSQL container
   running. Do not interrupt unrelated applications sharing the container.
5. From `backend`, run one command at a time and stop on unexpected failures:

   ```bash
   node scripts/migration/server.js config-check
   node scripts/migration/server.js preflight --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans --preserve-legacy-profile-orphans
   node scripts/migration/server.js relationships --allow-privileged-source --postgres-container attend-postgres
   node scripts/migration/server.js dry-run --allow-privileged-source --postgres-container attend-postgres
   ```

   The relationship audit is expected to exit 1 with
   `SOURCE_RELATIONSHIPS_HAVE_ISSUES` for the accepted missing references. Review
   that report: changed counts, new reference types or invalid references need
   investigation before copying. Verify the new target name and run ID.
6. After reviewed checks and readiness confirmations, execute:

   ```bash
   node scripts/migration/server.js schema --confirm-ready --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans --preserve-legacy-profile-orphans
   node scripts/migration/server.js migrate --confirm-ready --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans --preserve-legacy-profile-orphans
   ```

   Schema setup is only for the new empty database. If THIS v4 run is interrupted,
   use `resume` with the identical flags, URIs and code while writers stay paused;
   do not rerun schema. Source changes require a new frozen snapshot and target.
7. Review the complete private validation report and final summary. All records
   must match. The previously audited 31 occurrences are expected only if the
   source has not changed; never claim these relationships resolved. Keep the
   website's configuration unchanged.
8. Export recovery with PostgreSQL writers still paused:

   ```bash
   node scripts/migration/server.js export-recovery --confirm-ready --postgres-container attend-postgres --preserve-legacy-counsellor-orphans --preserve-legacy-profile-orphans
   ```

   Both acceptance flags are checked. Original profile/counsellor ObjectIds are
   recovered from the BSON archive. The manifest includes validation status and
   total/per-type counts. `complete:true` indicates export completeness, not
   relationship completeness. Export connects only to PostgreSQL and never
   restores into the original MongoDB database.

## Verification and remaining limits

Backend `npm.cmd test` including TypeScript build: 82 passed, 0 failed, 1 gated
remote test skipped (83 total). The combined legacy-reference test verifies
independent opt-ins, batch failure/archiving, interruption/resumption, repeated
execution, original IDs, duplicate order, profile filter/projection/aggregation,
unknown-field preservation, BSON recovery, FK and uniqueness enforcement,
rejection of new runtime orphans, corruption detection, per-type totals, required
export acceptance flags and refusal of application approval for exception runs.
Existing backend/API regression tests pass. `git diff --check` passed.

No VPS, MongoDB or PostgreSQL connection was opened during this implementation.
No private environment values or production deployment settings were changed.
This is offline evidence, not a successful production migration. Only the audited
profile and counsellor orphan types are supported; any other failure still stops.

Changed files:

- `backend/database/profile-references.js`
- `backend/database/legacy-references.js`
- `backend/database/schema.js`
- `backend/database/storage.js`
- `backend/scripts/migration/batch-storage.js`
- `backend/scripts/migration/engine.js`
- `backend/scripts/migration/export-recovery.js`
- `backend/scripts/migration/server-preflight.js`
- `backend/scripts/migration/server.js`
- `backend/tests/legacy-counsellor.test.js`
- `docs/postgres-migration/SERVER_LOCAL_MIGRATION.md`
- `docs/postgres-migration/LEGACY_COUNSELLOR_REFERENCES.md`
- `docs/postgres-migration/LEGACY_PROFILE_REFERENCES.md`
