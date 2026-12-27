# DoraDentalClinic
The system manages the full clinic workflow: patient records, appointment scheduling, clinical/treatment records, billing, and automated patient communication (SMS &amp; Email) for reminders, confirmations, and announcements.

## Getting started

Requires Node.js 22+.

```bash
npm install
cp .env.example .env   # then edit .env (see below)
npm start              # http://localhost:3000
```

### Configuration (`.env`)

| Variable | Purpose |
|---|---|
| `SESSION_SECRET` | Signs session cookies. At least 32 characters. **Required in production.** |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Initial admin login (password at least 8 characters). **Password required in production.** |
| `NODE_ENV` | Set to `production` when deploying. |
| `PORT` | Server port (default `3000`). |

In development, if `SESSION_SECRET` or `ADMIN_PASSWORD` is blank, the app generates
temporary values and prints the admin password in the server log on startup.

> **Note:** data is currently kept in memory (`src/store.ts`) and is lost on restart.
