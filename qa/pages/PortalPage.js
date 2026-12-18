import { BasePage } from "./BasePage.js";

/** A patient's own portal. */
export class PortalPage extends BasePage {
  heading = this.byTestId("portal-heading");
  mrn = this.byTestId("portal-mrn");
  bookButton = this.byTestId("portal-book-button");
  upcoming = this.byTestId("portal-upcoming-item");
  prescriptions = this.byTestId("portal-prescription-item");
  labResults = this.byTestId("portal-lab-result-item");
  contact = this.byTestId("portal-contact");

  async goto() {
    return this.open("/portal");
  }
}
