// Shared fixtures: page objects, sign-in helpers and the database, so specs stay short.
import { test as base, expect } from "@playwright/test";
import * as pages from "../pages/index.js";
import { DEMO_PASSWORD } from "../config/users.js";
import { env } from "../config/env.js";

export const test = base.extend({
  /** Page objects bound to the test's page: ({ po }) => po.visit.goto(id) */
  po: async ({ page }, use) => {
    await use({
      login: new pages.LoginPage(page),
      dashboard: new pages.DashboardPage(page),
      users: new pages.UsersPage(page),
      patients: new pages.PatientsPage(page),
      patient: new pages.PatientPage(page),
      visit: new pages.VisitPage(page),
      appointments: new pages.AppointmentsPage(page),
      lab: new pages.LabQueuePage(page),
      audit: new pages.AuditPage(page),
      portal: new pages.PortalPage(page),
      denied: new pages.AccessDeniedPage(page),
    });
  },

  /** Signs the test's page in as this email (demo password by default). */
  signIn: async ({ page }, use) => {
    await use(async (email, password = DEMO_PASSWORD) => {
      await new pages.LoginPage(page).signIn(email, password);
      return page;
    });
  },

  /**
   * A second, separate signed-in browser for a test that needs two people at once,
   * such as an admin changing a user's ticks while that user is signed in.
   */
  asUser: async ({ browser }, use) => {
    const contexts = [];
    await use(async (email, password = DEMO_PASSWORD) => {
      const context = await browser.newContext({ baseURL: env.baseURL });
      contexts.push(context);
      const page = await context.newPage();
      await new pages.LoginPage(page).signIn(email, password);
      return page;
    });
    for (const c of contexts) await c.close();
  },
});

export { expect };
