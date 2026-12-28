 Student Profile & Analytics Portal

Integrated student performance tracking, activity scoring, and attendance management portal

## Local demo

Run `npm.cmd run demo` from the repository root in PowerShell to start both portals
with isolated demo accounts and two pending proofs. See the
[localhost guide](docs/local-demo.md) for URLs, credentials and saved demo data.
Use `npm.cmd run demo:neon` to create and use a separate demo database on the Neon
development/test endpoint configured privately in `backend/.env`.

## DEO student data uploads

An administrator can provision a Data Entry Officer account from the Executive
Insights dashboard by selecting **Data Entry Officer** as the staff role. DEOs
sign in at `/deo/login`, download the workbook template, and upload the completed
Excel file from the DEO dashboard. Keep the template sheet names and headers
unchanged; its Instructions sheet documents student, attendance, and semester
marks fields. Each data sheet contains ten `EXAMPLE-001` through `EXAMPLE-010`
sample rows; replace them with actual records. Unchanged example rows are ignored.
Uploads match existing students by roll number and reject invalid
workbooks without applying their data. Student dashboards refresh academic and
attendance data automatically.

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
