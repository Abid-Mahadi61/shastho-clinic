# AGENTS.md — Shastho Clinic

Read this file first in every session. The full plan is in `docs/PLAN.md`; progress is tracked in `features.json`.

## What this is

A demo outpatient clinic web app with synthetic patient data, built as a QA portfolio project.
It shows role-based access control (RBAC) with per-user permissions, an AI visit-summary assistant
inside a harness, and a Playwright test framework (in `qa/`, its own package; see `qa/README.md`).

This is not medical software. It stores no real patient data and gives no medical advice.

## Stack (do not change without updating docs/PLAN.md)

- Next.js (App Router), plain JavaScript (no TypeScript), React pages + server actions. No separate public REST API.
- PostgreSQL 16 + Prisma. Zod for validation in every server action.
- Auth: httpOnly session cookie, bcrypt.
- AI: server module behind an LLM adapter with modes `mock` (default), `ollama`, `groq`, `gemini`.
- Local: Docker Compose (web, db, mailpit, ollama optional). Live demo: Render free web service + Neon free Postgres.
- CI: GitHub Actions.

## Hard rules

1. Synthetic data only. Never add real names, records or anything copied from an employer's product.
2. Deny by default. Every page load and every server action calls `can(user, module, action)` on the server.
   Hiding a button is never the only protection.
3. Every query on clinical data applies the user's scope (`all`, `department`, `assigned`, `own`).
4. Every read or write of clinical data writes an audit row. Audit rows are never updated or deleted.
5. Health records are never hard-deleted. "Delete" means cancel, stop or deactivate.
6. Signed notes are locked; changes are addenda. Released lab results can't be edited.
7. The AI service has no outbound tools (no web, email or HTTP). Its tools are read-only, scoped to one visit,
   and checked against the caller's permissions. Strip links and images from AI output.
8. Secrets live in environment variables and GitHub Actions secrets, never in the repo.

## Permissions model

- Modules: `users`, `patients`, `appointments`, `vitals`, `notes`, `prescriptions`, `lab_orders`, `lab_results`, `audit`.
- Actions: `read`, `create`, `edit`, `delete`. Create/edit/delete imply read.
- Special actions: `notes.sign`, `lab_results.release`, `ai.use`, `break_glass`, `audit.read`, `users.manage`.
- Permission names are strings like `patients.read`; the test repo uses the same names.
- Templates (Doctor, Nurse, Receptionist, Lab Technician, Patient, Blank) only pre-fill ticks; the stored truth is per user.
- Guard rules: an admin can't remove their own `users.manage`; at least one active admin must exist;
  a Patient login can never see another patient's data.

## Conventions

- Every interactive element and every key piece of text the tests read has a `data-testid`,
  named `module-element-purpose` (e.g. `patients-search-input`, `users-grid-notes-edit`).
- Access denied always renders the same page with `data-testid="access-denied"` and HTTP 403.
- Server actions return `{ ok: true, data }` or `{ ok: false, error: { code, message, fields } }`.
- Dates are stored in UTC and shown in Asia/Dhaka time.
- Keep functions small; one component per file.

## Workflow for coding agents (the harness)

1. Pick the first item in `features.json` with `"passes": false` whose dependencies pass. Work on one item at a time.
2. Before saying an item is done: run lint, unit tests and the relevant Playwright tests, and check the item's
   acceptance steps against the running app.
3. You may change only the `passes` field in `features.json`. Never edit or delete a test to make it pass.
4. If you edit the same file more than 5 times for one failure, stop and rethink the approach.
5. Commit after each item with a message naming the feature id.
6. Add a line to `docs/PROGRESS.md`: date, feature id, what changed, anything left open.
7. When a bug is found, add a test for it first, then fix it.

## Commands (filled in during phase 1)

| Task | Command |
| --- | --- |
| Start everything locally | `docker compose up` |
| Dev server | `npm run dev` |
| Migrate database | `npx prisma migrate dev` |
| Seed synthetic data | `npm run seed` |
| Lint | `npm run lint` |
| Unit tests | `npm test` |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
