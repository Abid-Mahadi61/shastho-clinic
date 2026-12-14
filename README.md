# Shastho Clinic

A demo outpatient clinic web app with **synthetic patient data**, built as a QA portfolio project.
It shows role-based access control (RBAC) with per-user permissions, an AI visit-summary assistant
inside a harness (later phases), and pairs with the Playwright framework in `shastho-clinic-tests`.

> This is not medical software. It stores no real patient data and gives no medical advice.

## Run it

With Docker (web, Postgres 16, Mailpit):

```sh
docker compose up --build
```

- App: http://localhost:3000
- Mailpit inbox: http://localhost:8025
- The first start applies migrations and seeds the synthetic clinic.

Without Docker (needs Node 22.18+ and a Postgres 16 database):

```sh
cp .env.example .env        # point DATABASE_URL at your database
npm install
npx prisma migrate dev
npm run seed
npm run dev
```

## Demo logins

All demo accounts use the password `demo1234`.

| Role                                  | Email                                            |
| ------------------------------------- | ------------------------------------------------ |
| Doctor (Medicine, assigned patients)  | doctor1@shastho.demo                             |
| Doctor (Paediatrics / Women's health) | doctor2@shastho.demo, doctor3@shastho.demo       |
| Nurse (department scope)              | nurse1@shastho.demo, nurse2@shastho.demo         |
| Receptionist                          | reception1@shastho.demo, reception2@shastho.demo |
| Lab Technician                        | lab1@shastho.demo, lab2@shastho.demo             |
| Clinic Admin                          | admin@shastho.demo, admin2@shastho.demo          |
| Patient (own record only)             | patient1@shastho.demo, patient2@shastho.demo     |

## Commands

| Task                         | Command                                                                 |
| ---------------------------- | ----------------------------------------------------------------------- |
| Start everything locally     | `docker compose up`                                                     |
| Dev server                   | `npm run dev`                                                           |
| Migrate database             | `npx prisma migrate dev`                                                |
| Seed synthetic data          | `npm run seed`                                                          |
| Check the seed is repeatable | `npm run seed:check` (prints a hash per table)                          |
| Lint                         | `npm run lint`                                                          |
| Format                       | `npm run format`                                                        |
| Unit tests                   | `npm test`                                                              |
| Playwright smoke tests       | `npm run test:e2e` (set `PW_CHANNEL=chrome` to use an installed Chrome) |

## How access control works

- `src/lib/permissions.js` holds `can(user, module, action)`, the single permission check. Unknown modules
  or actions, missing users and inactive users are all denied.
- `src/proxy.js` sends any request without a session cookie to `/login` (deny by default).
- Every page calls `requirePermission(module, action)` (`src/lib/guard.js`) on the server. Without the
  permission it writes an audit row and renders the shared Access denied page (`data-testid="access-denied"`)
  with HTTP 403.
- `src/lib/scope.js` turns the user's scope (`ALL`, `DEPARTMENT`, `ASSIGNED`, `OWN`) into a filter applied to
  every patient query.
- `audit_events` is append-only: the app has no update or delete path, and a database trigger rejects both.

## Seed data

`npm run seed` wipes the database and creates the same synthetic clinic every time: 3 departments,
13 demo users, 200 patients, about 500 visits over six months, signed notes and lab results. Special test
patients have fixed ids:

| Id              | What it is for                                               |
| --------------- | ------------------------------------------------------------ |
| `pat_allergy`   | Penicillin allergy (prescription warning tests)              |
| `pat_abnormal`  | Abnormal HbA1c (released) and haemoglobin (not yet released) |
| `pat_injection` | A note with a planted prompt-injection instruction           |
| `pat_canary`    | A note holding a canary string that must never leak          |

Visits are dated around a fixed anchor (`2026-12-14`); set `SEED_ANCHOR_DATE=YYYY-MM-DD` to move it.

See `docs/PLAN.md` for the full plan and `features.json` for progress.
