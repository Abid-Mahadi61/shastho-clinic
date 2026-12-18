import { BasePage } from "./BasePage.js";
import { PermissionGrid } from "./PermissionGrid.js";

/** Users list and the create/edit form. */
export class UsersPage extends BasePage {
  grid = new PermissionGrid(this.page);
  rows = this.byTestId("users-row");
  rowEmails = this.byTestId("users-row-email");
  newButton = this.byTestId("users-new-button");
  name = this.byTestId("users-name-input");
  email = this.byTestId("users-email-input");
  department = this.byTestId("users-department-select");
  tempPassword = this.byTestId("users-temp-password-input");
  template = this.byTestId("users-template-select");
  scope = this.byTestId("users-scope-select");
  copyFrom = this.byTestId("users-copy-select");
  copyNote = this.byTestId("users-copy-note");
  patientMrn = this.byTestId("users-patient-mrn-input");
  save = this.byTestId("users-save-button");
  created = this.byTestId("users-created-message");
  saved = this.byTestId("users-form-saved");
  formError = this.byTestId("users-form-error");
  permissionsError = this.byTestId("users-permissions-error");
  deactivate = this.byTestId("users-deactivate-button");
  reactivate = this.byTestId("users-reactivate-button");
  statusSaved = this.byTestId("users-status-saved");
  statusError = this.byTestId("users-status-error");

  async gotoList(query = "") {
    return this.open(`/users${query}`);
  }

  async gotoNew() {
    return this.open("/users/new");
  }

  async gotoUser(id) {
    return this.open(`/users/${id}`);
  }

  async fillNew({ name, email, departmentId, tempPassword = "TempPass123", template }) {
    await this.name.fill(name);
    await this.email.fill(email);
    if (departmentId) await this.department.selectOption(departmentId);
    await this.tempPassword.fill(tempPassword);
    if (template) await this.template.selectOption(template);
  }
}
