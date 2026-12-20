import { BasePage } from "./BasePage.js";

/** One patient's record. */
export class PatientPage extends BasePage {
  heading = this.byTestId("patient-heading");
  mrn = this.byTestId("patient-mrn");
  demographics = this.byTestId("patient-demographics");
  editButton = this.byTestId("patient-edit-button");
  bookButton = this.byTestId("patient-book-button");
  visitLinks = this.byTestId("patient-visit-link");
  breakGlassBanner = this.byTestId("breakglass-page-banner");

  async goto(id) {
    return this.open(`/patients/${id}`);
  }
}
