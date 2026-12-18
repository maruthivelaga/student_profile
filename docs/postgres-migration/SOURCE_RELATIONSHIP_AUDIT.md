# Read-only source relationship audit

Run this before making more schema changes for failed foreign-key batches. It
scans every mapped source collection and checks scalar schema references, company
applicant student references, counsellor student assignments and polymorphic audit
achievement references against MongoDB itself. It does not infer source orphans
from a partial PostgreSQL copy.

```bash
node scripts/migration/server.js relationships --allow-privileged-source --postgres-container attend-postgres
```

Use the existing private source/destination profile. No new database, schema,
mapping upgrade or preservation flag is needed. Existing identity, authentication,
Docker mapping and connection checks run first. Only read operations are used on
MongoDB. PostgreSQL preflight reads metadata; there is no schema/copy/validation
update. The command writes an independent private JSON report outside app data.

The last JSON line contains `documentsScanned`, `relationships` grouped by source
collection/field/target, and missing/invalid reference counts. It contains no IDs,
names, passwords or source documents. Counts represent occurrences, not distinct
IDs or affected documents. Lookup IDs are bounded in batches of 100, projections
request only parent `_id`, and cursor batches are bounded. Repeated references are
counted each time and no unbounded reference cache is kept.

`SOURCE_RELATIONSHIPS_HAVE_ISSUES` and exit code 1 mean the diagnostic completed
and found issues. This is not permission to copy or approve those issues. A failed
lookup aborts without saving a complete audit; raw database errors remain hidden.
The report is a scan, not an atomic snapshot: source writers must be paused for
definitive counts. The utility does not pause writers or manage services.

Keep the current partial target and MongoDB untouched. Review the complete report
before choosing a lossless mapping for additional legacy orphan types. The existing
counsellor preservation flag does not apply to profiles or any other scalar FK.
Do not create fake parents, remove source records, weaken all FKs or rerun schema.

Offline verification: backend `npm.cmd test`, including its TypeScript build,
passed with 82 passed, 0 failed and 1 remote test skipped (83 total). Audit tests
use both the real model catalog and synthetic read-only sources, check bounded
lookups, count repeated references correctly, exclude IDs/documents from output,
and abort cleanly on lookup failure. No production connection or migration was
performed. This read-only diagnostic does not change the mapping fingerprint.
