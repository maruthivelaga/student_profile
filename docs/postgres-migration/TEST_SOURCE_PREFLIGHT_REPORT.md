# Atlas-to-Neon test source preflight results

Date: 2026-12-18 (Asia/Calcutta).

Run ID: atlas-neon-test-1797565223465-122302.

## Outcome

The diagnostic read-only source preflight passed. No PostgreSQL schema creation or data copy has been performed. Migration remains blocked on the unprovided Neon project storage limit. The operator confirmed no other applications or jobs are writing to either test database.

Scanned 241135 records across 30 collections; all collection counts matched the scanned counts. Mapping errors: 0. Duplicate surplus records across inspected unique indexes: 0. All 30 collections have supported mappings.

Source collection options and unique-index mapping semantics passed. No unsupported TTL, capped, time-series or clustered collection options were found. This is source preflight, not destination reconciliation; destination hashes, BSON reconstruction, relationships, interruption/resumption and idempotency remain untested with real data.

The earlier five-minute dry-run timeout was resolved by a separate bounded diagnostic with per-collection progress. The diagnostic completed successfully; this report supersedes the earlier incomplete source-preflight result.

## Connection and privilege evidence

The pinned Atlas and direct Neon test connections passed authenticated identity checks. Neon verified PostgreSQL 15+ (server_version_num 180007), TLS1.3 and SCRAM-SHA-256-PLUS. Atlas permissions were accepted as APPROVED_TEST_ONLY_EXCEPTION; server-side read-only privileges were not verified. Only read APIs were used for the MongoDB source. APP_ALLOW_WRITES remained empty. No production access or cutover occurred.

## Measured source storage

- Logical MongoDB data: 82531129 bytes.
- Physical MongoDB collection storage: 28422144 bytes.
- MongoDB indexes: 13303808 bytes.
- Canonical BSON-preserving representation: 141166254 bytes.

The operator reported Neon storage usage of 32.01 MB, but no maximum storage limit. Available migration headroom cannot yet be verified.

For planning only, reserve roughly 3?6 times the canonical representation (about 424?847 MB), plus additional transient space. This is a conservative budget for typed tables, source archives, normalized children, indexes and validation scratch, not a measured PostgreSQL size or guaranteed upper bound. PostgreSQL compression, index growth, retained history and workload can materially change usage. A numeric project limit is required before allocating destination data.

## Actual collection inventory

| Collection | Source count | Scanned | Mapping errors |
| --- | ---: | ---: | ---: |
| projects | 1649 | 1649 | 0 |
| activityscores | 0 | 0 | 0 |
| auditlogs | 0 | 0 | 0 |
| cocurricularactivities | 1051 | 1051 | 0 |
| cambridgecertifications | 2012 | 2012 | 0 |
| communicationscores | 1661 | 1661 | 0 |
| activitycertifications | 0 | 0 | 0 |
| leadershipscores | 744 | 744 | 0 |
| cambridgescoremaps | 5 | 5 | 0 |
| extracurricularscores | 722 | 722 | 0 |
| companies | 0 | 0 | 0 |
| extracurricularactivities | 1403 | 1403 | 0 |
| counsellors | 130 | 130 | 0 |
| activityscoremaps | 5 | 5 | 0 |
| users | 4238 | 4238 | 0 |
| projectscores | 1120 | 1120 | 0 |
| physicalfitnessactivities | 539 | 539 | 0 |
| physicalfitnessscores | 260 | 260 | 0 |
| certificationscores | 4564 | 4564 | 0 |
| codingchallengescores | 766 | 766 | 0 |
| academics | 23211 | 23211 | 0 |
| notifications | 23139 | 23139 | 0 |
| achievements | 0 | 0 | 0 |
| profiles | 3998 | 3998 | 0 |
| codingchallenges | 1297 | 1297 | 0 |
| attendances | 149032 | 149032 | 0 |
| leadershipactivities | 1116 | 1116 | 0 |
| cocurricularscores | 553 | 553 | 0 |
| certifications | 13818 | 13818 | 0 |
| students | 4102 | 4102 | 0 |

## Not yet performed

Schema creation, data copying, destination count/hash/BSON/relationship reconciliation, actual interruption/resumption and idempotency checks, and recovery export remain unrun. Application/API smoke tests are excluded by request. Missing records, content mismatches, destination duplicates and copied-record failures are unmeasured, not zero.

Detailed count and index evidence is in TEST_SOURCE_DRY_RUN_RESULTS.json and TEST_SOURCE_INDEX_RESULTS.json. No database credentials, connection strings, document bodies or student identifiers are included.
