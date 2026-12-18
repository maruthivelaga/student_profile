# Lossless timestamp fix and offline verification

Date: 2026-12-18 (Asia/Calcutta).

## Implemented behavior

The shared `backend/database/timestamps.js` adapter encodes supported JavaScript/
BSON date instants into PostgreSQL-compatible UTC timestamp syntax and decodes
PostgreSQL timestamp projections into exact JavaScript millisecond instants.
Supported positive expanded years retain their original value; the source date is
never corrected, clamped, replaced or skipped.

The adapter handles astronomical year zero/BC conversion, UTC and numeric offsets
(including historical offset seconds), valid boundary dates, null and missing
values. It avoids intermediate Date range overflow when applying offsets near the
JavaScript maximum. Values below PostgreSQL's finite timestamp range, invalid
dates and additional significant sub-millisecond precision produce explicit,
redacted field-level errors rather than silent rounding or invalid Dates.

Runtime writes, migration batch writes, hydration, date filter parameters,
date-valued distinct reads, known aggregate lookup documents and recovery date
reconstruction now use this adapter. Original BSON archival serialization and
content hashing are unchanged. Date-containing JSONB metadata stays JSONB; only
schema-declared timestamp fields use the native timestamp encoder.

Source preflight uses the same validation/range rules as the write paths. Noncanonical
source date strings whose formatting would change during typed projection are
rejected for explicit review rather than silently normalized. Runtime date inputs
are normalized to their UTC instant. Dry-run reports include dateIssues summaries
containing field, error code and count, with no raw values or record identifiers.

## Mapping-version safety

The mapping version is now `student-profile-relational-v2-timestamps`. Its fingerprint
includes the shared adapter and migration batch serializer as well as schema,
storage, BSON codec and catalog code. Dry-run reports record the full fingerprint.

The existing v1 partial rehearsal has **not** been upgraded, edited or resumed.
Its run metadata and checkpoints remain untouched. The existing version-mismatch
gate rejects that run under the corrected mapping, and an offline regression test
proves rejection. Do not update the recorded fingerprint to bypass this check.

A fresh isolated test destination/run is the conservative next rehearsal path.
Preserve the old partial database and failure archive, and account for their
storage when checking project headroom. A version-transition mechanism, if desired,
would require a separate explicit design and validation; none was added here.
The native schema column type remains timestamptz; no live DDL was executed.

## Verification

Backend command: `npm.cmd test` from `backend`.

- TypeScript production build: passed.
- Tests: **55 passed, 0 failed, 1 gated remote test skipped** (56 total).
- No live Atlas or Neon connection was opened during this fix.
- APP_ALLOW_WRITES remained empty; no production configuration was changed.

Coverage includes:

- Ordinary and positive expanded-year dates, offsets, year zero/BC, PostgreSQL's
  lower finite boundary and JavaScript's upper Date boundary.
- Exact epoch milliseconds, BSON hashes and JSON/API serialization through local
  PostgreSQL under both UTC and Asia/Kolkata timezones, including historical offset
  seconds and leap-day/year-zero behavior.
- Null versus missing fields; invalid dates, unsupported ranges and precision-loss
  errors; redaction of original values and identifiers.
- Runtime write/read/projection paths, equality/range/list filters, date distinct
  values and recovery reconstruction.
- An expanded-year Cambridge fixture in the existing all-30-model migration,
  interruption/resumption, repeated copy, reconciliation and recovery-export test.
- Fingerprint changes when either the adapter or batch serializer changes, and
  rejection of legacy run fingerprints.
- Existing authentication, authorization, transaction rollback, unique constraints,
  SQL injection defenses, source privilege gates and Neon policy regressions.

These are offline results against local in-memory PostgreSQL. They do **not** claim
that the corrected mapping has completed a real Atlas-to-Neon rehearsal. That live
copy and its full validation, idempotency and export checks remain outstanding.
Application/API smoke tests against Neon remain excluded by request.

## Modified implementation files

- backend/database/timestamps.js (new shared adapter)
- backend/database/storage.js
- backend/database/filter.js
- backend/database/collection.js
- backend/scripts/migration/batch-storage.js
- backend/scripts/migration/engine.js
- backend/scripts/migration/cli.js
- backend/scripts/migration/export-recovery.js
- backend/tests/timestamps.test.js (new)
- backend/tests/postgres.test.js

This report, the architecture/runbook date notes and the link from the historical
review were also updated. Credentials, source document bodies and original date
values were not written into repository documentation or test fixtures.
