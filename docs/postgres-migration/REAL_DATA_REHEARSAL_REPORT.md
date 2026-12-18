# Atlas-to-Neon test rehearsal — stopped at source permission check

Date: 2026-12-16 (Asia/Calcutta)

## Outcome

**Not migrated.** The actual Atlas test connection succeeded, but its effective
privileges failed the migration utility's strict read-only permission check:

> MongoDB migration credentials include unapproved privileges; use an existing read-only account

The connection was closed. Execution stopped before connecting to Neon. No source
records were modified, and no destination schema or records were created.

## Scope and configuration

- Operator confirmed the saved Atlas source is test-only and the Neon destination is empty.
- Private profiles were generated outside the repository from the saved test inputs.
- Expected source host, database, authentication database and username were derived
  from the operator-confirmed test URI; authenticated identity verification did not
  finish because the effective privilege check failed first.
- Standard Neon direct hostname was derived from the supplied pooled hostname by
  removing the endpoint's `-pooler` suffix. Connectivity has not been verified.
- Shared Neon owner credentials were explicitly authorized for setup, migration
  and recovery in this isolated rehearsal. An opt-in policy exception was added;
  it does not apply to smoke profiles or remove TLS, identity or write safeguards.
- APP_ALLOW_WRITES remained empty. Application/API smoke tests were excluded by request.
- Credentials, connection strings and source documents are omitted from this report.

## Checks and results

| Check | Result |
| --- | --- |
| Offline Neon compatibility tests | 22 passed, 0 failed |
| Local private profile validation | Passed |
| Atlas SRV DNS inside restricted sandbox | Timed out |
| Atlas SRV DNS with approved network access | Passed, 3 records |
| Actual Atlas connection | Succeeded |
| Effective Atlas read-only privileges | **Failed** |
| Authenticated Atlas identity and topology | Not completed |
| Neon direct connectivity, version, TLS and channel binding | Not run |
| Destination grants, emptiness and capacity verification | Not run |
| Catalog inspection and dry-run | Not run |
| Schema creation and batch copy | Not run |
| Interruption/resumption and idempotency | Not run |
| Counts, BSON preservation, hashes and relationships | Not run |
| Recovery export | Not run |
| Application/API smoke tests | Skipped by request |

## Data reconciliation

Source counts, destination counts, missing records, content mismatches, duplicates
and migration failures were **not measured**. No successful validation is claimed.
There was one blocking preflight failure; it is not a copied-record failure.

## Required resolution

The operator must supply an Atlas TEST account whose effective privileges satisfy
the existing read-only allowlist, with database-wide find, listCollections and
listIndexes permissions. A built-in read role scoped to the specific test database
is the intended starting point; effective inherited grants must also be read-only.
Replace only the private test migration source URI. Do not weaken the permission
check, reuse production credentials or modify source documents.

After resolution, rerun source preflight before any Neon setup or copying. Neon
capacity and the source write-freeze prerequisite still require verification;
neither was asserted by this attempt. No cutover or deployment occurred.
