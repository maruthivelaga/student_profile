# Live Atlas-to-Neon test preflight

Date: 2026-12-18 (Asia/Calcutta).

Run ID: `atlas-neon-test-1797565223465-122302`.

## Outcome

**Stopped before migration.** Live connection checks passed, but the read-only
dry-run exceeded its five-minute deadline. There is no completed dry-run report,
and no schema creation or data copying was executed. No successful migration or
data validation is claimed. The source remains unchanged by this utility.

## Actual results

| Check | Result |
| --- | --- |
| Exact pinned Atlas and Neon test identities, local preflight | Passed |
| Configured production deny lists and pinned mode | Checked locally; empty lists permitted only under the approved pinned mode |
| Neon direct endpoint connection | Passed |
| PostgreSQL version requirement, 15+ | Passed; server_version_num `180007` |
| Neon TLS certificate validation | Passed; TLS 1.3 |
| Neon channel binding | Passed; SCRAM-SHA-256-PLUS |
| Neon server database and account identity | Matched private profile |
| Destination database size | 7,790,592 bytes |
| Existing destination user tables/views/sequences | 0 |
| Destination CREATE schema permission | Present |
| Atlas authenticated identity | Matched private test profile |
| Atlas topology | Replica set |
| Atlas account privileges | APPROVED_TEST_ONLY_EXCEPTION; read-only privileges were **not** verified |
| Source inspection/dry-run | Started read-only; exceeded five-minute deadline and stopped |
| APP_ALLOW_WRITES | Empty |
| Schema creation and migration | Not run |
| Count/hash/BSON/relationship validation | Not run |
| Interruption/resumption and idempotency rehearsal | Not run |
| Recovery export | Not run |
| Application/API smoke tests | Skipped by request |
| Production access or cutover | None |

The generated private profiles initially had incorrectly escaped Windows report
paths. The local path serialization was corrected and local report writing verified
before the final dry-run. The final attempt saved a source-permission report, then
timed out during the read-only inspection. No raw credentials, connection strings
or source document content are included here.

## Record reconciliation

Source and destination collection counts, missing/extra records, duplicate records,
content mismatches and copied-record failures are **unmeasured**. Zero records were
copied by this attempt. There is no completed reconciliation report.

## Remaining prerequisites

1. Resolve the incomplete dry-run with bounded per-collection diagnostics; the
   timeout by itself does not identify a mapping, index or data-integrity failure.
   Do not bypass the dry-run or treat it as passed.
2. Confirm no other applications or scheduled jobs are writing to either test
   database. The source write-freeze token was not asserted by this attempt.
3. Obtain the Neon project's storage limit and usage from the operator. SQL reports
   current database size, not available project storage quota. Estimate migration
   headroom after source inspection completes, before schema creation or copying.
4. Recheck the destination's freshness before additive setup. No destructive
   cleanup is permitted. Retain the run ID for this unstarted copy; use a fresh
   destination/run for an independent future rehearsal.

The operator's approval to execute the test migration remains valid. These are
technical prerequisites, not a request to repeat authorization. No background
database process from this attempt remains running.
