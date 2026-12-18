# Counsellor proof links and verification-history labels

The dashboard endpoint returns flattened submissions with `id`, `moduleType`,
`studentName`, `rollNumber` and `proofUrl`, plus a rawItem compatibility payload.
The page instead expected `_id`, `_moduleType`, a populated studentId.userId.name,
and document fields such as certificateFile. Its link helper ignored proofUrl.
This explains the screenshot's missing student/module labels and No Document File
fallback even when normalized proof metadata exists. It is not evidence by itself
of a missing physical upload or a failed database migration.

The frontend now normalizes both response shapes when loading pending/history
queues. It preserves legacy raw fields for inspection forms and resolves proofUrl,
legacy file fields and rawItem proof fields before repository/demo fallbacks.
Review actions receive the correct ID/module. Truly empty proof metadata remains
empty; no URL is invented. No database or uploaded file is changed.

The endpoint also restricts nested populated User fields to name instead of
returning the full User in rawItem. Student summary fields keep their existing
explicit name/email/contact projection. A regression test verifies no password
hash is included in the nested history student-user payload.

Verification: full backend build/tests passed with 99 passed, 0 failed and one
gated remote test skipped (100 total). Tests exercise a real local HTTP dashboard
response backed by synthetic PostgreSQL, proof/student/module/action IDs, both UI
queues, legacy/raw field locations and absent-proof behavior. Frontend production
build passed; its existing large-chunk advisory remains. No production connection,
browser test, deployment or physical-file existence check was performed.

After committing/pushing the code and pulling on the VPS, rebuild the backend and
restart only profile to deploy the endpoint projection change. Build the frontend
and publish its dist contents to the existing Nginx directory:

```bash
cd ~/actions-runner-student/_work/student_profile/student_profile/backend
npm run build && pm2 restart profile
cd ../frontend
npm run build && cp -a dist/. /data/projects/docker-apps/student_profile/frontend/dist/
```

Stop on build failure; retain existing environment configuration. Use the actual
configured Nginx destination if it differs from that workflow default. Then hard
refresh the browser and test an existing proof link. A 404 after a link appears
requires a separate read-only check of upload storage and serving paths. Rows with
no stored proof should still show the fallback. Do not recreate accounts, remigrate
data or fabricate proof links to fix this presentation issue.
