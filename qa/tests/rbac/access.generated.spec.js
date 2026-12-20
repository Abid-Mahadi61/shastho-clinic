// Generated RBAC tests: one block per permission set in data/permissions.json, checked
// against every page and control in data/access-map.json.
// With the tick, the page opens and the control is shown. Without it, the control is
// hidden and opening the URL directly gives the shared Access denied page (403), or the
// redirect a Patient login always gets, and the denied attempt is audited.
import { test, expect } from "../../fixtures/index.js";
import { accessMap, expectedVisible, fillPath, permissionSets } from "../../utils/accessMap.js";
import { auditMark, expectAudit } from "../../utils/audit.js";
import { readRbacState, storagePath } from "../../utils/session.js";

const controlsByPath = Object.groupBy(accessMap.controls, (c) => c.path);

for (const set of permissionSets) {
  test.describe(`RBAC ${set.id}`, () => {
    test.use({ storageState: storagePath(set.id) });
    const own = set.scope === "OWN";

    for (const probe of accessMap.pages) {
      const allowed = expectedVisible(probe, set);

      test(`${allowed ? "opens" : "blocks"} ${probe.path}`, async ({ page }) => {
        const state = readRbacState();
        const user = state.users[set.id];
        const mark = await auditMark();
        const response = await page.goto(fillPath(probe.path, state.values));
        const shows = page.getByTestId(probe.shows);

        if (allowed) {
          expect(response.status()).toBe(200);
          await expect(shows).toBeVisible();
          if (probe.auditAllowed) {
            await expectAudit(mark, {
              user_id: user.id,
              action: probe.auditAllowed,
              patient_id: state.values.patientId,
            });
          }
          return;
        }

        await expect(shows).toHaveCount(0);
        if (probe.staffOnly && own && response.status() !== 403) {
          // A Patient login that isn't refused outright is sent to their own portal
          // (booking goes to the portal's own booking page).
          await expect(page).toHaveURL(/\/portal(\/book)?$/);
        } else if (probe.ownOnly && !own) {
          await expect(page).toHaveURL(/\/dashboard$/);
        } else {
          expect(response.status()).toBe(403);
          await expect(page.getByTestId("access-denied")).toBeVisible();
          await expectAudit(mark, { user_id: user.id, action: "access.denied", outcome: "denied" });
        }
      });
    }

    for (const [path, controls] of Object.entries(controlsByPath)) {
      const shown = controls.filter((c) => expectedVisible(c, set)).map((c) => c.testId);

      test(`controls on ${path}: shows ${shown.length ? shown.join(", ") : "none"}`, async ({ page }) => {
        const { values } = readRbacState();
        await page.goto(fillPath(path, values));
        await page.waitForLoadState("networkidle");
        for (const control of controls) {
          const locator = page.getByTestId(control.testId);
          if (shown.includes(control.testId)) {
            await expect.soft(locator.first(), `${control.testId} should be shown`).toBeVisible();
          } else {
            await expect.soft(locator, `${control.testId} should be hidden`).toHaveCount(0);
          }
        }
      });
    }
  });
}
