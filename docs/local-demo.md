# Run the portals on localhost

## Neon development/test database

Store the private Neon connection URL as `DATABASE_URL` in `backend/.env` (the
existing `SERVER_MIGRATION_DATABASE_URL` key is also accepted by this launcher).
From the repository root in PowerShell:

```powershell
npm.cmd run demo:neon
```

This creates a separate database named `student_profile_demo_<random suffix>` on
the same Neon endpoint. It preserves the database named in the original URL,
including any unfinished migration. The setup archives and validates the complete
demo fixture source through the existing migration engine before using its normal
approval command. API writes are enabled only after that approval passes. Both
setup and application connections verify TLS and mandatory channel binding; the
application client checks the exact dedicated demo database and role on every
connection. The API listens only on `127.0.0.1:6002`.

The demo Admin, student and counsellor credentials below apply to this mode too.
An existing matching Vite frontend on port 5173 is reused. Neon demo records persist
remotely, while signing secrets, the chosen database identity, source fixtures and
uploaded files are kept in the ignored `backend/.neon-demo/` folder. Restart with
the same command to retain those records and files. Do not remove that folder if
you want to keep using the same demo database and uploaded proofs.

The configured Neon role must be allowed to create the dedicated database and
its schema. Neon connection credentials and database URLs are never printed by
the launcher.
The ordinary `npm start` command retains its existing connection and migration
approval requirements.

## Embedded local demo

From the repository root in PowerShell:

```powershell
npm.cmd run demo
```

This builds the backend, starts an isolated API on `127.0.0.1:6002` and starts Vite
on `localhost:5173`. It uses the embedded PostgreSQL engine already included in the
development dependencies. No PostgreSQL service, Docker, Neon URL or Redis is needed.

| Portal | URL | Login | Password |
| --- | --- | --- | --- |
| Admin | http://localhost:5173/student_profile/login | admin@demo.test | DemoAdmin123! |
| Student | http://localhost:5173/student_profile/login | demo001@gmail.com | DemoStudent123! |
| Counsellor | http://localhost:5173/student_profile/counsellor/login | DEMO01 | DemoCounsellor123! |

Use separate browser profiles or an incognito window to keep both logins open.
The demo student is assigned to the demo counsellor and starts with two sample
proofs pending. Enter marks, upload replacement photos, approve or reject them in
the counsellor portal, then reload the student profile to check its status.

Data, signing secrets and proof files persist in the ignored `backend/.local-demo/`
folder. Existing demo accounts and reviews are retained when the demo restarts.
Press Ctrl+C in the terminal to stop both processes. To run only the demo API:

```powershell
cd backend
npm.cmd run demo
```

The launcher binds its API to the loopback interface, supplies demo-only secrets,
injects its file-backed test database and disables Redis. It does not use the
database URL or migration profiles in your regular `.env`. The ordinary `npm start`
and `npm run dev` commands retain their normal database approval requirements.
This launcher is for isolated demo records; real uploaded documents and student
statuses on the deployed website are separate.
