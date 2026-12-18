import { BasePage } from "./BasePage.js";

/** The lab queue: name and MRN only, plus result entry. */
export class LabQueuePage extends BasePage {
  heading = this.byTestId("labs-queue-heading");
  rows = this.byTestId("labs-queue-row");

  async goto(tab) {
    return this.open(tab ? `/lab?tab=${tab}` : "/lab");
  }

  row(orderId) {
    return this.page.locator(`[data-testid="labs-queue-row"][data-order-id="${orderId}"]`);
  }

  async enterResult(orderId, value) {
    const row = this.row(orderId);
    await row.getByTestId("labs-result-value-input").fill(String(value));
    await row.getByTestId("labs-result-save-button").click();
  }
}
