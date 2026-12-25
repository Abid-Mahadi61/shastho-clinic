# Live demo: Render + Neon

The demo runs on a Render free web service with a Neon free Postgres database. Both are free with no card.

## 1. Neon database

1. Create a project at neon.tech (Postgres 16, a region close to Render's, e.g. Singapore).
2. Copy the **pooled** connection string. Add `?sslmode=require` if it isn't there.

## 2. Render web service

1. In Render, choose **New → Blueprint** and pick this repository. Render reads `render.yaml`.
2. When asked, paste the Neon connection string as `DATABASE_URL`.
3. The first deploy builds the Dockerfile, applies migrations and seeds the empty database
   (`scripts/start.sh`). Later deploys keep the data.
4. Open the service URL: the login page lists the demo accounts.

The free service sleeps after 15 minutes idle; the first visit after that takes about a minute.

## Environment variables

`render.yaml` sets the plain values. Render asks for the ones marked "by hand" only when the Blueprint is
first created. If one is added to `render.yaml` later, add it yourself under **Environment**.

| Variable                         | Value                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| `DATABASE_URL`                   | By hand: the Neon pooled connection string                                          |
| `APP_URL`                        | By hand: the live address, such as `https://shastho-clinic.onrender.com`            |
| `AI_MODE`                        | `mock`. Change to `groq` or `gemini` to use a real model                            |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | By hand, optional. Not needed while `AI_MODE` is `mock`                             |
| `GROQ_MODEL`, `GEMINI_MODEL`     | Optional. Set one when a provider retires the default model; no code change needed  |
| `AI_HOURLY_LIMIT`                | `10` AI runs per user and feature per hour                                          |
| `SEED_IF_EMPTY`                  | `1` seeds an empty database at the first start. It never touches one that has users |

Render has no mail server, so "Forgot password" can't send its email on the live demo. That is expected.

## Updating the live demo

1. Merge to `main`. Render builds the latest commit by itself; follow it under **Events**. If nothing starts,
   use **Manual Deploy → Deploy latest commit**.
2. Database migrations run by themselves when the container starts (`scripts/start.sh`).
3. Check whether the release added an environment variable (table above).
4. Reseed only if the release added permissions, catalogue entries or demo data. Permissions are stored per
   user, so existing users don't get new ones until a reseed. `docs/PROGRESS.md` says when one is needed.

## Reseeding the live database

**This wipes everything visitors typed**, the audit log and the AI traces, and puts the demo data back. There is
no automatic reset. From your computer, in a clone of this repository:

```bash
git checkout main
git pull
npm ci
npx prisma generate
```

Then, on Windows (PowerShell), in **one window**, because `$env:` lasts only as long as the window:

```powershell
$env:DATABASE_URL="<Neon pooled connection string>"
$env:SEED_ANCHOR_DATE=(Get-Date -Format "yyyy-MM-dd")
npm run seed
```

On macOS or Linux:

```bash
DATABASE_URL="<Neon pooled connection string>" SEED_ANCHOR_DATE=$(date +%F) npm run seed
```

`SEED_ANCHOR_DATE` moves the demo visits around today. Without it they stay around 14 December 2026.

It worked if the last line counts departments, users, patients, visits, notes, lab results, **vitals** and
**prescriptions**. If something is off:

| What you see                                    | Cause                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| An import error that mentions `@prisma/client`  | The client was not built. Run `npx prisma generate`; stop `npm run dev` first            |
| It says "Seeded", but the live site is the same | `DATABASE_URL` was not set in that window, so your local database from `.env` was seeded |
| No vitals or prescriptions in the last line     | Your clone is behind. Run `git pull` and check `git log -1`                              |
