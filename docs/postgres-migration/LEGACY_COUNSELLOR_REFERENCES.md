# Preserve unresolved legacy counsellor assignments

For the later complete audit showing both counsellor and profile orphans, follow
[the v4 procedure](LEGACY_PROFILE_REFERENCES.md) instead. The current code uses v4;
this document records the earlier counsellor-only approach.

The operator's failed server run archived a 100-document counsellor batch. Its
diagnostics found 23 distinct assigned-student IDs absent from both the completed
PostgreSQL student copy and MongoDB students. Counsellor user references in that
batch all resolved. This is evidence for that batch, not a complete orphan count
for the entire source. No source documents were changed by this fix.

## Mapping and safeguards

The v3 mapping adds `legacy_student_id` to counsellor assignment rows. Valid IDs
remain in `student_id`, protected by the existing FK. An unresolved original ID
is kept in `legacy_student_id` with `student_id` null. A CHECK constraint prevents
both fields from being populated and restricts legacy values to ObjectId strings
on student assignments. No fake parent is inserted and no FK is disabled.

Document views reconstruct IDs using `COALESCE(student_id,legacy_student_id)` in
the original ordinal order. Duplicate IDs and roll numbers remain unchanged. The
canonical BSON archive is unchanged, so recovery restores original ObjectIds.
Application reads continue to return original assignments. Runtime writes may
retain/reorder already stored unresolved IDs without increasing their multiplicity,
or normalize an ID if its real student later exists. New orphan IDs are rejected.
All other collection/reference constraints remain strict.

Preservation is disabled by default. The explicit server CLI flag is
`--preserve-legacy-counsellor-orphans`; there are no additional required `.env`
fields. This option is separate from permission acceptance and does not enable
application writes or permit MongoDB writes. It is not automatically added to CI.

Full record/count/BSON/hash validation still runs. Reports expose
`dataIntegrityPassed`, `relationshipsPassed`, `unresolvedLegacyReferences`
(occurrences), and `distinctUnresolvedStudentIds`. A faithful copy with explicitly
preserved references has `success:false`, `relationshipsPassed:false`,
`acceptedWithLegacyReferences:true`, and run status
`validated_with_legacy_references`. The final console status is
`MIGRATION_VALIDATED_WITH_LEGACY_REFERENCES`, not `MIGRATION_VALIDATED`.
Other failures still stop migration. There is no automatic approval or cutover;
the existing strict approval/startup gate refuses this exception status.

## Manual server workflow

Do not run schema setup on, drop, truncate, delete or alter the existing partial
`profile` destination. Mapping fingerprints changed: old checkpoints cannot be
resumed with v3. Keep the original MongoDB database and the partial destination.

1. Commit/push the fix, pull it onto the server, install dependencies if needed,
   and run `npm run build` from `backend`.
2. Have the PostgreSQL administrator create a new database in `attend-postgres`,
   for example `profile_migration_v3`, owned by the dedicated migration login.
   This requires existing CREATE DATABASE privileges; the utility does not obtain
   them or create databases/users. In an authenticated administrator psql session:

   ```sql
   CREATE DATABASE profile_migration_v3 OWNER YOUR_MIGRATION_ROLE;
   ```

   Replace the role placeholder with the existing role's actual SQL identifier.
   Do not reuse the attendance application database.
3. Change only the PostgreSQL URI database path in the private two-field `.env`:

   ```dotenv
   SERVER_MIGRATION_DATABASE_URL="postgresql://YOUR_USER:URL_ENCODED_PASSWORD@localhost:4829/profile_migration_v3"
   ```

   Keep the MongoDB source URI unchanged. Keep the private file at mode 0600.
   The destination change produces a new run ID and separate reports/checkpoints.
4. Run these commands from `backend`, stopping on any error:

   ```bash
   node scripts/migration/server.js config-check
   node scripts/migration/server.js preflight --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans
   node scripts/migration/server.js dry-run --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans
   ```

5. Verify independent backup/restore readiness and enough disk for the source,
   BOTH PostgreSQL destinations, WAL, exports and backups. Pause every application,
   scheduled import and job that can write to either migration database. Keep MongoDB
   and the shared PostgreSQL container running. Then, one command at a time:

   ```bash
   node scripts/migration/server.js schema --confirm-ready --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans
   node scripts/migration/server.js migrate --confirm-ready --allow-privileged-source --postgres-container attend-postgres --preserve-legacy-counsellor-orphans
   ```

   If this NEW run is interrupted, use `resume` with the same flags, URIs and
   version. Do not rerun `schema`. If writers resume, use a new frozen snapshot and
   fresh destination rather than silently continuing against changed data.
6. Review the private validation report. Counts/hashes must pass; unresolved
   references must be explicitly recorded and reviewed. No production cutover is
   authorized by accepting these references. Additional orphan types or any other
   validation failures still need separate investigation.
7. After accepted data validation, export to a new private directory:

   ```bash
   node scripts/migration/server.js export-recovery --confirm-ready --postgres-container attend-postgres --preserve-legacy-counsellor-orphans
   ```

   Recovery export connects only to PostgreSQL. Its manifest includes the exception
   status and unresolved-reference counts; `complete:true` means export completeness,
   not that relationships all resolved. It never restores into MongoDB.

Offline tests exercise strict defaults, FK enforcement, rejected-batch archiving,
interruption/resumption, idempotency, ordinal/duplicate preservation, document and
BSON hashes, corrupt-reference rejection, recovery export, runtime preservation
and rejection of new orphans. These tests are not evidence of a completed live run.

## Repository verification

Backend `npm.cmd test`, including the TypeScript build: 78 passed, 0 failed,
1 gated remote test skipped (79 total). `git diff --check` passed. No Atlas,
VPS or production database connections were opened during implementation.

Changed files:

- `backend/database/counsellor-references.js`
- `backend/database/schema.js`
- `backend/database/storage.js`
- `backend/scripts/migration/batch-storage.js`
- `backend/scripts/migration/cli.js`
- `backend/scripts/migration/engine.js`
- `backend/scripts/migration/export-recovery.js`
- `backend/scripts/migration/server-preflight.js`
- `backend/scripts/migration/server.js`
- `backend/tests/legacy-counsellor.test.js`
- `docs/postgres-migration/SERVER_LOCAL_MIGRATION.md`
- `docs/postgres-migration/LEGACY_COUNSELLOR_REFERENCES.md`
