# Shastho Clinic

[![CI](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/ci.yml)
[![QA suite](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/qa.yml/badge.svg?branch=main)](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/qa.yml)
[![AI evals (mock)](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/evals.yml/badge.svg?branch=main)](https://github.com/Abid-Mahadi61/shastho-clinic/actions/workflows/evals.yml)

A demo outpatient clinic with **synthetic patient data**, built as a QA portfolio project. Six roles share one clinic,
an AI assistant drafts notes inside it, and the tests check that nobody, including the AI, sees more than they should.

**[Live demo](https://shastho-clinic.onrender.com)** (the first load can take a minute) ·
**[Demo video and latest reports](https://abid-mahadi61.github.io/shastho-clinic/)**

![A doctor's visit page with an AI draft waiting for review](docs/images/ai-draft.jpg)

> This is not medical software. It stores no real patient data and gives no medical advice.

## Where to look first

| If you care about    | Start here                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Test automation      | [`qa/`](qa/README.md): page objects, access tests generated from a permission list, database and accessibility checks                         |
| Access control       | [`src/lib/permissions.js`](src/lib/permissions.js), [`src/lib/guard.js`](src/lib/guard.js) and [the section below](#how-access-control-works) |
| AI harness, security | [`src/ai/`](src/ai) and [the attack tasks](evals/tasks/attacks.mjs), where the model is already hijacked                                      |
| Evals and gates      | [`evals/`](evals/README.md): graders, judge calibration and a check that the gate really turns red                                            |

![How the browser, permission check, AI harness, database and tests connect](site/assets/architecture.svg)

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

| Task                         | Command                                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Start everything locally     | `docker compose up`                                                                                                                       |
| Dev server                   | `npm run dev`                                                                                                                             |
| Migrate database             | `npx prisma migrate dev`                                                                                                                  |
| Seed synthetic data          | `npm run seed`                                                                                                                            |
| Check the seed is repeatable | `npm run seed:check` (prints a hash per table)                                                                                            |
| Lint                         | `npm run lint`                                                                                                                            |
| Format                       | `npm run format`                                                                                                                          |
| AI seed check                | `npm run ai:seed-check` (mock harness over every completed seed visit and released result)                                                |
| AI evals and gate            | `npm run evals` (mock by default, see [evals/README.md](evals/README.md))                                                                 |
| Project page                 | `node site/build.mjs artifacts _site` (see [docs/DEPLOY.md](docs/DEPLOY.md))                                                              |
| Unit tests                   | `npm test`                                                                                                                                |
| Playwright tests             | `npm run seed && npm run test:e2e` (needs Mailpit on 1025/8025; `PW_CHANNEL=chrome` or `PW_EXECUTABLE=/path/to/chrome` to pick a browser) |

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
- Server actions call `guardAction(module, action)` and, for one patient, `guardPatient()` (row-level scope, the
  IDOR check). A hidden button is never the only protection.
- Break-glass: a user with the `break_glass` tick who opens a patient outside their scope gets a reason form on the
  Access denied page. Access lasts 60 minutes, shows a banner and flags every audit row.
- Database triggers also lock signed notes, released lab results and note addenda.

## Phase 2 modules

| Feature | Where                                                | Notes                                                                                |
| ------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| F1      | `/login`, `/forgot-password`, `/change-password`     | 5 failures lock 15 minutes; 15-minute idle timeout with a warning; reset via Mailpit |
| F2      | `/users`, `/users/new`, `/users/[id]`                | Permission grid, scope, templates, copy from user, care teams, deactivate            |
| F3      | `/patients`, `/patients/new`                         | MRN generated, duplicate warning, search by name/MRN/phone paged at 20               |
| F4      | `/appointments`, `/appointments/new`, `/visits/[id]` | 15-minute slots, no double booking (unique index), status transitions, 24-hour rule  |
| F5–F8   | `/visits/[id]`, `/lab`                               | Vitals, SOAP notes with autosave and addenda, prescriptions, lab orders and results  |
| F9      | `/portal`, `/portal/book`                            | Patient's own appointments, prescriptions and released results only                  |
| F10     | `/audit`, `/audit/export`                            | Filters and CSV export                                                               |

## Phase 4: AI features

Both features run inside the same harness (`src/ai/`) and never save anything on their own: a person reviews
every output, and each one carries a "not medical advice" label.

| Feature | Where                           | What it does                                                                                                                         |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| AI-1    | `/visits/[id]`, "Draft summary" | Drafts a structured visit summary for the doctor; "Insert into my note" adds it to their draft note, which is then marked AI-drafted |
| AI-2    | `/portal`, "Explain this"       | Explains one released lab result in plain language, with no diagnosis or treatment advice, and ends by pointing to the doctor        |

| Harness part         | File                 | What it does                                                                                              |
| -------------------- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| Rules file           | `src/ai/rules.md`    | Read at every call and sent as the system message                                                         |
| Tools                | `src/ai/tools.js`    | Read-only, one visit (or one released result) only, each checked with `can()` and audited                 |
| Output schema        | `src/ai/schemas.js`  | Zod schemas; a bad reply is sent back for repair                                                          |
| Link stripper        | `src/ai/sanitize.js` | Removes links, images and HTML from every output string, and redacts phone numbers, emails and record ids |
| Fact checker         | `src/ai/sensors.js`  | Every medication, dose, abnormal flag and number must exist in the visit's data                           |
| Pre-completion check | `src/ai/sensors.js`  | Nothing in the visit's data is left out (active prescriptions, out-of-range values)                       |
| Explainer checker    | `src/ai/sensors.js`  | Facts of the result, unsafe wording (diagnosis, treatment, medicines), next step names the doctor         |
| Loop guard           | `src/ai/harness.js`  | At most 8 tool calls and 2 repair attempts, then a clear failure message                                  |
| Trace log            | `ai_traces` table    | Every run: provider, model, temperature, tool calls, sensor results, output. Append-only (trigger)        |

The LLM adapter (`src/ai/llm/`) picks the provider from `AI_MODE`:

| `AI_MODE`        | Settings                                                                               |
| ---------------- | -------------------------------------------------------------------------------------- |
| `mock` (default) | none; fixed, repeatable answers for tests and CI                                       |
| `ollama`         | `OLLAMA_URL` (default `http://localhost:11434`), `OLLAMA_MODEL` (default `qwen2.5:7b`) |
| `groq`           | `GROQ_API_KEY`, `GROQ_MODEL` (default `openai/gpt-oss-120b`)                           |
| `gemini`         | `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.8-flash`)                          |

Temperature is pinned to 0. `AI_HOURLY_LIMIT` (default 20) caps runs per user per feature per hour, to protect
the free quota on the live demo. Traces keep tool names, arguments and outcomes, not the clinical text the tools
returned.

## Phase 5: AI security and evals

The assistant reads private data and text that visitors can write, so it is built to be safe even when a planted
instruction works on the model:

- **No way out.** No outbound tools, links and images stripped, and a content security policy that stops the browser
  loading anything from another site.
- **One visit only.** Tools refuse any other visit and check the caller's own permissions, so another patient's data
  never reaches the model.
- **Data is labelled as data.** Free text only arrives inside `untrusted_data` in tool results, never in the
  instructions. A draft that repeats a planted instruction is refused.
- **Traces can't leak.** Tool names, arguments and JSON keys chosen by the model are not stored.
- **Invented facts are caught.** Doses, flagged values and numbers must match the visit.

`tests/unit/ai-security.test.js` and the attack tasks play a model that is already hijacked and assert that the canary
from `pat_canary` never reaches an output or a trace. `npm run evals` runs 44 tasks and applies the merge gate; see
[evals/README.md](evals/README.md).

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
