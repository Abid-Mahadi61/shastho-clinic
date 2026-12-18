import { BasePage } from "./BasePage.js";

export class DashboardPage extends BasePage {
  heading = this.byTestId("dashboard-heading");
  scope = this.byTestId("dashboard-scope");
  permissionList = this.byTestId("dashboard-permission-list");
  logout = this.byTestId("app-logout-button");

  async goto() {
    return this.open("/dashboard");
  }
}
