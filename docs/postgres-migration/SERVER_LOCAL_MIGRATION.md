# Server migration with two URI fields

For the audited counsellor AND profile orphan references, use the
[current v4 procedure](LEGACY_PROFILE_REFERENCES.md). It supersedes the earlier
counsellor-only mapping for this dataset and requires a fresh destination.

If a counsellor batch fails because assigned students were already absent from
MongoDB, follow [the legacy-reference procedure](LEGACY_COUNSELLOR_REFERENCES.md).
It requires a fresh v3 destination and explicit preservation; never resume an old
mapping or disable its foreign keys.

Before changing mappings for any additional failed FK batch, run the
[complete read-only source relationship audit](SOURCE_RELATIONSHIP_AUDIT.md).

Fill only these migration inputs in `backend/.env` (or copy
`backend/.env.server-migration.example` to a private file):

```dotenv
SERVER_MIGRATION_MONGO_URI="mongodb://READONLY_USER:URL_ENCODED_PASSWORD@localhost:27017/YOUR_MONGO_DB?authSource=admin"
SERVER_MIGRATION_DATABASE_URL="postgresql://DEDICATED_DB_OWNER:URL_ENCODED_PASSWORD@localhost:5432/YOUR_FRESH_POSTGRES_DB"
```

Use your real database names and URL-encoded passwords, filled privately. The MongoDB
account must already have strictly read-only permissions. `authSource` must match
where that account exists; if omitted, the normal MongoDB URI database default is
used. Direct local MongoDB connections are enforced automatically. `localhost`,
`127.0.0.1` and `[::1]` are accepted; remote, SRV and proxy connections are rejected.
Before opening database connections, the utility verifies that every resolved
`localhost` address is `127.0.0.1` or `::1` and pins those addresses for connections
(IPv4 preferred). Invalid, mixed or failed resolution stops the command. PostgreSQL
TLS certificate verification retains the `localhost` hostname when enabled.

One PostgreSQL credential is now used for schema setup, copy, validation and recovery.
It must be a dedicated account that owns the fresh destination database or can create
and use its schemas. It does not need cluster superuser/role-management privileges.
Do not point it at an existing live application database or reuse it as the app's
runtime credential. Existing application/JWT settings remain separate and unchanged.
APP_ALLOW_WRITES must remain empty; the utility also forces it empty in its process.

## Prepare the server yourself

Keep MongoDB running, with its configuration and storage unchanged. Install PostgreSQL
15+ alongside it with a separate persistent data directory and loopback-only listening.
Never expose port 5432 publicly. Verify resource consumption, free disk/inodes, and
space for both databases, WAL, indexes, the BSON archive, backups and recovery export.
Use the [full VPS runbook](README.md) for the installation/resource audit and backup
procedures. No services, users, backups or deployment are managed by this script.

Use a separate release/checkout, not the directory of the running app:

```sh
cd /path/to/migration-release/backend
npm ci
npm run build
chmod 600 .env
```

For a separate private environment file, append `--env-file /absolute/private.env`
to the commands below and protect that file with permissions 0600.

## Check before writing

```sh
node scripts/migration/server.js config-check
node scripts/migration/server.js preflight
node scripts/migration/server.js dry-run
```

The config check opens no sockets and prints the automatically chosen run ID/report
location. Preflight verifies the source identity and effective read-only privileges,
collection/index support, destination identity, PostgreSQL version and loopback-only
listening. The dry-run checks all source documents without database writes.
Stop on errors. Do not bypass the source permission gate or alter source records.

## Create schema, copy and validate

First verify an independent backup and a successful isolated restore test, enough
space on the actual PostgreSQL and backup/export filesystems, and that all application,
cron/import/deployment writers to both databases are blocked. Keep MongoDB running.

`--confirm-ready` is your explicit confirmation of those conditions. It replaces the
old backup/capacity/freeze environment fields; it does not itself stop any other
process, make a backup or verify a restore. The flag is required for write/export
commands. The utility's write gate does not freeze other applications.

```sh
node scripts/migration/server.js schema --confirm-ready
node scripts/migration/server.js migrate --confirm-ready
```

The schema command refuses a nonempty destination; nothing is dropped or cleared.
The same dedicated PostgreSQL schema-owning login can run both commands, so a second
setup URI and extra migration grants are unnecessary in two-URI mode.

`migrate` repeats the dry-run, copies bounded batches, and runs full validation.
Only `MIGRATION_VALIDATED` with exit status 0 is a completed validated migration.
Review all private collection counts, hashes, BSON, missing/extra/duplicate/failure
and relationship results. An error stops the process with existing checkpoints intact.
It never enables application writes or switches the running application.

## Resume or repeat

Keep the same source, destination and mapping code:

```sh
node scripts/migration/server.js resume --confirm-ready
node scripts/migration/server.js validate --confirm-ready
```

The run ID is derived automatically from database endpoints and names; password
rotation does not change it. Reports/checkpoints are not reset. A mapping-version or
source change is still rejected and requires a fresh destination/run. Never rerun
schema setup as recovery, edit fingerprints, or delete existing tables/checkpoints.

## Recovery export

After validation, with PostgreSQL writers still blocked:

```sh
node scripts/migration/server.js export-recovery --confirm-ready
```

This connects only to PostgreSQL and creates a new private Extended JSON export with
counts/checksums and a complete manifest. It never restores into MongoDB. Test any
restore in a separate isolated database and keep an independent encrypted copy.

## Automatic defaults and limits

### Explicit acceptance of a broader-privileged MongoDB account

Read-only source credentials remain the default requirement. If you explicitly
accept using your existing broader-privileged account, add
`--allow-privileged-source` to each server command that reads MongoDB. No extra
environment fields are needed. This option works only in the validated server-local
profile, including local production sources. It is separate from the Atlas/Neon
test-only exception, whose production rejection remains enforced.

```bash
node scripts/migration/server.js preflight --allow-privileged-source
node scripts/migration/server.js dry-run --allow-privileged-source
# Only after backup/restore, capacity and writer-freeze checks, with a fresh target:
node scripts/migration/server.js schema --confirm-ready --allow-privileged-source
node scripts/migration/server.js migrate --confirm-ready --allow-privileged-source
# If interrupted, retain the same URIs/checkpoints and use resume instead:
node scripts/migration/server.js resume --confirm-ready --allow-privileged-source
```

This accepts account privileges only. MongoDB operations still use the read-only
interface and reject inserts, updates, deletes, arbitrary commands and write
aggregation stages. The credential itself can write if used outside that interface,
so a dedicated read-only credential remains safer. Authentication, inspectable
privileges, required database-wide reads and exact configured user/database identity
are still checked. Reports mark broader privileges as
`APPROVED_SERVER_PRIVILEGE_EXCEPTION` with `readOnlyPrivilegesVerified: false`.
Backups alone do not ensure consistency: pause all application and scheduled-job
writers before schema/copy/validation, leaving MongoDB running. Never rerun schema
against a partially migrated destination. The existing automatic CI/Docker checks
do not opt into this exception and still require read-only credentials.

### CI/CD and Docker checks

If PostgreSQL itself runs in Docker, set the destination URI to its loopback host
port, for example `localhost:4829`, and a fresh dedicated migration database.
Add `--postgres-container attend-postgres` to each operation, alongside other
required flags. This explicitly checks the local Docker socket for a running
container, loopback-only port publications matching the configured endpoint, and
container network addresses matching PostgreSQL's live `inet_server_addr()` and
internal port. Its internal `listen_addresses='*'` is then allowed.
Preflight uses PostgreSQL `host(inet_server_addr())` to remove inet host masks
(`/32` for IPv4, `/128` for IPv6) before matching addresses. Public/wildcard
host publications, wrong ports, mismatched servers and failed inspection stop the
operation. Normal host PostgreSQL retains the strict internal loopback check.
No container or service configuration is changed. The CLI must already have access
to the local Docker socket; it never attempts sudo or requests new permissions.

```bash
node scripts/migration/server.js preflight --allow-privileged-source --postgres-container attend-postgres
node scripts/migration/server.js dry-run --allow-privileged-source --postgres-container attend-postgres
```

Do not use an existing attendance application's database as the destination. A
separate fresh database can share the same PostgreSQL instance. Docker publishing
verification does not audit firewall rules, direct container routing or other
services; the operator still controls server networking. Do not mount the Docker
socket into an application container just to run these checks; use the host CLI.

The existing manually triggered deployment workflow uses Node.js and PM2 directly.
It now runs `config-check`, `preflight` and `dry-run` after building the backend and
before publishing frontend files or restarting PM2. Any failed check stops deployment.
The restored `backend/.env` must contain the two migration URIs and have mode 0600;
the workflow does not change its permissions or print its contents. These checks
read the databases and create private reports; they do not create schemas or copy
records. They run on every invocation of that workflow, including later deployments.

For Docker on the Linux VPS, the optional `migration-checks` image target runs the
same three commands sequentially. Run it separately before deploying the normal image:

```bash
docker build --target migration-checks -t student-profile-migration-checks backend
mkdir -p /root/.local/state/student-profile-migration
chmod 700 /root/.local/state/student-profile-migration
docker run --rm --network host \
  -e APP_ALLOW_WRITES= \
  --mount type=bind,src=/root/student_profile_server.env,dst=/app/.env,readonly \
  --mount type=bind,src=/root/.local/state/student-profile-migration,dst=/root/.local/state/student-profile-migration \
  student-profile-migration-checks
```

Use your actual private profile path (mode 0600). Host networking is required for
`localhost` to reach databases installed on the Linux VPS; ordinary bridge
containers have their own localhost. The state mount retains reports between runs.
Private environment files are excluded from Docker build context; supply normal
application runtime settings separately when deploying the default image.
Image builds never open database connections. The default Docker target starts
the application as before. Schema creation, migration and cutover remain manual;
the workflow never supplies `--confirm-ready` or stops application writers.

### Resource defaults

- 100-record copy batches, additionally capped at 4 MiB canonical data per batch.
- MongoDB pool 2 and PostgreSQL pool 3; bounded connection/query timeouts.
- Stable run ID from endpoint/database identity; current mapping-version protection.
- Private reports under `~/.local/state/student-profile-migration/RUN_ID/reports`.
- Each recovery export gets a new sibling directory with a timestamp/random suffix.
- PostgreSQL TLS disabled only on loopback by default. For a TLS-requiring cluster,
  use `?sslmode=verify-full&sslrootcert=URL_ENCODED_CA_PATH` in its URI. Unsafe SSL
  overrides remain rejected; MongoDB's existing TLS settings can be in its URI.
- No manually configured database-size cap in two-URI mode. Database size is reported;
  a low-space report/export filesystem is rejected. This cannot prove free capacity
  on a different PostgreSQL data filesystem, so check that capacity before confirming.
  Database-full errors stop safely; space is not automatically reserved or added.

No installation, server connection or migration was performed by the coding agent
while simplifying this configuration. The old partial Neon rehearsal is separate
and unchanged. Deployment, runtime credentials and production cutover remain your
manual steps in the full runbook.
