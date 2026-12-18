# Two-URI server migration: configuration and tests

The current private migration section has only:

```dotenv
SERVER_MIGRATION_MONGO_URI="..."
SERVER_MIGRATION_DATABASE_URL="..."
```

Application/JWT settings remain separate and unchanged. The script derives database
identities from the explicit URI paths, chooses stable run/report locations under
the operator's home directory and uses bounded batch/pool/timeout defaults. The
single dedicated PostgreSQL login must own or be able to create/use the fresh
destination schemas. It is used for setup and copy; an extra setup URI is unnecessary.
No credentials, roles or services are automatically provisioned.

Backup, tested-restore, capacity and writer-freeze acknowledgement moved to the
explicit `--confirm-ready` command option. It is required for schema, migrate,
resume, validate and recovery export. It does not itself perform or verify those
operator actions. MongoDB must still use strictly read-only credentials. Remote
hosts, test privilege exceptions, system/maintenance databases and public PostgreSQL
listening remain rejected. APP_ALLOW_WRITES remains empty.

There is no manual database-size cap in two-URI mode. PostgreSQL size is reported;
low free space on the report/export filesystem is checked. That filesystem can
be different from the PostgreSQL data filesystem, whose capacity the operator must
verify before confirming readiness. Disk-full errors stop without destructive
cleanup. Extended existing profiles remain supported, but are not needed.

Verification: `npm.cmd test` from backend passed, including the TypeScript build:

- 67 passed, 0 failed, 1 gated remote test skipped (68 total).
- New tests cover two-input derivation, stable run IDs across credential rotation,
  changed destination identity, default direct connections/authentication database,
  verified TLS in the PostgreSQL URI and single-option confirmation parsing.
- Existing tests cover source read-only permissions, rejected remote/proxy/SRV
  connections, identity/TLS/grant checks, zero-socket blocked operations, post-commit
  checkpoint preservation, all 30 models, BSON/content hashes, expanded dates,
  interruption/resumption, duplicate rollback, recovery and version gates.
- Private `.env` inspection confirmed exactly two SERVER_* fields, no Neon/rehearsal
  keys, and APP_ALLOW_WRITES empty, without printing any values.

No VPS, Atlas, Neon or production PostgreSQL connection was opened during this
simplification. No server schema, migration, grants, backup or cutover was executed.
See SERVER_LOCAL_MIGRATION.md for the current short operator workflow.

## Localhost support

Server profiles now accept literal `localhost` for both databases. Before any
database connection, all resolver answers must be loopback addresses. MongoDB uses
a pinned lookup callback; PostgreSQL uses a verified numeric transport address
while retaining `localhost` for TLS certificate hostname verification. Remote,
mixed, empty, failed and timed-out resolution is rejected.

Verification after this change: full backend `npm.cmd test` (including build)
passed with 71 passed, 0 failed and 1 gated remote test skipped (72 total).
The server-specific suite passed all 15 tests, including four new localhost tests.
An earlier full-suite invocation had one failure; the complete rerun passed.
No VPS or production database connections were opened. The private `.env` and
application deployment configuration were not changed by this update.
