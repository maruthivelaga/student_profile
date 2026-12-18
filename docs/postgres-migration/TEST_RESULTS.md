# Local verification and remaining release gates

Verified on 2026-12-16, using Node.js 22.19.0 and an in-memory PGlite PostgreSQL engine.
No VPS or production MongoDB/PostgreSQL connection was made.

Tracked dependency files and unrelated frontend build outputs were restored after
verification. The managed workspace's Git index is read-only, so `git status` may
retain metadata/line-ending entries even where `git diff` shows no content changes.
No staging/index changes were made.

## Backend

`cd backend && npm test`: **PASS — 13 tests, 0 failures**. This also compiles the
complete backend with TypeScript. The final backend test run completed in about 17 seconds;
this is test-suite timing, not an application performance benchmark.

Covered:

1. Canonical BSON hashing, missing/null distinctions, IDs, dates and array order.
2. Rejection of unauthenticated and write-capable migration credentials.
3. Read-only dry-run rejection of missing required and invalid embedded fields.
4. PostgreSQL registration, bcrypt, hydration, population, projection, filters, distinct and pagination.
5. Complete rollback of failed User/Student/Profile registration work.
6. Subject child IDs, marks upserts, attendance updates and transaction rollback.
7. Concurrent registration uniqueness without an orphan user.
8. Foreign-key rejection of orphan references.
9. Explicit application write enablement and non-destructive deletion/history.
10. SQL injection values remain parameters.
11. Unsupported query operators fail explicitly.
12. Real loopback HTTP registration/login/JWT refresh, role rejection, faculty approval,
    notification creation, coordinator analytics, marks/attendance uploads, and both SQL aggregation shapes.
13. Lossless copy and validation of fixtures for all 30 model families; interrupted
    streaming/resumption; repeated execution; source change detection; source identity
    rejection; accidental-new-run rejection; baseline recovery export; post-cutover
    insert/update/delete reconstruction; export non-overwrite protection; refusal to
    export a failed validation as a complete recovery snapshot.

Schema creation runs twice against the local PostgreSQL engine to verify additive
repeatability. Recovery tests compare canonical BSON hashes after EJSONL round trips.
Mock source objects expose only read methods; no MongoDB instance is used by the suite.

## Limits and operator release gates

Frontend `npm ci` followed by `npm run build`: **PASS** using the existing lockfile
and unchanged frontend sources. TypeScript compilation and Vite production bundling
completed. Vite reported an existing chunk-size warning (largest chunk about 539 kB);
bundle optimization is separate from database migration.

These checks do not certify unobserved production data, every browser workflow,
production topology/capacity, real TCP service reconnection/reboot behavior, or an
actual MongoDB recovery import. Complete the documented isolated data rehearsal,
backup restore, file-reference checks, business acceptance and service restart tests.
PostgreSQL reconnect behavior under actual network/service failures must be tested by
the operator with the chosen VPS service and driver configuration.

No before/after performance improvement is claimed. Use the provided read-only
query-plan utility and representative MongoDB/PostgreSQL endpoint workloads, with
documented data volume, cache conditions, concurrency, latency and resource measurements.

Native legacy import/cleanup/restore utilities are intentionally disabled rather than
silently redirected to another database. Their standalone bulk maintenance workflows
require separately reviewed PostgreSQL tooling; normal marks/attendance HTTP workflows
are covered. Unknown collections, unsupported BSON, source unique-index semantics,
TTL/special collections and unresolved integrity failures block completion.

Backend dependency installation reported 12 security advisories (6 moderate, 3 high,
3 critical). They were not automatically upgraded as part of database migration.
The frontend lockfile installation reported 18 (11 moderate, 6 high, 1 critical).
Review the current dependency audit and remediate/test it before production release.
Credential rotation and secrets in historical/legacy materials remain operator-owned;
new migration code and environment examples contain no production credentials.

Actual source counts/indexes, validation reports, independent backup evidence and a
performance comparison must be produced by the operator using the runbook. They are
not fabricated from fixture tests.
