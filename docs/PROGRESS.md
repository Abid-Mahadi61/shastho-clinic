# Progress log

| Date       | Feature | What changed                                                                                                                                                        | Open                                   |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 2026-12-12 | P1-01   | Next.js 16 (App Router, plain JS) scaffold, ESLint with Prettier, README                                                                                            | —                                      |
| 2026-12-12 | P1-03   | Prisma 7 schema (users, permissions, departments, care teams, patients, visits, notes, labs, audit) and first migration with an append-only trigger on audit_events | —                                      |
| 2026-12-12 | P1-04   | Deterministic seed (fixed PRNG seed, ids, anchor date and bcrypt salt) with special test patients; `npm run seed:check` fingerprints each table                     | —                                      |
| 2026-12-12 | P1-05   | Email and password login with server-side sessions (hashed token, httpOnly cookie) and logout that revokes the session                                              | Lockout, idle timeout and reset are F1 |
| 2026-12-12 | P1-06   | `can()` helper with 64 unit tests, deny-by-default proxy, `requirePermission()` on every page, shared Access denied page with 403                                   | —                                      |
| 2026-12-12 | P1-02 | Dockerfile and Compose (web, Postgres 16, Mailpit, optional Ollama); the web container migrates, seeds an empty database once, then serves; `/api/health` checks the database | — |
| 2026-12-12 | P1-07 | GitHub Actions CI: lint, format check, unit tests, build and Playwright smoke on Postgres 16, plus a Compose start-up job | Blocking merges needs a branch rule on main, which GitHub only offers on public repos (or paid plans) |
| 2026-12-12 | P1-08 | render.yaml Blueprint, nightly reseed workflow and docs/DEPLOY.md | Needs Neon and Render accounts and the DEMO_DATABASE_URL secret before it can be checked |
