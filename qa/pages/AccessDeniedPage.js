import { BasePage } from "./BasePage.js";

/** The shared Access denied page (HTTP 403), with the optional break-glass form. */
export class AccessDeniedPage extends BasePage {
  root = this.byTestId("access-denied");
  breakGlassForm = this.byTestId("breakglass-form");
  breakGlassReason = this.byTestId("breakglass-reason-input");
  breakGlassReasonError = this.byTestId("breakglass-reason-input-error");
  breakGlassSubmit = this.byTestId("breakglass-submit-button");

  async breakGlass(reason) {
    await this.breakGlassReason.fill(reason);
    await this.breakGlassSubmit.click();
  }
}
