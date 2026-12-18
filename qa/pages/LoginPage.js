import { expect } from "@playwright/test";
import { BasePage } from "./BasePage.js";
import { DEMO_PASSWORD } from "../config/users.js";

export class LoginPage extends BasePage {
  email = this.byTestId("login-email-input");
  password = this.byTestId("login-password-input");
  submit = this.byTestId("login-submit-button");
  error = this.byTestId("login-error-message");

  async goto() {
    await this.page.goto("/login");
  }

  async login(email, password = DEMO_PASSWORD) {
    await this.goto();
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }

  /** Logs in and waits for the dashboard (or the portal, which patients land on). */
  async signIn(email, password = DEMO_PASSWORD) {
    await this.login(email, password);
    await expect(this.byTestId("dashboard-heading").or(this.byTestId("portal-heading"))).toBeVisible();
  }
}
