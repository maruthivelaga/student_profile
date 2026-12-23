# Create the 34 missing student accounts

This is a PostgreSQL maintenance import, not a second MongoDB migration. It creates only the students identified as absent in the saved MongoDB lookup report, together with their login accounts and profiles. It updates both counsellor assignment arrays and each new student's counsellor name/code. Existing student accounts and all counsellor accounts/passwords are preserved. MongoDB is never connected to or written to.

Use the **original `akash excel.xlsx`**, not `akash excel.cleaned.xlsx`: the cleaned copy excludes these 34 rows. `Sheet1` is ignored. The 34 rows are in II B.TECH, rows 618–644, 1213–1216, and 1286–1288. Offline extraction found complete names, sections, and student mobile numbers for all 34, belonging to four counsellors. This does not establish their current PostgreSQL absence; dry-run checks that against the live destination.

## Account and data rules

- Login follows the existing student registration flow: email `<lowercase-roll-number>@gmail.com`, initial password the lowercase roll number. These are **student** credentials, not the counsellor employee-code/mobile convention. The script never prints credentials. Roll-based initial passwords are predictable; use the existing password-change process after first login.
- Name, section, contact number, and counsellor employee code come from the original assignment row. Year comes from the assignment sheet (II = 2, III = 3, IV = 4). `--branch` and `--department` are mandatory operator choices because the workbook does not supply these fields. The commands below use CSE; change them if that is not the correct value.
- Creates a profile with the same defaults and initial completion value (40) as normal registration. It does not invent academic scores, achievements, or proof documents.
- Requires an existing, unique counsellor profile linked to a COUNSELLOR user with the matching employee code. It does not create/recreate counsellor accounts.
- An existing roll-only assignment is retained when it occurs exactly once across all counsellors and belongs to the counsellor specified in Excel. Apply adds the new student ID without duplicating or rewriting that roll entry. `reusedRollAssignments` counts these retained entries in the new-account plan. An entry under another counsellor blocks by default with `PREEXISTING_ROLL_ASSIGNMENT`. A row-specific correction can be explicitly planned as described below. Duplicate entries or entries shared by multiple counsellors always block, including when the correction option is supplied.
- Existing or soft-deleted conflicting student/user records, unresolved workbook conflicts, formulas in relevant fields, and invalid contact details block creation. Only complete records carrying this import's exact workbook/row provenance qualify as a safe idempotent repeat; existing passwords are never reset.
- Requires the original workbook hash to match a complete, successful, read-only MongoDB lookup report with all selected rows NOT_FOUND. The default expected count is exactly 34 (bounded configurable maximum 100).
- Only an approved local PostgreSQL runtime destination is accepted. Existing legacy-reference approval remains enforced. `APP_ALLOW_WRITES` must stay empty. Do not change production credentials or use migration/test environment profiles for this command.
- Apply requires explicit plan approval, a confirmed independent backup, and paused writers. These flags are operator attestations; the tool cannot establish that an independent backup is restorable or that every external writer is paused.
- Dry-run uses a read-only repeatable-read transaction. Apply uses one serializable transaction, locks the affected tables, journals all changes, verifies new bcrypt passwords, and reconciles accounts/profiles/relationships before committing. A failure before commit rolls everything back. A stale plan requires a new dry-run. An uncertain commit must be checked with a fresh dry-run; do not delete records to recover.
- Reports contain counts and row references, never student names, registration numbers, phones, passwords, password hashes, or connection strings. Reports are created exclusively (no overwrite) outside the repository with mode 0600.

## On the server: inspect and dry-run first

After committing/pushing the new script and pulling it on the server, from `backend`:

```bash
npm ci
npm run build

node scripts/create-missing-students.js inspect \
  --file "../akash excel.xlsx" \
  --from-report "/root/.local/state/student-profile-counsellor-import/356742be-8230-4589-a3f2-5ba3396991f8.json" \
  --prefer-name-from "III B.TECH:23" \
  --department CSE --branch CSE

node scripts/create-missing-students.js dry-run \
  --file "../akash excel.xlsx" \
  --from-report "/root/.local/state/student-profile-counsellor-import/356742be-8230-4589-a3f2-5ba3396991f8.json" \
  --prefer-name-from "III B.TECH:23" \
  --department CSE --branch CSE
```

Inspect opens zero database connections. Dry-run reads only the approved PostgreSQL destination. Neither command connects to MongoDB. The `--prefer-name-from` option resolves the previously approved faculty-name conflict; it does not limit processing to III B.TECH.

Review `DRY_RUN_READY`, `blockers: 0`, and the counts. On the first clean run, expect `requested: 34`, `newAccounts: 34`, `newStudents: 34`, `newProfiles: 34`, `alreadyComplete: 0`. The additional `reusedRollAssignments` count is determined by the live database; existing roll-only entries must satisfy the ownership checks above. Do not continue if blocked or if the counts are unexpected. The actual destination may have changed since the earlier lookup. Any plan generated before this assignment-handling fix must be replaced with a fresh dry-run plan.

## Apply the reviewed plan

Keep a verified independent backup. Pause all application/background/import writers and verify they are paused. Leave `APP_ALLOW_WRITES` empty. If the database changes after dry-run, regenerate and review the plan while writers are paused.

Use the **actual 64-character planHash from the new missing-student dry-run**, never a previous counsellor-import plan hash:

```bash
node scripts/create-missing-students.js apply \
  --file "../akash excel.xlsx" \
  --from-report "/root/.local/state/student-profile-counsellor-import/356742be-8230-4589-a3f2-5ba3396991f8.json" \
  --prefer-name-from "III B.TECH:23" \
  --department CSE --branch CSE \
  --approve-plan REPLACE_WITH_MISSING_STUDENT_PLAN_HASH \
  --confirm-backup --writers-paused
```

Success requires `APPLIED`, `reconciled: true`, and `credentialHashesVerified: 34` on first creation. The command does not enable application writes, restart services, reset existing passwords, delete accounts, or modify the workbook. It is an explicit maintenance write despite the global application write gate remaining empty.

Rerun the same dry-run to verify `newAccounts: 0`, `newStudents: 0`, `newProfiles: 0`, `alreadyComplete: 34`, and `blockers: 0`. There is no need to apply again. If a password has subsequently changed, repeat verification preserves it. Refresh the counsellor dashboard; restart only if the application still serves stale cached data under the normal deployment procedure.

## Explicit correction for a single wrong-counsellor roll entry

The server diagnostic identified one occurrence of the roll from **II B.TECH row 1213** under a counsellor other than the one specified in Excel. To include this correction in the account-creation plan, append:

```bash
--reassign-roll-from "II B.TECH:1213"
```

to the same `dry-run` command. This is a workbook **sheet:row**, not an employee code or student ID. The row must belong to the verified missing-student set; mismatched rows are rejected before connecting. Only one uniquely owned roll entry may move. No correction is allowed for duplicate/shared entries or an existing student/user collision. The default conflict protection stays enabled for every other row.

Review the new plan: if the rest of the database remains unchanged, expect 34 new accounts/students/profiles, 29 reused roll assignments, **1 reassigned roll assignment**, and zero blockers. The private report's `corrections` array identifies the selected sheet/row without personal data. Review this correction before applying.

Use the new plan hash and the **same `--reassign-roll-from "II B.TECH:1213"` option on apply**, together with the existing backup/writer-pause confirmations. The option is bound to the approved plan. The single roll is removed from its old counsellor list and appended to the Excel counsellor list, and the new student ID is linked to that counsellor. Both counsellor updates, new account/student/profile creation, and before/after journalling happen in the same transaction. Unrelated rolls, student-ID entries, accounts, and passwords are preserved. No account is deleted and MongoDB is not accessed.

Repeat the dry-run with the same option after success: expect 34 already-complete students and zero new accounts, corrections, or blockers. Do not reuse any earlier blocked plan hash.

## Offline validation

`npm test` builds the backend and runs the offline suite, including synthetic PostgreSQL tests for account collisions, report/workbook binding, required operator approvals, profile creation, assignment consistency, bcrypt verification, rollback on injected failure, stale-plan rejection, idempotency, and preservation of existing counsellor credentials/unlisted assignments. Offline tests do not establish a successful production import. No live database operations were executed while preparing this feature.
