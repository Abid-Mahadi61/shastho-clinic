import { BasePage } from "./BasePage.js";

/** The permission grid on the user form: one row per module, one column per action. */
export class PermissionGrid extends BasePage {
  root = this.byTestId("users-grid");

  cell(module, action) {
    return this.byTestId(`users-grid-${module}-${action}`);
  }

  special(permission) {
    return this.byTestId(`users-special-${permission.replace(".", "-")}`);
  }

  /** A permission name such as "notes.read" or "notes.sign" to its checkbox. */
  checkbox(permission) {
    const [module, action] = permission.split(".");
    if (["read", "create", "edit", "delete"].includes(action)) return this.cell(module, action);
    return this.special(permission);
  }

  async tick(...permissions) {
    for (const p of permissions) await this.checkbox(p).check();
  }

  async untick(...permissions) {
    for (const p of permissions) await this.checkbox(p).uncheck();
  }
}
