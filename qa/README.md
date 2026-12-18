# Shastho Clinic QA framework

Playwright (JavaScript) tests for the Shastho Clinic demo app: page objects, per-user sign-in
fixtures, data-driven RBAC tests generated from a permission list, database checks and
accessibility. It lives in its own folder with its own `package.json`, so it can move to a
separate repository later without changes.

All data is synthetic. Tests create their own patients, visits and users with random ids,
so they can run again without a reseed.

## Run it

Start the app first (from the repo root): `docker compose up`, or `npm run start` against a
seeded local database. Then:

```bash
cd qa
cp .env.example .env      # BASE_URL and DATABASE_URL of the running app
npm ci
npx playwright install chromium
npm run test:pr           # what pull requests run
npm run test:nightly      # everything, accessibility included
npm run test:rbac         # just the access-control suites
npm run report            # open the last HTML report
```

`PW_EXECUTABLE` points Playwright at a preinstalled Chromium, and `PW_VIDEO=off` turns off
failure videos where ffmpeg isn't installed.

## Layout

```
config/            environment (env.js) and the seeded demo users (users.js)
data/
  permissions.json   permission sets to test: each template plus edge cases
  access-map.json    where each permission shows: pages, buttons and forms
fixtures/          po (page objects), signIn(email), asUser(email) for a second browser
pages/             LoginPage, UsersPage, PermissionGrid, PatientsPage, PatientPage, VisitPage ...
utils/             factory.js (createUserWithPermissions, makePatient, makeClinicalScene ...),
                   db.js, audit.js, permissions.js (implied-read rules), accessMap.js
tests/
  setup/           creates one user per permission set and saves its signed-in session
  rbac/            generated access tests, scope and URL tampering, break-glass,
                   forged submissions, live permission change
  admin/           user creation through the grid, templates, copy, guard rules, deactivation
  validation/      required fields, ranges, double booking, 24-hour rule, reasons
  db/              audit rows, signed notes and released results can't change
  ui/              a full clinic day across every role (@smoke)
  a11y/            axe-core WCAG 2.1 AA checks on key pages (@nightly)
```

## How the RBAC suite works

1. `data/permissions.json` lists the permission sets: every role template, plus edge cases
   such as Read only, Create without Delete, and Lab results Read without Release.
2. The `setup` project creates a user for each set directly in the database, puts them on the
   care team of one shared clinical scene, signs each in once and saves the session.
3. `tests/rbac/access.generated.spec.js` builds one test per set and page, and one per set and
   screen of controls, from `data/access-map.json`. A probe is expected to show exactly when
   the set holds every permission in its `requires` list (create, edit and delete imply read).
   Without the tick, the control is hidden, and opening the URL directly gives the shared
   Access denied page with HTTP 403 (or the portal redirect a Patient login always gets), and
   the denied attempt is checked in the audit table.
4. `forged-submission.spec.js` opens a form while the user has the tick, removes the tick in
   the database, then submits: the server must refuse, save nothing and audit the denial.
5. `live-change.spec.js`: the admin unticks Edit, and the user's next page load hides the button.
6. `scope.spec.js`: two doctors, each with one patient, try each other's patient by URL;
   department scope for nurses; a Patient login tries other patients' ids.

To cover a new screen, add its pages and controls to `access-map.json`; to cover a new role or
edge case, add a set to `permissions.json`. No test code changes.

## CI

- `.github/workflows/qa.yml` (every pull request and push to main): starts the app with Docker
  Compose, lints this folder and runs `npm run test:pr`. The HTML report is uploaded as an artifact.
- `.github/workflows/qa-nightly.yml` (03:00 Dhaka, or by hand): runs every suite, accessibility included.
