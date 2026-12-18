# Review of the stopped timestamp migration

Date: 2026-12-18 (Asia/Calcutta).

This is the historical pre-fix review. The subsequent implementation and test
results are in [TIMESTAMP_FIX_AND_TEST_REPORT.md](TIMESTAMP_FIX_AND_TEST_REPORT.md).

## Conclusion

The blocked `cambridgecertifications.issueDate` is a valid JavaScript/BSON date
with a positive expanded year. A bounded read-only diagnostic of the existing
Neon TEST failure archive confirmed that the actual value is representable as a
PostgreSQL timestamp and can round-trip with exactly the original milliseconds.
The original date and record identifier were not printed or included in this report.

This is a representation/adapter defect, not evidence that Atlas must be edited.
The business meaning of an unusually distant date has not been assessed; preserving
the source value is separate from deciding whether that value should be corrected.

No implementation fix or migration resumption was performed during this review.
No source, destination or checkpoint records were modified. APP_ALLOW_WRITES stayed
empty. Only the pinned Neon TEST database was accessed remotely, using read-only
queries against the existing archive; Atlas and production were not accessed.

## Findings

### High: expanded-year encoding and hydration are both incomplete

`backend/database/codec.js` converts Date objects with `toISOString()`. For years
beyond four digits, JavaScript emits a leading plus and six-digit year. Both the
runtime write path in `backend/database/storage.js` and batch insertion in
`backend/scripts/migration/batch-storage.js` send these strings without a dedicated
PostgreSQL date encoder. PostgreSQL rejects this input form with SQLSTATE 22009.

Removing the leading plus for a supported positive expanded year allows storage,
but that alone is insufficient: PostgreSQL's JSON timestamp projection uses an
expanded-year form that `new Date(value)` does not parse correctly. The current
`hydrate()` implementation at storage.js:32 would produce an invalid Date, breaking
hash reconciliation and application reads even after an insert-only workaround.

Required correction: a shared, lossless encoder and decoder, used by runtime
writes, migration batch writes, hydration and date-valued query parameters where
applicable. Preserve the instant and millisecond precision, missing/null behavior,
BSON archive and original IDs. Do not clamp dates, replace years, set null, skip
documents or silently treat an unrepresentable date as representable.

### High: the current source-only date preflight is too permissive

`checkDocument()` at storage.js:53 tests whether JavaScript can parse the value.
It does not establish that the existing PostgreSQL write path can encode it, nor
that read-back hydration preserves it. Consequently all source-only mapping checks
passed before the copy failed on this value.

Add field-aware preflight validation using the same date adapter and supported
range rules. Error reports should name the collection, field and category, while
keeping raw dates and record identifiers private. Keep compatibility with the
required PostgreSQL 15+ baseline; the PG18 diagnostic used in this review is not
itself a portable production preflight implementation.

### Medium: mapping-version coverage must include the batch/date adapter

`mappingVersion()` in engine.js currently hashes schema.js, storage.js, codec.js
and catalog.js, but omits batch-storage.js. That module now constructs persisted
typed rows and children. A future change there can alter serialization without
changing the recorded mapping fingerprint.

Include the batch serializer and any new shared date adapter in mapping-version
coverage. Do not change the existing run's recorded mapping version to evade the
guard. Changing storage.js already changes the fingerprint. The conservative
rehearsal plan is a fresh isolated destination/run with the existing partial
database preserved. Recheck project storage headroom with both datasets retained.

## Evidence

Four synthetic offline checks ran against local in-memory PGlite, with zero remote
connections and zero failed assertions:

1. A valid expanded-year JavaScript Date passed the current source preflight but
   its ISO wire form was rejected by PostgreSQL with 22009.
2. An ordinary-year timestamp round-tripped correctly through current hydration.
3. A supported positive expanded year could be stored using PostgreSQL input
   syntax, but current hydration failed; explicit expanded-year decoding restored
   the exact original milliseconds.
4. A sufficiently early negative-year JavaScript date could not be represented by
   PostgreSQL timestamptz (22008), proving that a generic "strip the plus" patch
   cannot safely cover the whole BSON/JavaScript date domain.

Actual archived-value classification was then performed in a read-only transaction
against the pinned Neon TEST database. It inspected only issueDate values in the
1,000 rejected records. Exactly one had a positive expanded year; its proposed
native timestamp input passed, and explicit decoding preserved the original epoch
milliseconds exactly. Evidence containing only counts is saved in
`TIMESTAMP_REVIEW_EVIDENCE.json`. No changes were committed.

The last full backend build/offline suite from the migration attempt had 48 passed,
0 failed and 1 gated remote test skipped. That result predates this review and
does not validate a date fix: no date fix has been implemented yet.

## Proposed implementation and rehearsal sequence

1. Implement the shared adapter and extend fingerprint coverage without weakening
   the existing version, identity, TLS, source privilege or write gates.
2. Add regression coverage for ordinary dates, supported expanded years, null and
   missing values, epoch milliseconds, offsets, boundary/BC cases, unsupported
   ranges, archive hashes and API serialization.
3. Run the backend build and complete offline suite. Test both single-record and
   batch paths against a local SQL engine, including source-to-projection hashes.
4. Use a fresh approved isolated destination/run unless a separate, explicit
   version-transition design is reviewed. Preserve the current partial copy and
   its failure archive. Do not drop, truncate or delete any existing data.
5. Repeat identity/security/capacity preflight, migration, interruption/resumption,
   repeat execution, full reconciliation and recovery export verification.

The migration remains stopped at 181,588 copied records. The failed batch remains
archived; no full validation, complete idempotency result or recovery export is
claimed.
