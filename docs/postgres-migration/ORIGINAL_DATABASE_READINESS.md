# Original database migration: verification result

## Decision

Repository checks pass. The utility is ready for **operator-run read-only preflight**
on the VPS. This is **not certification that production cutover is ready**. Original
data compatibility, complete real-data reconciliation, backup restore evidence,
server performance and the deployed website have not been verified by the agent.

No original MongoDB, production PostgreSQL or VPS connection was opened during this
verification. No application environment, service, deployment or database was changed.

## Checks rerun

| Check | Actual result |
| --- | --- |
| Backend TypeScript build and test suite | Passed: 67 passed, 0 failed, 1 gated remote test skipped |
| Frontend TypeScript/Vite production build | Passed from frontend/ |
| Frontend build advisory | One generated chunk exceeds 500 kB; nonblocking build warning |
| HTTP fixture regressions | Registration, login, JWT refresh, authorization, certification approval/notification, marks and attendance uploads, analytics passed |
| Data fixture regressions | All 30 model mappings, ObjectIds/BSON, hashes, expanded dates, relationships, duplicate rollback, interruption/resumption, recovery passed |
| Server entry point policies | Local endpoints, strict read-only MongoDB, safe defaults, confirmations and version guards passed offline tests |
| Actual private migration inputs | Two SERVER_* fields remain; no values printed |
| Application write flag | Empty |
| Original database/server integration | Not performed; operator owns server operations |

The repository root package has no build script. Use these exact directories:

```sh
cd /path/to/release/backend
npm test
cd ../frontend
npm run build
```

A successful frontend build is not a browser end-to-end or server deployment test.
The test API writes only synthetic data into local in-memory PostgreSQL. It does
not use the original database, real student records or real server credentials.

## Findings that matter before cutover

### Corrected mapping still needs a complete real-data rehearsal

The earlier Atlas/Neon rehearsal stopped after 181,588 of 241,135 records. Its date
adapter defect has been fixed and tested offline, but no full corrected live copy,
hash reconciliation, repeat-run idempotency or recovery export has completed since
the fix. The old partial database is not an approved v2 run and must be preserved.

For the original dataset, first use an isolated PostgreSQL destination and a verified
independent backup/snapshot. All source/destination counts, hashes, missing/extra/
failed/duplicate records and reference checks must pass. Do not infer compatibility
of unobserved original documents from synthetic tests or the old partial copy.

### Two migration URIs do not configure application cutover

The migration utility deliberately keeps application writes disabled and ends at a
validated run. The application startup gate in `backend/src/config/db.ts` additionally
requires a **manually approved** matching run and a separate runtime connection.
It will not serve requests merely because a migration is validated.

The currently inspected private application configuration has neither a runtime
DATABASE_URL nor PG_APPROVED_RUN_ID. This is not an instruction to add more migration
inputs: keep the two-URI utility configuration. Prepare the application's separate
runtime environment during the reviewed deployment step, retaining existing JWT
secrets and business settings. Approval and runtime grants must be completed through
the manual cutover runbook; no approval, runtime account or write enablement was
created during this verification.

Do not point the website at the schema-owning migration login. Do not restart the
new PostgreSQL-backed release until its readiness/approval conditions are satisfied.
Maintain the old release/configuration and source MongoDB for rollback.

### Preserve uploaded files and validate actual website flows

The database migration preserves file references; it does not move the referenced
uploaded proofs/resumes/documents. Preserve the uploads volume/directory, Cloudinary
configuration, reverse-proxy paths and existing JWT secrets. Test login, each role's
dashboard, old records, approvals, scoring, file downloads/uploads, search and
notifications on an isolated deployed copy before production writes are enabled.
Write-path UI checks must use isolated test data, not the original MongoDB source.

Some analytics load full cohorts. Test latency, concurrent requests, Node RSS,
PostgreSQL connections, disk/WAL growth and MongoDB/Redis coexistence on representative
server resources. No performance guarantee is established by the offline suite.

### If Docker is used: protect the build context before building/pushing

`backend/Dockerfile` uses `COPY . .`, which includes the required database and migration
modules. However, no `.dockerignore` was found. Git ignoring `.env` does not exclude it
from a Docker build context. If a private .env is present, it can be copied into an
image. Exclude environment/credential files and actual student uploads from the build
context and provide secrets/retained uploads at runtime before Docker deployment.

No image was built/pushed or inspected for actual leaked credentials. This conditional
deployment finding does not prevent the plain Node migration utility's read-only
preflight. Docker/deployment configuration was not modified during this review.

## Safe next action for the operator

On the VPS, privately fill the two URI fields with numeric-loopback endpoints,
the actual database names, an existing strictly read-only MongoDB login and a fresh
dedicated PostgreSQL destination. Do not paste those values into chat. From backend/:

```sh
node scripts/migration/server.js config-check
node scripts/migration/server.js preflight
node scripts/migration/server.js dry-run
```

These commands do not create schemas or copy database records. Review the source
identity, read-only permissions, supported collections/indexes and dry-run report.
Share only sanitized counts/status/error codes if help is needed; no env dumps,
document bodies, passwords, raw dates or identifiers.

Only after the independent backup/restore test, real disk/resource checks and all
writer freezes are verified should the operator follow SERVER_LOCAL_MIGRATION.md
for fresh schema setup and `migrate --confirm-ready`. The final MIGRATION_VALIDATED
result is necessary but does not replace the separate runtime approval, deployed
website checks and manual cutover decision. MongoDB must stay untouched and running.
