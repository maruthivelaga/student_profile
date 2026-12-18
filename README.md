# Student Profile & Analytics Portal

Integrated student performance tracking, activity scoring, and attendance management portal

## Manual deployment
- **Branch**: `master`
- **Trigger**: manual GitHub Actions dispatch; pushing code does not deploy.
- **Deployment Runner**: Linux Self-Hosted Runner
- **Backend Service**: PM2 (`profile`)
- **Frontend Target**: `/data/projects/docker-apps/student_profile

## PostgreSQL migration

Read the [manual migration and rollback runbook](docs/postgres-migration/README.md)
and [architecture audit](docs/postgres-migration/ARCHITECTURE.md) before deployment.
Build the backend before using migration commands. PostgreSQL startup requires an
explicitly approved migration run, and application writes require a separate enablement.
The original MongoDB is never a writable fallback. Legacy native MongoDB utilities
are disabled for direct execution; do not launch legacy Docker Mongo/Atlas services
as part of this migration. All VPS operations and production cutover are manual.
