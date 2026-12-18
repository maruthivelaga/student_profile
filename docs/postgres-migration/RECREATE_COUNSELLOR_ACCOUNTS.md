# Explicitly recreate the workbook counsellor accounts

The operator confirmed two distinct actions: create a cleaned Excel copy without
the 34 missing-student rows, keeping the original unchanged; and delete/recreate
the workbook counsellor accounts with fresh IDs instead of merely resetting
passwords. This workflow is disabled by default and never touches MongoDB.

## Cleaned file and roster scope

`akash excel.cleaned.xlsx` was prepared locally from the operator-confirmed
MongoDB NOT_FOUND rows in II B.TECH: 618–644, 1213–1216 and 1286–1288. Original
file bytes were verified unchanged. The cleaned copy has 4,070 assignments and
zero parser issues using the approved III B.TECH row-23 name authority.

Only 149 employee groups still have student rows in the cleaned copy: one
counsellor's whole group was among those 34 students. Therefore use the ORIGINAL
workbook as the 150-account roster, with `--skip-missing-students` for assignment
updates. This keeps all 150 counsellors in scope, including the one with no matched
students. No student accounts are created or deleted. The cleaned copy is supplied
for the operator's use, not substituted silently for the full account roster.
Both workbooks contain personal contact information; neither is published by the
coding agent.

To reproduce the cleaned copy on the server using its actual lookup evidence:

```bash
node scripts/clean-counsellor-workbook.js --file "../akash excel.xlsx" --from-report "/root/.local/state/student-profile-counsellor-import/356742be-8230-4589-a3f2-5ba3396991f8.json" --out "../akash excel.cleaned.xlsx"
```

The output path must not already exist. The lookup hash must match the original
workbook, and every removed row must be reported NOT_FOUND. Worksheet formulas
on affected sheets are refused rather than silently corrupting their references.
Cell values/formats are retained where supported by the XLSX library; the original
workbook remains the authoritative formatting backup.

## Dry-run first

After committing/pushing and pulling the code update, from `backend` run:

```bash
node scripts/import-counsellors.js dry-run --file "../akash excel.xlsx" --prefer-name-from "III B.TECH:23" --skip-missing-students --recreate-accounts
```

The dry-run is read-only. With the previous import already applied, the expected
scope is 150 recreated accounts and no new employee groups. Review the actual
counts, not that expectation. The report includes incoming user foreign-key
counts (`accountReferences`), planned account totals, skipped rows and blockers.

The operation refuses ambiguous employees, non-counsellor roles, unrelated email
collisions, deleted-account collisions, and unsupported/composite/cross-schema
user references. A reference from notifications, historical approvals, student
ownership or ANY table other than the matched counsellor profiles blocks account
deletion. Those links are never silently rekeyed, deleted or waived. If blocked,
stop and review; preserving IDs/resetting passwords remains a separate alternative.

Existing permissions must include DELETE on app.users. Missing permission is a
blocker, not an instruction to weaken runtime security. An administrator can use
an already authorized operator login through a separate private file:

```bash
node scripts/import-counsellors.js dry-run --env-file /absolute/private/operator.env --file "../akash excel.xlsx" --prefer-name-from "III B.TECH:23" --skip-missing-students --recreate-accounts
```

The file must have mode 0600, point to the same approved application PostgreSQL
database, contain the runtime approval/run/count settings, and keep APP_ALLOW_WRITES
empty. It overrides only this CLI process, not the website's private configuration.
Never send passwords here or grant DELETE to the website role just for this job.

## Apply only a reviewed ready plan

This is a destructive replacement of the matched User records. Verify an independent
PostgreSQL backup and tested restore procedure. Pause all application/job writers.
Require DRY_RUN_READY and zero blockers; use the new exact hash, not an earlier
normal-import hash. Then run manually:

```bash
node scripts/import-counsellors.js apply --file "../akash excel.xlsx" --prefer-name-from "III B.TECH:23" --skip-missing-students --recreate-accounts --approve-plan REPLACE_WITH_RECREATION_PLAN_HASH --confirm-backup --writers-paused --confirm-account-deletion
```

Include the identical `--env-file` if used for dry-run. All these confirmations
are mandatory. Nothing is automatically executed or deployed by adding the flags.

The transaction locks relevant tables, rechecks the snapshot/plan/dependencies,
deletes only the matched COUNSELLOR User rows, inserts replacements with new
ObjectIds, and updates their existing Counsellor profile userId links. Counsellor
profile IDs, student IDs, grades and unrelated assignments remain intact. Matched
students' counsellor fields are aligned to Excel, including explicit leading zeros.
Accounts outside the roster remain untouched. No constraints are disabled and no
other referenced records are rewritten to make deletion succeed.

Each fresh login is the workbook employee code, with the normalized ten-digit
Faculty Mobile as its bcrypt-hashed initial password. Fresh internal emails follow
`counsellor.<code>@vignan.ac.in`. Old emails/passwords/user IDs are intentionally
replaced. Users should log out and log in again, and change these predictable
initial passwords. The script does not implement a forced password change.

All replacements, profile/student updates and before/after/delete journal records
commit together. Ordinary failures roll back the entire transaction. The original
migration BSON archive and MongoDB remain untouched. COMMIT_OUTCOME_UNKNOWN needs
manual inspection; never retry blindly.

Require APPLIED and reconciled:true. Use a normal dry-run WITHOUT --recreate-accounts
for post-checks, which should show no remaining changes. Explicit recreation is
intentionally not an idempotent task: a new recreation dry-run proposes new
replacements again. Replaying the old approved hash is refused because old IDs and
journal state have changed. Do not repeatedly recreate accounts to test logins.

No new database/schema or migration rerun is needed. APP_ALLOW_WRITES remains empty
throughout. Existing PostgreSQL backups/journal recovery, not a switch back to stale
MongoDB, are needed for rollback after account recreation.

## Verification

Full backend build/tests: 96 passed, 0 failed, 1 gated remote test skipped (97 total).
New synthetic PostgreSQL tests cover reference blocking, fresh IDs, mobile bcrypt
authentication, preserved profile/student links and unrelated accounts, journal
deletion records, transaction rollback after deletion and stale replay refusal.
The workbook-cleaning test verifies original bytes/data objects are not mutated,
leading zeros survive and other sheets remain unchanged. Local cleaned workbook
inspection passed with 4,070 assignments. No production database account deletion,
creation, connection, restart or cutover was performed by the coding agent.
