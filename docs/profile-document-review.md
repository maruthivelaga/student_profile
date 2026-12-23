# Personal and academic entrance verification

The student profile and counsellor dashboard support individual reviews for date
of birth, 10th marks, intermediate marks, VSAT rank, EAMCET rank and JEE Mains proof.
Date of birth uses the 10th marks memo as supporting proof.

Saving a value or uploading a proof creates a pending submission. Approval requires
the entered value and a proof (JEE Mains requires only its score card). Rejection
requires a note. Students see the status and note in their profile and receive a
notification. Counsellors can review only students assigned through student ID,
roll number or counsellor employee code. These reviews do not award score points.

Changing a value or replacing a proof creates a new revision and clears its previous
decision. Replacing the 10th memo also resets DOB verification. Unchanged profile
saves preserve decisions. Clearing and re-entering a value requires a fresh review.
The API rejects reviews of an older revision with HTTP 409; refresh the dashboard
before reviewing the updated submission. Existing values and uploads automatically
appear as pending without a data backfill.

Uploading a proof with its marks/rank left blank still creates a pending review.
The counsellor cannot approve it until the missing value is supplied. Two proof
photos with no other details create two submissions. A missing verification badge
despite a visible proof should be checked against the actual student API response,
the running backend process and the stored profile rather than re-uploading files.

The counsellor dashboard and student profile bypass both the browser cache and
the application's 60-second GET cache. The dashboard's Refresh button requests
current data even if a previous request is still in flight.

## Database and deployment

`Profile.profileDocumentReviews` stores the current submitted value, proof URL,
revision, status, note, submission time, reviewer ID and review time. The schema
generator adds this JSONB column to `app.profiles` and refreshes its document view
while preserving existing view column positions. Schema setup is repeatable.

Build the backend before generating schema SQL. New migrations use the existing
[migration runbook](postgres-migration/README.md). For an installed, approved
database using the mapping immediately before profile reviews, use the targeted
upgrade below. Rebuilding/restarting alone does not add a database column. The
diagnostic combination of two saved pending proofs, `REVIEW_COLUMN false` and a
mapping mismatch identifies an unapplied schema upgrade.

From the deployed backend directory, after pulling these changes:

```sh
npm run build
node scripts/upgrade-profile-reviews.js
```

The second command performs a read-only check and prints `READY` or
`ALREADY_APPLIED`. Stop on `UPGRADE_BLOCKED`. Once a normal PostgreSQL backup has
completed, pause the application writers and apply the upgrade:

```sh
pm2 stop profile
node scripts/upgrade-profile-reviews.js --apply --confirm-backup --writers-paused
```

On `APPLIED` or `ALREADY_APPLIED`, restart the same application:

```sh
pm2 restart profile
```

If another service writes this database, pause it too before using `--writers-paused`.
The command uses the existing PostgreSQL application environment and approved run
ID. It requires DDL privileges on `app.profiles` and the migration schema. A `42501`
error means the operator must use the existing schema-owner credentials privately;
do not grant the web application broader permissions to work around it.
The upgrade copies explicit SELECT grants from `migration.approvals` to its new
audit table, so existing runtime approval readers can inspect the audit without
receiving permission to create approvals.

The upgrade is restricted to the exact predecessor mapping from commit `aac0e75`
and the exact profile-review mapping. It takes transaction/table locks, adds only
the review column, refreshes the profile view and compares every reconstructed
profile document before/after. Any difference or failure rolls back the entire
upgrade. It does not rewrite student records, proof URLs, source archives, run
fingerprints or the original approval. An audit row in `migration.schema_upgrades`
authorizes only this feature's exact mapping for the same approved run. Runtime
still enforces the existing legacy-reference acceptance limits and write flag.
Repeating the command is safe. Later mapping changes require a separate upgrade.

The frontend cache fix also needs a frontend build published through the existing
deployment process. After deployment, reload both portals and refresh the counsellor
queue. Saved proof-only submissions appear pending even before marks are entered.

## Verification

From the repository root:

```sh
npm run build --prefix frontend
npm test --prefix backend
```

`backend/tests/profile-document-review.test.js` exercises the real HTTP routes
against isolated PGlite storage, including legacy schema upgrades, authentication,
assignment checks, all six approvals, rejection, notifications, resubmission and
stale-review rejection. The tests never use the application's configured database.
`profile-review-upgrade.test.js` verifies document preservation, unchanged original
approvals, idempotence, rollback and rejection of unrelated mappings or missing
legacy-reference acceptance. `api-cache.test.js` covers refreshing a cached zero
and bypassing an older request still in flight.
