import { BasePage } from "./BasePage.js";

/** Patient list, search and the registration form. */
export class PatientsPage extends BasePage {
  rows = this.byTestId("patients-row");
  rowMrns = this.byTestId("patients-row-mrn");
  searchInput = this.byTestId("patients-search-input");
  searchButton = this.byTestId("patients-search-button");
  registerButton = this.byTestId("patients-register-button");
  summary = this.byTestId("patients-pagination-summary");
  next = this.byTestId("patients-pagination-next");
  save = this.byTestId("patients-save-button");
  duplicateWarning = this.byTestId("patients-duplicate-warning");
  duplicateConfirm = this.byTestId("patients-duplicate-confirm-button");
  registered = this.byTestId("patient-registered-message");

  async goto(query = "") {
    return this.open(`/patients${query}`);
  }

  async search(text) {
    await this.searchInput.fill(text);
    await this.searchButton.click();
  }

  field(name) {
    return this.byTestId(`patients-${name}-input`);
  }

  fieldError(name) {
    return this.byTestId(`patients-${name}-input-error`);
  }

  async fillForm({
    firstName,
    lastName,
    dob,
    sex = "FEMALE",
    phone = "01712-345678",
    address = "House 4, Road 2, Dhanmondi, Dhaka",
    departmentId = "dep_med",
    emergencyName = "Kin Person",
    emergencyPhone = "01812-345678",
  }) {
    await this.field("first-name").fill(firstName);
    await this.field("last-name").fill(lastName);
    await this.field("dob").fill(dob);
    await this.byTestId("patients-sex-select").selectOption(sex);
    await this.field("phone").fill(phone);
    await this.field("address").fill(address);
    await this.byTestId("patients-department-select").selectOption(departmentId);
    await this.field("emergency-name").fill(emergencyName);
    await this.field("emergency-phone").fill(emergencyPhone);
  }
}
