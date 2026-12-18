# Explicit Atlas test source privilege exception

The default migration source privilege gate remains unchanged: credentials with
actions outside the read-only allowlist are rejected. The exception is disabled
unless the private migration profile contains the exact flag below.

```dotenv
# Migration profile ONLY. Leave empty unless explicitly approved for this rehearsal.
NEON_TEST_ALLOW_NON_READONLY_SOURCE=
NEON_TEST_PINNED_TARGETS_ONLY=

# Comma-separated known production identities, supplied by the operator.
# Do not put passwords, usernames or connection strings here.
NEON_TEST_PRODUCTION_ATLAS_HOSTS=REPLACE_KNOWN_PRODUCTION_ATLAS_HOSTS
NEON_TEST_PRODUCTION_ATLAS_DATABASES=REPLACE_KNOWN_PRODUCTION_ATLAS_DATABASE_NAMES
NEON_TEST_PRODUCTION_NEON_HOSTS=REPLACE_KNOWN_PRODUCTION_NEON_HOSTS
NEON_TEST_PRODUCTION_NEON_DATABASES=REPLACE_KNOWN_PRODUCTION_NEON_DATABASE_NAMES
```

After explicit approval, set `NEON_TEST_ALLOW_NON_READONLY_SOURCE=yes` in the private
**migration** profile only. Do not add it to setup, recovery or smoke profiles.
This flag is not automatically enabled by the implementation. The input worksheet
in `backend/.env` is not an executable private profile; its values must be transferred
explicitly when preparing the migration profile. Runtime behavior is unchanged.

## Conditions enforced

- `REHEARSAL_MODE=neon-test`, purpose `migration`, isolated test attestation `yes`.
- NODE_ENV must not be production.
- APP_ALLOW_WRITES empty; all existing Neon profile checks remain mandatory.
- Explicit Atlas SRV host, database, user and authentication database match the
  saved private test allowlist; verified TLS is required.
- In the default exception configuration, all four production deny lists are
  nonempty and contain no template placeholders. The optional pinned mode below
  permits empty lists, but never ignores populated lists.
  A host or database on any corresponding deny list is rejected even if it also
  appears on the test allowlist. Production/prod tokens in endpoint or database
  names are also rejected. Comparisons to deny lists ignore case.
- Before the Atlas connection, the actual Neon connection must verify the expected
  destination database/user, PostgreSQL 15+, certificate validation, TLS1.2+ and
  SCRAM-SHA-256-PLUS over a direct endpoint.
- Atlas connectionStatus must still provide inspectable effective privileges,
  exactly one matching authenticated user and database-wide find, listCollections
  and listIndexes grants. The exception only permits extra actions.
- The source facade exposes only the read APIs used by migration; write methods,
  arbitrary commands and aggregation `$out`/`$merge` stages are refused. The source
  client exposed to callers has only close(), with no database accessor.

## Reporting and risk

When broader privileges are accepted, source permission reports contain:

```json
{"status":"APPROVED_TEST_ONLY_EXCEPTION","readOnlyPrivilegesVerified":false,"exceptionEnabled":true}
```

Inspection, dry-run and validation reports include this evidence. Execute also
writes a separate source-permission report before copying. An exception is never
reported as a passed read-only privilege check.

The account still has its original server-side write privileges. This is an
application-level restriction, not a server-enforced read-only credential or a
sandbox against malicious code. Other clients using the account can still write.
The operator must keep the test source frozen during copy and reconciliation.

Software cannot discover an undisclosed production database or prove that an
operator-labelled database is a test database. Test identity verification relies
on the operator's accurate attestation, the fixed approved targets in pinned mode,
or complete production deny lists in the default exception configuration. Tests
prove rejection of declared production identities and production-labelled names;
they do not establish provenance of arbitrary unknown credentials. Do not invent
deny-list values to satisfy validation. If production identities cannot be supplied
accurately, use the explicit pinned mode for the approved test pair, or a server-side
read-only account with the default gate instead.

## Explicit pinned test-target mode

This separate mode is disabled by default. Set `NEON_TEST_PINNED_TARGETS_ONLY=yes`
in each private profile used for this rehearsal to enable it. It permits empty
production deny lists only for the operator-confirmed pair below, fixed in
`backend/database/pinned-test-targets.js`:

| Target | Exact hostname | Exact database |
| --- | --- | --- |
| Atlas mock/test source | `cluster0.wvckyjh.mongodb.net` | `edupulse` |
| Neon test destination, direct endpoint | `ep-empty-glitter-behxvkq7.c-9.us-east-2.aws.neon.tech` | `neondb` |

These identifiers were explicitly confirmed as test targets by the operator; they
are not production deny-list entries. They contain no passwords or user names.
The direct Neon endpoint is the approved endpoint with its `-pooler` suffix removed;
its connectivity remains unverified until the next approved live preflight.

Both the URLs and test allowlists must match these fixed pins. Changing a URL and
its environment allowlist together still fails. The pinned source URI, database,
expected Atlas host/database and expected user must be provided in every enabled
profile, including setup/recovery, so both identities can be checked before the
first connection. This local check does not connect to Atlas during setup/recovery.
Neon role/password and authenticated Atlas user remain separately validated.

Existing nonempty production deny lists retain precedence in pinned mode, for
setup, migration and recovery alike. A deny-listed Neon pooled hostname also
denies the corresponding direct endpoint. Placeholder deny lists are rejected;
leave genuinely unspecified lists empty instead. Production NODE_ENV and modes,
pooled destinations, weak TLS, missing attestation and enabled application writes
remain rejected. The flag cannot enable source writes or bypass live identity,
authentication, TLS or PostgreSQL version checks.

For the broader-privilege source, the migration profile additionally requires
`NEON_TEST_ALLOW_NON_READONLY_SOURCE=yes`. Pinned mode alone does not override the
default read-only source privilege gate. The permission report still records
`APPROVED_TEST_ONLY_EXCEPTION` if extra privileges are accepted.

This change adds no production credentials or network access. If these test targets
are later repurposed for production, disable the mode and update the deny lists;
the code cannot independently detect such repurposing.

## Current status

Implementation and verification are offline only. No connections or migration
were performed while adding this exception. The earlier blocked real-data report
remains the record of that attempt. A new approval is required before connecting
to either database for another rehearsal.

Offline verification after adding pinned mode: backend `npm test` (including
TypeScript build) passed with 47 tests passed, 0 failed and 1 gated remote test
skipped. The exception and pinned-mode tests
cover default rejection, exact opt-in, rejected production identities and modes,
missing/mismatched identities, TLS/pooling rejection, mandatory read privileges,
honest exception reporting and blocked source write operations. Pinned-mode tests
also verify that changing URLs and allowlists together cannot redirect connections,
and source mismatches are refused before either database driver can connect.
