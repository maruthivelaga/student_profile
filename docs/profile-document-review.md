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

## Database and deployment

`Profile.profileDocumentReviews` stores the current submitted value, proof URL,
revision, status, note, submission time, reviewer ID and review time. The schema
generator adds this JSONB column to `app.profiles` and refreshes its document view
while preserving existing view column positions. Schema setup is repeatable.

Build the backend before generating schema SQL. Follow the existing
[migration runbook](postgres-migration/README.md) for schema setup, validation and
approval with the changed mapping. This model/schema change changes the mapping
fingerprint; an approval for the previous mapping does not authorize this one.
An already approved migration run is immutable, and the migration tools require
a fresh destination for a changed mapping. Simply restarting against the previous
approved database is insufficient. Do not change approval records to bypass this
check. This implementation does not apply schema changes or deploy to a live database.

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
