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

## 3. Nightly reseed

1. In GitHub, go to **Settings → Environments**, create an environment named `demo`, and add the secret
   `DEMO_DATABASE_URL` with the same Neon connection string (it can also be a repository secret).
2. The `Nightly demo reseed` workflow runs at 03:00 Dhaka time, or by hand from the Actions tab.
   It re-applies migrations and reseeds with that day as the anchor date, so visits stay current.
