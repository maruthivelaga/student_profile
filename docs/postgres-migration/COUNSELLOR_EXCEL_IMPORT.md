# Update counsellors and student assignments from Excel

For the later explicit request to DELETE and recreate all workbook counsellor
accounts, use [the separate recreation procedure](RECREATE_COUNSELLOR_ACCOUNTS.md).
The normal import below still preserves existing account IDs and passwords.
Recreation requires its own reviewed plan, dependency checks and deletion flag.

Use `backend/scripts/import-counsellors.js`. This is an explicit PostgreSQL
maintenance import for the existing approved database. It never connects to
MongoDB, creates a schema, reruns migration, deploys code or restarts services.
No new database is needed and the migration mapping fingerprint is unchanged.
Do not use the old `update-counsellor-credentials.js` or the legacy TypeScript
importer for this workbook.

## Workbook policy approved by the operator

- Ignore `Sheet1` entirely. Read only the student-assignment sheets.
- Match students by exact trimmed, uppercase register number; never by name.
- Match employees by code, treating explicit leading-zero variants as the same
  numeric code. Preserve existing account/profile code spelling. For new accounts,
  retain the most explicitly padded code present in the assignment sheets.
- New accounts have role COUNSELLOR and log in with their employee code. Their
  initial password is the normalized ten-digit **Faculty Mobile**, bcrypt-hashed
  once. Student/father mobile numbers are never used. The application requires an
  internal email, so new users also get `counsellor.<code>@vignan.ac.in`.
- Existing passwords, emails and roles are unchanged. Existing counsellor names
  and contact details are updated from the approved assignment data. Existing
  non-counsellor accounts are never silently promoted or overwritten.
- Update assignment fields only for listed, assigned students. Remove reassigned
  students from former counsellor ID/roll lists and add them to their new lists.
  Preserve unlisted students, their grades/details, and unrelated assignments,
  including previously preserved unresolved legacy IDs.
- Two rows without counsellor details stay untouched, with warnings.
- For the supplied workbook, the operator explicitly chose the name from
  **III B.TECH row 23** to resolve the same employee-code/mobile group's name
  variants. Pass `--prefer-name-from "III B.TECH:23"` to record this choice. It
  does not waive mobile conflicts, ambiguous accounts or duplicate assignments.
  The authority must be that employee group's first occurrence in workbook order;
  if workbook rows/layout change, inspect/review the authority again.

Offline inspection of `akash excel.xlsx` with that authority found 150 employee
groups and 4,104 distinct assigned registrations, with zero blockers and 22
warnings (20 explicitly resolved name variants and two unassigned rows). Those
are workbook counts, not newly created account counts or verified database matches.
Database dry-run must still identify new accounts, conflicts and missing students.

Mobile-number passwords are predictable. These are operator-requested initial
passwords, not recommended long-term credentials. Have new counsellors change
them after first login; this script does not implement or claim a forced reset.

## Check missing students in original MongoDB

The operator can run a separate read-only lookup for missing rows recorded by
either a blocked dry-run or a skip-mode report. For the reported original file:

```bash
node scripts/check-missing-students-mongo.js --file "../akash excel.xlsx" --from-report "/root/.local/state/student-profile-counsellor-import/ec53bd4c-53a5-4cf0-a5c5-8ee2d27b8161.json" --prefer-name-from "III B.TECH:23" --allow-privileged-source
```

This uses the existing private server migration profile in backend/.env (or an
explicit absolute `--env-file`), including SERVER_MIGRATION_MONGO_URI. It never
uses application MONGO_URI defaults. Existing local-host resolution/pinning,
authenticated identity and inspectable-privilege checks remain enforced.
`--allow-privileged-source` explicitly opts into the already approved broader
account exception; without it, read-only credentials remain mandatory.
If runtime writes are enabled in the main environment, use a separate private
0600 migration profile with the two server migration URI inputs, rather than
altering the website configuration. The utility does not manage services.

The workbook hash must match the chosen report; stale or unmatchable Excel rows
are rejected before connecting. A new skip-mode report can also be supplied to
`--from-report`. The lookup scans only `students` register numbers with a 100-row
cursor batch, a 30-second server query limit and a 50,000-student scan cap.
Empty source collections stop rather than implying all candidates are absent.
No student documents, names, register numbers, mobile numbers or credentials are
printed or written to the lookup report. The private report and console contain
only source identity metadata, counts and Excel row statuses.

`FOUND_EXACT`, `FOUND_NORMALIZED`, `NOT_FOUND` and `AMBIGUOUS` describe MongoDB
student records at lookup time. A normalized match trims/case-folds exactly as
the PostgreSQL import planner does; it is not a fuzzy name match. Found records
require investigation of the PostgreSQL destination/archive/deleted state and
possible source changes before any repair. NOT_FOUND is not proof a student
never had a user account or historical record. This is a scan, not an atomic
source snapshot or a fresh PostgreSQL reconciliation. No PostgreSQL connection
or database write occurs; no records are restored or accounts created.

## Run on the server manually

1. Commit/push the code, pull it onto the server and build the backend. No new
   package dependency was added. Transfer the workbook privately to a location
   such as `/root/imports/akash excel.xlsx`, outside public uploads and static
   files. The local root workbook is Git-ignored; do not commit personal data.
2. Use the approved PostgreSQL runtime environment in `backend/.env`, with
   DATABASE_DRIVER=postgres, DATABASE_URL for the approved destination,
   PG_APPROVED_RUN_ID and its explicit legacy-reference acceptance count. Keep
   APP_ALLOW_WRITES empty. Do not use server migration/rehearsal profile modes.
3. Inspect the workbook, opening no database connections:

   ```bash
   cd ~/actions-runner-student/_work/student_profile/student_profile/backend
   node scripts/import-counsellors.js inspect --file "/root/imports/akash excel.xlsx" --prefer-name-from "III B.TECH:23"
   ```

4. Generate the database dry-run:

   ```bash
   node scripts/import-counsellors.js dry-run --file "/root/imports/akash excel.xlsx" --prefer-name-from "III B.TECH:23"
   ```

   It checks runtime database approval/identity, reads a consistent read-only
   snapshot, and reports new/updated account/profile/student counts. Reports
   contain counts and Excel row references, not names, mobile passwords, register
   numbers, hashes of stored passwords or connection strings. The console shows
   the report path and SHA256 `planHash`. A report filename is unique; existing
   files are never overwritten. An optional `--report /absolute/private/file.json`
   must be outside the repository/application data.

   If `DRY_RUN_BLOCKED`, inspect its private JSON `issues` and resolve the problem.
   Missing students are not invented or silently skipped. No writes have occurred.
   Do not infer all workbook students exist merely because migration succeeded.

   For the reported 34 STUDENT_NOT_FOUND rows, an explicit optional policy is now
   available. It is disabled by default. To deliberately leave those rows
   unimported while planning updates for matched students, run:

   ```bash
   node scripts/import-counsellors.js dry-run --file "../akash excel.xlsx" --prefer-name-from "III B.TECH:23" --skip-missing-students
   ```

   Expected counts for the reported database snapshot are 4,104 listed,
   4,070 matched, and 34 skipped. All skipped rows are recorded as
   MISSING_STUDENT_SKIPPED warnings with Excel sheet/row references. Their old
   roll/legacy-ID assignment entries are preserved, not removed, and no missing
   student record or account is created. Counsellor accounts for workbook employee
   groups may still be created even if that group has no matched students.
   Ambiguous students, account/role collisions, invalid mobiles and other issues
   remain blockers. Source/target counts can change, so review the actual report.
   A blocked old plan hash cannot be reused: this policy produces a new plan.
5. Before applying, make an independent PostgreSQL backup and verify recovery
   readiness. Pause all PostgreSQL writers/jobs for this application. Keep services
   and other applications sharing PostgreSQL running. Obtain a fresh dry-run and
   review every count/warning. Execute only with its exact hash:

   ```bash
   node scripts/import-counsellors.js apply --file "/root/imports/akash excel.xlsx" --prefer-name-from "III B.TECH:23" --approve-plan REPLACE_WITH_DRY_RUN_PLAN_HASH --confirm-backup --writers-paused
   ```

   If the reviewed plan used skip mode, apply must use the same explicit option:

   ```bash
   node scripts/import-counsellors.js apply --file "../akash excel.xlsx" --prefer-name-from "III B.TECH:23" --skip-missing-students --approve-plan REPLACE_WITH_NEW_DRY_RUN_PLAN_HASH --confirm-backup --writers-paused
   ```

   Both dry-run and apply reports include skipped-row warnings. The existing
   username/password policy is unchanged: only new counsellor accounts get
   faculty-mobile initial passwords, and existing passwords are not reset.

   The file, options, destination/run and database snapshot must still match that
   hash. A changed password, student, account, assignment or journal sequence
   invalidates it. This explicit maintenance command can write directly to
   PostgreSQL while APP_ALLOW_WRITES stays empty; it does not enable website writes.
6. Require `APPLIED` and `reconciled:true`, then run dry-run again. Change counts
   should all be zero. Existing and new counsellors can check their assignments
   through the website. No frontend rebuild or backend restart is needed solely
   for these data changes. No account credentials are printed or exported.

If an error occurs, stop. All writes, new accounts, reassignments and journal rows
are in one database transaction and roll back together on ordinary failures.
`COMMIT_OUTCOME_UNKNOWN` is different: determine committed state with a new dry-run
and database inspection before any retry. If the database committed but report
finalization failed, a dry-run likewise determines the actual state. Do not retry
blindly, reset passwords, delete rows or rerun migration.

## Operational details

Reads are paginated in 100-row batches. Snapshot size is capped at 32 MiB and
50,000 active rows per collection; large imports require a separate reviewed
approach. Apply uses a serializable transaction and table locks with a five-second
lock timeout. Readers may continue, but writers must be paused. The operator login
needs existing SELECT/INSERT/UPDATE privileges for app users/students/counsellors,
assignments, app.change_journal and its sequence, plus read access to migration
approval metadata. It must be able to acquire the table locks. Missing permissions
stop the script; it never obtains privileges or changes security configuration.

Every changed record has a before/after entry in app.change_journal, using the
existing storage layer. Original migration BSON archives are not modified. A new
PostgreSQL recovery export can include the post-import state. Rollback after an
applied import requires reviewed journal reconciliation or an independently
tested PostgreSQL restore; switching to old MongoDB would discard PostgreSQL
changes and is not an automatic rollback procedure.

Optional `--email-domain` and `--department` affect only new users (defaults
vignan.ac.in and CSE). Existing emails/passwords/roles are preserved. Do not
hand-edit the database or change account roles to hide a blocked plan.

## Verification

Backend `npm.cmd test`, including build: 88 passed, 0 failed, 1 gated remote test
skipped (89 total). New tests cover sheet exclusion/layouts, row authority,
formula/conflict rejection, missing/ambiguous student detection, account role
protection, leading-zero matching, mobile bcrypt authentication, unchanged
passwords, removal of old assignments, preserved unlisted students and legacy IDs,
transaction rollback, reconciliation, idempotency, stale plan rejection and
zero-socket/redacted workbook inspection. The supplied workbook was inspected
offline only. No live database import, account creation, server operation or
application-write enablement was performed by the coding agent.
