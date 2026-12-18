// Accessibility: axe-core WCAG 2.1 A and AA checks on the key pages for each role.
// Runs nightly. Serious and critical issues fail the test; the rest are attached to the report.
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { makeClinicalScene } from "../../utils/factory.js";

async function audit(page, testInfo, name) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  await testInfo.attach(`axe-${name}.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
  const blocking = results.violations.filter((v) => ["serious", "critical"].includes(v.impact));
  expect(
    blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`),
    `${name} has serious accessibility issues`,
  ).toEqual([]);
}

test.describe("Accessibility @nightly", () => {
  test("login page", async ({ page, po }, testInfo) => {
    await po.login.goto();
    await audit(page, testInfo, "login");
  });

  test("Access denied page", async ({ page, signIn }, testInfo) => {
    await signIn(demoUsers.lab1.email);
    await page.goto("/users");
    await expect(page.getByTestId("access-denied")).toBeVisible();
    await audit(page, testInfo, "access-denied");
  });

  test("admin: users list and permission grid", async ({ page, signIn, po }, testInfo) => {
    await signIn(demoUsers.admin.email);
    await po.users.gotoList();
    await audit(page, testInfo, "users-list");
    await po.users.gotoNew();
    await audit(page, testInfo, "users-new");
  });

  test("receptionist: patient list and registration", async ({ page, signIn, po }, testInfo) => {
    await signIn(demoUsers.reception1.email);
    await po.patients.goto();
    await audit(page, testInfo, "patients-list");
    await po.patients.open("/patients/new");
    await audit(page, testInfo, "patients-new");
  });

  test("doctor: patient record and visit", async ({ page, signIn, po }, testInfo) => {
    const scene = await makeClinicalScene();
    await signIn(demoUsers.doctor1.email);
    await po.patient.goto(scene.patient.id);
    await audit(page, testInfo, "patient-record");
    await po.visit.goto(scene.visit.id);
    await audit(page, testInfo, "visit");
  });

  test("lab technician: lab queue", async ({ page, signIn, po }, testInfo) => {
    await signIn(demoUsers.lab1.email);
    await po.lab.goto();
    await audit(page, testInfo, "lab-queue");
  });

  test("patient: portal", async ({ page, signIn, po }, testInfo) => {
    await signIn(demoUsers.patient1.email);
    await po.portal.goto();
    await audit(page, testInfo, "portal");
  });
});
