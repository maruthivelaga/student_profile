# Atlas test source to Neon rehearsal: compatibility review

Implementation update: the test-only fixes are now recorded in
[NEON_FIXES_AND_TEST_REPORT.md](NEON_FIXES_AND_TEST_REPORT.md), with exact private profiles
in [NEON_TEST_PROFILES.md](NEON_TEST_PROFILES.md). The findings below describe the original
pre-fix audit and are retained as its historical record. Remote execution is still unapproved.

Date: 2026-12-16. Status: **inspection complete; real-data rehearsal not authorized or executed**.

Only repository files, installed driver code, a synthetic offline pg.Client constructor,
and public vendor documentation were inspected. No Atlas, Neon, VPS, production database,
or application listener was contacted. No application writes were enabled. No private
connection string was stored, printed, or committed. Production configuration is unchanged.

The connection string supplied in chat contains a password and identifies a pooled
endpoint. Rotate that password before use. Obtain the replacement direct URL privately
from the Neon Console; do not reuse the pasted credential or construct an endpoint by guesswork.

## Compatibility findings

| Area | Finding | Required action before rehearsal |
| --- | --- | --- |
| PostgreSQL version | Generated unique indexes use NULLS NOT DISTINCT, requiring PostgreSQL 15+. Actual Neon version has not been queried. | Read server_version_num after approval and reject versions below 150000. |
| Other SQL | JSONB, arrays, identity columns, ON CONFLICT, deferred FKs, views, PL/pgSQL DO blocks and lateral joins are ordinary PostgreSQL features. No custom extension, filesystem access or superuser SQL is required by schema setup. | Execute DDL on the fresh test destination and independently inspect actual constraints/indexes/views. Static compatibility is not execution evidence. |
| Endpoint | Supplied endpoint is pooled. CLI execute/validate hold pg_try_advisory_lock(728192) on a checked-out client across multiple transactions. | Use a direct endpoint for every migration/schema/validation/recovery operation. Reject pooled migration URLs before connecting. |
| TLS | pg 8.23.1 parses sslmode=require and enables TLS. Offline inspection shows certificate verification is not disabled with the currently installed parser. That parser warns that require semantics may change in a future major release. | Use explicit sslmode=verify-full and retain hostname/certificate verification. Never use rejectUnauthorized=false to work around a failure. Verify negotiated TLS after approval. |
| Channel binding | Offline construction with synthetic credentials and channel_binding=require produced enableChannelBinding=false. Current pool configuration does not set enableChannelBinding. | Explicitly configure channel-binding support and verify authentication behavior. Enabling it when offered is not proof of strict require enforcement; reject silent fallback if strict enforcement is required. |
| Pool | Default max=5, idle timeout=30 seconds, acquisition/connect timeout=5 seconds, statement timeout=30 seconds. Migration consumes one connection for its lock plus at least one for work. | Start migration with max=3, batch size=100 and one worker; minimum max=2. Make acquisition/connect timeout configurable, initially 30 seconds for remote/cold-start tolerance. Keep query timeout independently bounded. |
| Pooled runtime | Runtime uses transaction advisory locks, which are scoped differently from the migration session lock. Schema-qualified SQL avoids search_path dependence. statement_timeout is currently a startup/session setting. | Initially use a direct connection for read-only smoke tests. If testing a pooled runtime later, verify startup parameter handling and use transaction-local timeout settings where appropriate. |
| Credential separation | Every PostgreSQL path currently reads DATABASE_URL; there is no separate migration URL selector. Separate process environments can supply separate URLs, but the code does not verify environment provenance. | Maintain isolated setup, migrator, and read-only smoke-test profiles. Never use the database owner as the runtime credential. Add test-only endpoint/database allowlisting before any remote execution. |
| Atlas source | An Atlas-addressed MONGO_URI exists locally. MIGRATION_MONGO_URI and MIGRATION_MONGO_DATABASE are not configured in the inspected local environment. No source identity or permissions have been verified remotely. | Explicitly select the known Atlas test database and an existing read-only account. Do not automatically reuse application credentials. Check effective privileges using the existing connectionStatus validation. |
| Source consistency | Copy/resume requires a maintained write freeze. Neither an Atlas hostname nor read-only migration credentials prevent another application from changing the source. | Use a stable test snapshot and attest that all test-source writers are blocked. Check TTL/special collection/index conditions; do not modify the source to bypass them. |
| Fresh destination | The code checks run/source consistency but does not independently prove that a supplied Neon branch/database is a new isolated rehearsal target before schema setup. Branches can inherit their parent's data. | Confirm branch/database provenance privately and reject existing application/migration data. Never clear a populated target; use another fresh database or branch. |
| Roles/sequences | DDL needs an owner/setup role; normal copy does not write the change journal or consume its identity sequence. Runtime startup reads approval/run metadata. | Inspect actual schema/table/view grants and sequence privileges separately. Read-only Neon smoke tests must not insert journal rows or advance sequences to test permissions. |

Neon documents transaction pooling and explicitly excludes session-level advisory locks
from pooled connections. Direct sessions are intended for migrations and session state:
[Neon connection pooling](https://neon.com/docs/connect/connection-pooling).

The minimum PostgreSQL version follows the introduction of NULLS NOT DISTINCT:
[PostgreSQL 15 release notes](https://www.postgresql.org/docs/15/release-15.html).
The actual selected Neon version remains unverified:
[Neon version support](https://neon.com/docs/postgresql/postgres-version-support).

Driver TLS/URL interaction and the explicit enableChannelBinding option are documented
by [node-postgres SSL support](https://node-postgres.com/features/ssl).
Atlas supports the connectionStatus command used by the source verifier:
[MongoDB connectionStatus](https://www.mongodb.com/docs/manual/reference/command/connectionstatus/).

## Reliability and reporting gaps found in the implementation

1. **Lost session-lock connection is not fenced.** The CLI keeps its session lock on
   one client but performs copy work through other pooled clients. It has no lock-loss
   cancellation/heartbeat. A lost lock must abort work; reconnection must not silently
   continue an unfenced migration.
2. **Broken transaction clients are always released normally.** pool.js attempts
   rollback, suppresses rollback failure and calls release() without marking a broken
   connection for disposal. Connection failure handling needs targeted verification
   and error-aware release. Never automatically replay a transaction with an uncertain
   commit outcome; resume by checking durable checkpoints and content hashes.
3. **Existing tests are not Neon tests.** postgres.test.js injects PGlite, substitutes
   its own pool, and sets APP_ALLOW_WRITES internally for synthetic tests. Pointing
   DATABASE_URL at Neon does not change that. A separate read-only Neon smoke suite
   is required; the current suite must not be represented as real Neon validation.
4. **Some reads attempt persistence.** Profile retrieval can create a missing profile;
   scoring reads can update stored scores. Keep APP_ALLOW_WRITES empty, disable warmup
   and automatic imports, and use a SELECT-only smoke credential. Classify blocked
   side-effecting reads explicitly instead of enabling writes to make tests pass.
5. **Startup requires an approved migration run.** Read-only API smoke testing needs
   either an explicit test-only startup approval after repeat-copy and validation, or
   a reviewed test-only readiness path. This is distinct from enabling writes or
   approving any production deployment. Plan this before calling the API suite.
6. **Duplicate reporting is incomplete.** duplicateRecords is initialized to zero;
   uniqueness constraints catch insertion conflicts, but that field is not an
   independently measured source duplicate count. Add measured duplicate checks or
   clearly scoped metrics before using the final report as evidence.
7. **Recovery exports omit empty collections from the manifest.** Export enumeration
   uses archive/journal rows rather than the complete source collection manifest.
   Empty collection names and zero counts need explicit preservation in the rehearsal
   report/export manifest.
8. **Remote latency is unbenchmarked.** Copy and validation issue multiple queries per
   document. Local embedded timings do not establish acceptable Atlas-to-Neon speed,
   timeout settings, storage consumption or network-failure behavior.

## Proposed test-only preparation, subject to approval

Prepare a separate Neon rehearsal environment/profile and a dedicated read-only smoke
test runner. Do not edit the VPS environment, localhost production examples, PM2,
Nginx, Docker hosting or deployment settings. The following names describe isolated
profiles; they are not newly implemented environment-variable selectors:

- Setup profile: DATABASE_URL uses the fresh branch's direct owner/setup connection.
- Migration profile: DATABASE_URL uses a separate direct migration-role connection;
  MIGRATION_MONGO_URI and MIGRATION_MONGO_DATABASE explicitly select the Atlas test
  source; APP_ALLOW_WRITES remains empty.
- Smoke profile: DATABASE_URL uses a separate SELECT-only role on the same Neon test
  destination; APP_ALLOW_WRITES remains empty; AUTO_SEED=false,
  AUTO_WARMUP_SCORES=false and REDIS_DISABLED=true.

Use a newly generated run ID only when execution is approved. Reuse it for interruption,
resumption and idempotency testing within that one rehearsal. An independent rehearsal
uses a fresh branch/database and a new run ID. Never reset or truncate an old target.

## Execution sequence after explicit approval

1. Confirm the rotated private credential, direct endpoint, branch/database provenance,
   test-source identity and read-only privileges. Fail before DDL on any ambiguity.
2. Read server version, TLS status, current role, existing objects and ACLs. Record
   sanitized evidence. Capture baseline application-write flag and journal count.
3. Generate the local catalog, run Atlas inspection and dry-run, review mapping failures,
   unique/index semantics and source consistency. No source writes.
4. Explicitly create the additive PostgreSQL schema with the setup profile. Inspect
   relationships, NOT NULL/unique/FK constraints, indexes, views and identity sequence
   permissions. Switch to migration credentials for the copy.
5. Copy in bounded batches. Interrupt the migration client after a durable checkpoint,
   without stopping database services; resume with the same ID. Rerun execute after
   completion and prove that counts/hashes/checkpoints remain consistent.
6. Independently validate every collection and table, canonical BSON archive hashes,
   reconstructed data, null/missing distinctions, arrays/order, source and destination
   extras, measured duplicate counts and foreign/polymorphic references.
7. Export recovery into a new private directory, include empty collections, and compare
   exported counts and BSON content hashes with the validated archive. Verify checksums.
8. Keep the existing full regression suite isolated in PGlite, never retarget it to
   Neon. Run a separate approved Neon API smoke suite using read-only credentials and
   an empty APP_ALLOW_WRITES. No registration/update/delete API tests on Neon.
9. Test reconnect with a deliberately closed local client/pool and safe connection
   failure injection. Do not stop/restart Neon or Atlas, terminate database backends,
   revoke roles or change database configuration. Verify fresh connection/read success,
   failed-transaction behavior and lock-loss abort/resume with no unsafe commit replay.
10. Report actual measurements, run ID, sanitized endpoint identity, versions/TLS,
    collection/table counts, hash/reference discrepancies, idempotency/resumption and
    recovery evidence, API outcomes and reconnection results. Any unexplained discrepancy
    means FAIL or INCOMPLETE, never a successful migration claim.

## Present conclusion

**The SQL design is compatible in principle with Neon PostgreSQL 15+, but the current
configuration is not ready to execute this rehearsal unchanged.** Direct connection
selection, explicit TLS/channel-binding behavior, test/credential isolation, lock-loss
handling and reporting/test-harness gaps must be addressed first.

No real-data result is available yet. The eventual Atlas-to-Neon migration report must
be generated from the approved execution; it cannot be inferred from this inspection
or the earlier PGlite fixture results.
