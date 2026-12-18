# Test-only Neon fixes and local verification

Date: 2026-12-16. Status: **implementation complete; actual Atlas/Neon connections and rehearsal remain pending approval**.

No production MongoDB, VPS or production PostgreSQL connection was opened. No Neon or
Atlas connection was opened, including the isolated test services. No production `.env`,
deployment, PM2, Nginx or Docker configuration was changed. No credentials were printed,
persisted in the repository or committed. No database user was created. No destructive
SQL or migration against an external database was executed. APP_ALLOW_WRITES stayed empty.

## Fixes against the original review

| Review finding | Implemented correction and evidence |
| --- | --- |
| Pooled endpoint and persistent-session requirements | All Neon rehearsal profiles reject pooled endpoints. Migration uses an explicit direct session and session advisory lock, with a separate data-transaction drain barrier. Offline tests reject pooler URLs. |
| PostgreSQL version | Every new Neon client checks server_version_num >= 150000 before returning it to the pool. Mock tests accept 15 and reject 14. Actual remote version remains unqueried. |
| TLS configuration | Neon config uses explicit connection fields, verified hostname/certificate TLS and minimum TLS 1.2. No URL parsing can replace the SSL object. Insecure overrides and unexpected URL options are refused. |
| Channel binding ignored by URL alone | Explicit enableChannelBinding plus authentication guards require SCRAM-SHA-256-PLUS. Cleartext, MD5, unbound SCRAM and unverified TLS fail closed. Completed authentication and negotiated TLS are checked before any application query. |
| Fixed short timeout | Configurable connection/acquisition, client query, idle and statement limits; conservative Neon defaults and TCP keepalive. Non-Neon default connection timeout remains unchanged at five seconds unless explicitly configured. |
| Session-lock loss | Error/end listeners, periodic ownership checks and bounded heartbeat deadlines abort the runner and close only its own work sockets. All migration work is fenced, and a resumed runner drains earlier data transactions before proceeding. No service restart, backend termination or privilege change is used. |
| Broken client reuse and uncertain COMMIT | Failed rollback/network failure discards the client. Uncertain commit outcome is surfaced explicitly and is never automatically replayed. Tests cover disposal and a subsequent fresh-client success. |
| Shared credential selector | Explicit private setup, migration, SELECT-only smoke and recovery profiles outside the repository. Roles must be distinct and match the selected URL. Profile switches require a new process; production credentials are not fallback values. |
| Atlas source identity/permissions | Explicit SRV host, database, user and authentication-source allowlists; verified TLS; authenticated identity and database-wide read privilege checks. Accounts with write privileges fail. No account creation or source modification occurs. |
| Fresh destination | Setup rejects existing app/migration tables, views and sequences and never resets a target. Endpoint/database provenance also requires the operator's explicit isolated-test attestation. |
| Existing tests actually use PGlite | Local fixture tests remain PGlite-only, using an explicit synthetic-engine write hook instead of setting APP_ALLOW_WRITES. A separate gated pg-based Neon suite is implemented. No synthetic write hook can permit writes in active rehearsal mode. |
| Read endpoints with persistence | Rehearsal always rejects model mutations. The smoke role must be effectively SELECT-only, including inherited/ownership and sequence privileges, and sessions/transactions use read-only mode. Smoke requests use GET only and the journal count is checked unchanged. |
| Production approval needed for startup | A strictly isolated SELECT-only smoke profile can read a matching validated test run for readiness. It cannot create an approval, enable writes or deploy; the normal production approval path is unchanged. Rehearsal CLI approval is disabled. |
| Duplicate counter hardcoded to zero | Source and destination duplicate surplus counts are measured per declared unique index. Source inspection uses bounded read-only aggregation without disk spills; validation stores batched hashed keys in the separate migration schema. The metric's multi-index scope is explicit and any duplicates block PASS. |
| Empty recovery collections omitted | Source manifest names are included, with explicit zero counts, empty EJSONL files and their checksums. Local recovery round trips verify this behavior. |
| Unmeasured remote latency | Copy batch events now include document/byte counts and duration; validation includes collection duration. Actual latency, throughput and capacity remain measurements for the separately approved real-data rehearsal, not claims from local tests. |

Strict channel-binding enforcement uses narrow hooks in the installed node-postgres
driver because its documented enable flag alone permits negotiation rather than proving
strict require behavior. The lockfile and compatibility tests protect those assumptions;
driver upgrades need these tests and the eventual real-service handshake verification.

## Verification performed

| Command | Result | Scope |
| --- | --- | --- |
| backend: npm test | **35 passed, 0 failed, 1 skipped** | TypeScript build, 14 regression/migration fixture tests, 21 offline Neon compatibility tests; gated remote suite skipped |
| backend: npm run test:neon:compat | **21 passed, 0 failed** | Local policy, driver construction/authentication mocks, permissions/version mocks, socket/DNS-denial subprocesses, lock-loss/blackhole/rollback/reconnect simulations |
| backend: npm run test:neon:integration | **1 skipped, 0 live tests executed** | Connection approval absent; no profile loaded or socket opened |
| frontend: npm run build | **PASS** | Existing lockfile dependencies and unchanged frontend sources; existing large-chunk warning remains |

Local regression coverage includes all 30 mapped model families, missing/null/BSON/ID
preservation, lossless source archives, hashed relational reconstruction, registration
races/rollback, auth/JWT and role checks, faculty approvals, coordinator analytics,
marks/attendance, notifications, FK rejection, pagination, interruption/resumption,
repeat execution, duplicate metrics, recovery insert/update/delete reconstruction and
empty-collection manifests. Fixture writes occur only in an explicitly injected PGlite
engine; no application-write enablement flag is set.

The zero-socket compatibility test launches profile-check, preflight, inspect and execute
in subprocesses with networking denied and approval absent. It asserts no attempted
socket and no password text in output. These use synthetic private profiles only.

No real-data counts, certificates, server identities, role grants, connection-failure
outcomes, index/constraint behavior or performance results have been invented for Neon.

## Exact configuration and complete modified-file list

Create the four private files from [NEON_TEST_PROFILES.md](NEON_TEST_PROFILES.md), using
the complete placeholder-only examples linked there. Use a rotated direct connection
credential, an independently confirmed isolated database/branch and an existing Atlas
test read-only account. Never save filled profiles inside this repository.

The complete content-change inventory for this implementation is
[NEON_MODIFIED_FILES.json](NEON_MODIFIED_FILES.json). It distinguishes source/docs from
generated build outputs and is based on a content snapshot taken at the start of this
task, rather than including all earlier migration changes already in the working tree.
No Git staging, commits or production configuration changes were performed.

## Remaining limitations and next approval boundary

- Actual Neon version, TLS certificate chain, SCRAM-SHA-256-PLUS availability, grants,
  identity sequence permissions and schema execution are **not yet live-verified**.
- Atlas's actual test identity, read-only privileges, source data shape, unique/index
  semantics and writer freeze remain to be verified using the explicit private profile.
- Host/database allowlisting and fresh namespace inspection cannot independently prove
  a branch's provenance; confirm it in the Neon Console. Never select a production endpoint.
- Remote latency, storage/WAL/archive growth and real network/reconnection behavior need
  the approved test services. Local simulations prove guard behavior, not cloud availability.
- Unsupported sparse/partial/collation unique indexes, special/TTL collections, unsafe
  BSON mappings or unresolved source integrity issues block the rehearsal rather than
  being silently converted. Duplicate surplus counts can count one record under several
  violated indexes; per-index metrics make that explicit.
- Smoke tests require suitable migrated users. They deliberately avoid side-effecting
  profile/scoring reads and never create test users or registrations on Neon.
- The new duplicate-validation scratch table changes the mapping fingerprint. Use a fresh
  destination/run, as required; do not reuse an old destination or remove its data.
- Existing dependency advisory and full production acceptance gates remain documented in
  TEST_RESULTS.md. No dependency versions were upgraded during this test-only fix.

**Stop point:** private profiles may be prepared and checked locally. Do not set the
connection approval token or run remote preflight, Atlas inspection, DDL, copy or remote
smoke tests until the next explicit approval. Application writes remain disabled even
after that approval; the approved operation would be an isolated rehearsal only.
