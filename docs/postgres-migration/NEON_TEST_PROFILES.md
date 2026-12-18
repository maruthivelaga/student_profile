# Private Neon rehearsal configuration

These instructions prepare an isolated **test-only** rehearsal. No Neon/Atlas connection
or migration was executed while implementing them. Do not run the remote commands below
until the next explicit approval. Keep `APP_ALLOW_WRITES` empty in every profile.
Production `.env`, VPS configuration and deployment settings remain unchanged.

## Create four separate private files

Copy these placeholder-only examples into a private directory **outside the repository**:

| Profile | Exact example | Credential and use |
| --- | --- | --- |
| setup | [setup.env.example](neon-profiles/setup.env.example) | Direct Neon owner/setup role; additive schema setup only |
| migration | [migration.env.example](neon-profiles/migration.env.example) | Direct Neon migration role plus explicit Atlas test read-only account |
| smoke | [smoke.env.example](neon-profiles/smoke.env.example) | Direct Neon SELECT-only runtime role and separate random test JWT secrets |
| recovery | [recovery.env.example](neon-profiles/recovery.env.example) | Direct Neon migration-role SELECT access to validated archive and journal |

Every example is a complete file. Replace **every** REPLACE placeholder, preserving the
empty application-write setting. URL-encode role passwords. Rotate the password previously
posted in chat; it is not stored in these examples. Obtain the direct endpoint from the
Neon Console rather than guessing a host or using a `-pooler` endpoint.

Use the same independently verified test host/database and three distinct role names
across profiles. Each file contains only its own PostgreSQL password. The migration
profile additionally contains only the Atlas test read-only account, not application
MongoDB credentials. Never populate MONGO_URI from production or reuse JWT secrets from
production. Test mode sets a disabled localhost legacy Mongo URI internally and disables
Redis, startup imports and score warmup.

Use a fresh database or empty/schema-only isolated Neon branch. Branches can inherit
data: verify its provenance in the Console. Host/database allowlisting cannot independently
prove that an operator-selected endpoint is a test branch. Schema setup rejects existing
`app`/`migration` tables, views or sequences and never clears them.

Generate one unique run ID manually (for example a UUID), then fill the same ID in all
four profiles and the smoke profile's PG_APPROVED_RUN_ID. Reuse it only for interruption,
resume and repeat execution of this rehearsal. New independent rehearsals require a new
database/branch and new run ID.

Set MIGRATION_OUTPUT_DIR to an absolute private report directory. RECOVERY_OUTPUT_DIR
must be a new absolute directory outside the repository; its parent must already exist.
On Windows, forward slashes such as `C:/PRIVATE/REPLACE_DIRECTORY` avoid quoting problems.
On Linux/macOS use mode 600 for profile files; the loader enforces this. On Windows,
restrict the directory/file ACL to your account; POSIX mode bits do not enforce Windows ACLs.

Initial test limits are three pool clients, 30-second acquisition/connection timeout,
30-second server statement timeout, 35-second client query timeout, and a five-second
advisory-heartbeat deadline. All are configurable in the examples. TCP keepalive is
enabled. A checked-out migration-lock client is not an idle pool connection.

## Role permissions to arrange manually on the isolated destination

Create or select three distinct roles yourself. A role provisioned by a management
console may inherit owner-like privileges; do not assume it is read-only. The smoke
connection checks effective table/schema/database and sequence permissions, including
inherited access, before allowing any application query.

After the setup role creates the schema, arrange the following grants **on the new test
database only**, replacing identifiers with the actual isolated test names:

```sql
GRANT CONNECT ON DATABASE REPLACE_ISOLATED_DATABASE TO REPLACE_MIGRATION_ROLE, REPLACE_RUNTIME_ROLE;
GRANT USAGE ON SCHEMA app, migration TO REPLACE_MIGRATION_ROLE, REPLACE_RUNTIME_ROLE;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA app TO REPLACE_MIGRATION_ROLE;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA migration TO REPLACE_MIGRATION_ROLE;
REVOKE INSERT, UPDATE ON app.change_journal FROM REPLACE_MIGRATION_ROLE;
REVOKE UPDATE ON migration.source_documents, migration.validation_seen,
  migration.validation_issues, migration.validation_unique_keys FROM REPLACE_MIGRATION_ROLE;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO REPLACE_RUNTIME_ROLE;
GRANT SELECT (id, status, mapping_version) ON migration.runs TO REPLACE_RUNTIME_ROLE;
```

The smoke role must not own the database, schemas or application tables; must not have
CREATE, INSERT, UPDATE, DELETE, TRUNCATE, elevated role flags or sequence USAGE/UPDATE;
and must not inherit those privileges through another role or PUBLIC. SELECT on a
sequence is harmless but not required. Do not test sequence permissions with nextval
or an application insert. The migration utility does not consume journal sequence IDs.
Do not grant the smoke role access to migration.source_documents or test-source credentials.

No script here creates users, grants privileges, changes server configuration or deploys.
The SQL above is operator preparation, not a command executed by the agent.

## Local checks allowed before connection approval

Build and test from `backend/`:

```powershell
npm.cmd test
npm.cmd run test:neon:compat
npm.cmd run test:neon:integration
```

The last command reports SKIP without the two remote-test approval flags. It does not
load a private profile or open a database socket in that case. Local regression writes
are confined to an injected PGlite engine; APP_ALLOW_WRITES remains empty.

Validate a filled private profile without connecting:

```powershell
$env:REHEARSAL_PROFILE_FILE = 'C:/PRIVATE/REPLACE_DIRECTORY/migration.env'
npm.cmd run db:neon:rehearsal -- profile-check
```

The profile loader ignores backend/.env for connection selection. It refuses inherited
application-write enablement, profile files inside the repository, mismatched target
identity, shared roles, pooled endpoints and weakened TLS options. Use a new process
when changing profiles. Never dump your process environment or private file contents.

## Remote commands: only after explicit connection approval

Do not set the following token yet. After approval, set it only in the invoking shell;
persisting approval tokens in a private profile is rejected:

```powershell
$env:REHEARSAL_CONNECT_APPROVED = 'I_APPROVE_TEST_DATABASE_CONNECTIONS'
```

Using the migration profile, first inspect and dry-run the explicitly selected Atlas
test source. These commands read only and verify the authenticated account's effective
permissions, database-wide read access and expected identity:

```powershell
npm.cmd run db:neon:rehearsal -- profile-check
npm.cmd run db:neon:rehearsal -- inspect
npm.cmd run db:neon:rehearsal -- dry-run
```

Review unsupported mappings, unique-index semantics, measured duplicate counts and
source stability. Atlas must remain unchanged; arranging a stable test snapshot/write
freeze is the operator's responsibility. TTL/special collections require explicit review.

With the setup profile in a new process, run preflight, then explicitly enabled additive
schema setup. PostgreSQL 15+, verified TLS and SCRAM-SHA-256-PLUS are checked on every
new connection before application queries or DDL:

```powershell
$env:REHEARSAL_PROFILE_FILE = 'C:/PRIVATE/REPLACE_DIRECTORY/setup.env'
npm.cmd run db:neon:rehearsal -- preflight
$env:MIGRATION_ALLOW_SCHEMA_SETUP = 'yes'
npm.cmd run db:neon:rehearsal -- schema
Remove-Item Env:MIGRATION_ALLOW_SCHEMA_SETUP
```

Use the migration profile in a new process after grants are arranged. Attest the test
source freeze and separately approve the copy:

```powershell
$env:REHEARSAL_PROFILE_FILE = 'C:/PRIVATE/REPLACE_DIRECTORY/migration.env'
$env:MIGRATION_WRITES_FROZEN = 'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED'
$env:REHEARSAL_EXECUTE_APPROVED = 'I_APPROVE_TEST_DATA_COPY'
npm.cmd run db:neon:rehearsal -- preflight
npm.cmd run db:neon:rehearsal -- execute
npm.cmd run db:neon:rehearsal -- validate
```

Interrupt only the migration client after a durable checkpoint, never a database service.
Resume with the same profile/run ID. Run execute again and validate again for idempotency.
If the session lock is lost, the runner aborts and closes only its own work sockets.
The next runner drains an earlier in-flight transaction before proceeding. A lost COMMIT
reply is reported as uncertain and is never automatically replayed; reconcile durable
checkpoints and hashes under the new lock. Invalid or populated targets are retained,
not truncated or dropped.

Recovery profile, new process, with test destination writers confirmed blocked:

```powershell
$env:REHEARSAL_PROFILE_FILE = 'C:/PRIVATE/REPLACE_DIRECTORY/recovery.env'
$env:RECOVERY_WRITES_FROZEN = 'I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED'
npm.cmd run db:neon:rehearsal -- export-recovery
```

This exports only a validated or approved run into private local files. Empty source
collections get zero-count entries and empty EJSONL files with checksums. It does not
connect to or restore MongoDB.

Smoke profile, new process, after the test run validates:

```powershell
$env:REHEARSAL_PROFILE_FILE = 'C:/PRIVATE/REPLACE_DIRECTORY/smoke.env'
$env:RUN_NEON_REMOTE_TESTS = 'yes'
npm.cmd run test:neon:integration
```

This suite uses the actual pg driver rather than injecting PGlite. It verifies TLS,
channel binding, version, read-only permissions, generated schema and indexes, sequence
permissions, fresh-client/pool reconnection, and loopback API reads/authorization. It
uses a validated test run for readiness without creating a production approval record.
It verifies that the application journal is unchanged. Side-effecting profile/scoring
reads are not used to force writes. No registration/update/delete API is exercised on
Neon. Tests never stop services, terminate server backends or reconfigure a database.

Finally remove approval/run flags from the shell. Do not publish raw API responses,
record hashes keyed by personal values, private reports or recovery files. The detailed
real-data report remains pending the separately approved rehearsal.
