import { BasePage } from "./BasePage.js";

export class AuditPage extends BasePage {
  heading = this.byTestId("audit-heading");
  rows = this.byTestId("audit-row");
  exportButton = this.byTestId("audit-export-button");

  async goto(query = "") {
    return this.open(`/audit${query}`);
  }
}
