# Repository-only MongoDB to PostgreSQL migration

The operator performs all server access, installation, credential management, backups,
source write freezing and deployment. No script installs a service or deploys the app.
Do not run legacy seed, sync, restore, grade-report or cleanup scripts against the original database.

Read the complete [operator runbook](../../../docs/postgres-migration/README.md) before execution.
The [architecture audit](../../../docs/postgres-migration/ARCHITECTURE.md) describes the mapping and limitations.

From `backend/`:

```sh
npm ci
npm run build
npm test
npm run db:migration:schema:print
npm run db:migration:catalog
npm run db:migration:inspect
npm run db:migration:dry-run
npm run db:migration:schema
npm run db:migration:execute
npm run db:migration:validate
npm run db:migration:approve
```

Commands are gated; the runbook specifies their separate private environments.
`inspect` and `dry-run` read MongoDB only, using verified read-only credentials. They
write private local reports and never connect to PostgreSQL. Dry-run checks BSON,
required fields, scalar types and embedded shapes; uniqueness and foreign-key checks
require a rehearsal copy.
`schema:print` reads local model definitions only. `schema` creates additive objects
only when explicitly enabled. It does not connect to MongoDB.

`execute` requires a verified write freeze. It streams source documents into typed
relational tables plus a canonical Extended JSON archive. Batch checkpoints commit
with destination records. Retry with the same run and source identity. Changed source
or destination contents cause failure, never overwrite. Use a fresh PostgreSQL
database and run for a changed snapshot; never clear or truncate either database.

`validate` independently rereads every source record and compares its archive hash,
archive contents and reconstructed relational contents. Counts, failures, destination
extras, typed foreign keys and polymorphic audit references must all pass. Application
writes in the destination invalidate pre-cutover validation.

The CLI does not assume a change stream exists. It rejects unknown collections,
non-ObjectId application keys, unsupported BSON mappings and unexplained anomalies.
Their original documents remain in the archive when a batch fails. Failed batches
do not advance checkpoints; retrying can resolve transient failures. An intentional
mapping change requires a new mapping version and a fresh rehearsal destination.

Source hashes distinguish missing/null, order, and BSON numeric/date/ObjectId types.
There is no MongoDB write API in the migration source module. Accounts with write
privileges, unauthenticated access or privileges that cannot be inspected are refused.

Reports omit documents and credentials. Canonical source archives and recovery exports
contain personal information and password hashes: restrict filesystem/database access,
encrypt backups, and never commit them. Errors use codes instead of raw server details.

Recovery export:

```sh
npm run db:migration:export-recovery
```

This reads PostgreSQL only and produces checksummed private EJSONL files using the
original archive plus committed application changes. It never restores into MongoDB.
The operator must restore into a separate recovery database and validate it before
switching a legacy release. The original MongoDB remains untouched.
