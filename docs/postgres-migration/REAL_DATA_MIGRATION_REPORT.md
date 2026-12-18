# Real-data Atlas-to-Neon test rehearsal ? partial copy stopped

Date: 2026-12-18 (Asia/Calcutta).

Run ID: atlas-neon-test-1797565223465-122302.

## Outcome

**Not a successful complete migration.** PostgreSQL rejected a timestamp input in the second Cambridge certification batch with SQLSTATE 22009 (invalid time zone displacement). One source issueDate has expanded-year syntax that the current PostgreSQL timestamp input path rejects. This is a date mapping/representation blocker; the source value was not changed, rounded or replaced. No constraint or identity/security check was bypassed.

The failed 1,000-record transaction rolled back. Its original BSON documents and error codes were retained in the failure archive without advancing its checkpoint. No later collection was copied after this failure. All earlier committed checkpoints remain intact.

## Actual totals

- Source records: 241135.
- Committed typed records across the 30 destination collection tables: 181588.
- Preserved BSON source archive records: 182588.
- Source records not copied into typed collection tables: 59547.
- Unresolved rejected-batch records: 1,000, all SQLSTATE 22009.
- PostgreSQL-incompatible issueDate values found in the affected source collection: 1.
- Application change-journal records: 0.
- Database physical size after stopping: 317,677,568 bytes.
- User-reported project storage limit: 1 GB; initial project usage: 32 MB.

One incompatible timestamp caused the entire batch to be rejected; this does not mean that all 1,000 rejected documents contain bad dates. No source records were modified or deleted. Uncopied records remain in the Atlas test source. This report contains no source document bodies, identifiers, raw dates or credentials.

## Checks performed

| Check | Result |
| --- | --- |
| Pinned test identities and production deny-list policy | Passed before connections |
| Neon direct endpoint, verified TLS1.3 and SCRAM channel binding | Passed |
| PostgreSQL 15+ | Passed; server_version_num 180007 |
| Destination freshness before setup | Passed; no user objects |
| Atlas source permissions | APPROVED_TEST_ONLY_EXCEPTION; not a passed read-only account check |
| Read-only source inspection | 30 collections; 241,135 records; 0 mapping errors in existing source-only checks |
| Source unique-index duplicate inspection | 0 duplicate surplus records |
| Schema setup | Additive setup completed |
| Schema/grants | 89 indexes, 41 application FKs, required table and sequence permissions verified |
| Actual interruption | Process terminated after first committed 100-user checkpoint |
| Interruption state | 100 users, 100 BSON archives, 0 unresolved failures, 0 app journal records |
| Actual resumption | Completed all 4,238 users without duplicating the initial 100; continued copying other collections |
| Cambridge source reference diagnostic | 2,012 student references and 1,547 non-null reviewer references all match completely copied parents |
| Timestamp diagnostic | issueDate: 1 PostgreSQL-incompatible expanded-year value; other inspected date fields: 0 |
| Backend build and offline tests after batch improvements | Passed; 48 passed, 0 failed, 1 gated remote test skipped |
| APP_ALLOW_WRITES | Empty |
| Production access/deployment/cutover | None |

## Not completed

Full destination content/BSON/hash reconciliation, complete relationship verification, repeated execution/idempotency and recovery export were not performed because copying failed. These are not passed checks. Missing/uncopied record counts are measured above; content mismatch and destination duplicate totals remain unmeasured. A complete recovery manifest cannot be generated for an unvalidated partial run. Application/API smoke tests were skipped by request.

## Per-collection inventory

| Collection | Source | Typed destination | BSON archive | Uncopied | Rejected batch |
| --- | ---: | ---: | ---: | ---: | ---: |
| projects | 1649 | 0 | 0 | 1649 | 0 |
| activityscores | 0 | 0 | 0 | 0 | 0 |
| auditlogs | 0 | 0 | 0 | 0 | 0 |
| cocurricularactivities | 1051 | 0 | 0 | 1051 | 0 |
| cambridgecertifications | 2012 | 1000 | 2000 | 1012 | 1000 |
| communicationscores | 1661 | 0 | 0 | 1661 | 0 |
| activitycertifications | 0 | 0 | 0 | 0 | 0 |
| leadershipscores | 744 | 0 | 0 | 744 | 0 |
| cambridgescoremaps | 5 | 0 | 0 | 5 | 0 |
| extracurricularscores | 722 | 0 | 0 | 722 | 0 |
| companies | 0 | 0 | 0 | 0 | 0 |
| extracurricularactivities | 1403 | 0 | 0 | 1403 | 0 |
| counsellors | 130 | 0 | 0 | 130 | 0 |
| activityscoremaps | 5 | 5 | 5 | 0 | 0 |
| users | 4238 | 4238 | 4238 | 0 | 0 |
| projectscores | 1120 | 0 | 0 | 1120 | 0 |
| physicalfitnessactivities | 539 | 0 | 0 | 539 | 0 |
| physicalfitnessscores | 260 | 0 | 0 | 260 | 0 |
| certificationscores | 4564 | 0 | 0 | 4564 | 0 |
| codingchallengescores | 766 | 0 | 0 | 766 | 0 |
| academics | 23211 | 23211 | 23211 | 0 | 0 |
| notifications | 23139 | 0 | 0 | 23139 | 0 |
| achievements | 0 | 0 | 0 | 0 | 0 |
| profiles | 3998 | 0 | 0 | 3998 | 0 |
| codingchallenges | 1297 | 0 | 0 | 1297 | 0 |
| attendances | 149032 | 149032 | 149032 | 0 | 0 |
| leadershipactivities | 1116 | 0 | 0 | 1116 | 0 |
| cocurricularscores | 553 | 0 | 0 | 553 | 0 |
| certifications | 13818 | 0 | 0 | 13818 | 0 |
| students | 4102 | 4102 | 4102 | 0 | 0 |

## Implementation changes made during rehearsal

The original per-record transport took approximately 125 seconds for the initial 100-user batch. Bounded, insert-only batch transport was added in batch-storage.js; engine.js uses it while keeping atomic checkpoints, archive-hash checks, conflict refusal, failure recording and advisory fencing. Schema, storage mapping code and runtime write behavior were not changed. Batches remain limited to 1,000 records and 4 MiB canonical input, and the test runner monitors an 850 MB database safety threshold. The schema mapping fingerprint remained unchanged for resumption.

Validation reads were batched while retaining checks for every document, and duplicate-key staging was bounded to the configured batch size. Recovery export has an optional bounded RECOVERY_BATCH_SIZE of 1?1,000, default 100. Neither the optimized full validation nor recovery export was executed remotely after the copy failure. All changes passed offline regression tests before their planned remote use. The current error path logs rejected records individually; it completed successfully but took longer than normal bulk transport.

Changed implementation files: backend/scripts/migration/batch-storage.js, engine.js, duplicates.js, export-recovery.js, and backend/tests/postgres.test.js. Reports and inventories were added under docs/postgres-migration. Private profiles, helper runners and recovery verification preparation contain no committed credentials and are outside tracked source or under ignored node_modules.

## Safe next step

Review lossless handling and preflight validation of expanded-year dates before another copy attempt. Do not silently edit the Atlas source, replace the date, skip the document, disable constraints, or mark the run validated. Any semantic mapping change must respect the existing mapping fingerprint gate; use a new isolated destination/run when required. Preserve this partial test database and its failure archive. Never drop, truncate or delete it automatically.

No live migration or background database process from this attempt remains running. No production rollback is necessary because production was never accessed or switched. Detailed counts for all 42 base tables and checkpoints are in REAL_DATA_MIGRATION_RESULTS.json.
