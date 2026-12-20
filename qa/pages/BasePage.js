import { expect } from "@playwright/test";

/** Shared helpers for every page object: test ids, navigation and the Access denied check. */
export class BasePage {
  constructor(page) {
    this.page = page;
  }

  byTestId(id) {
    return this.page.getByTestId(id);
  }

  /** Opens a path and returns the HTTP status of the document. */
  async open(path) {
    const response = await this.page.goto(path);
    return response?.status();
  }

  nav(item) {
    return this.byTestId(`nav-${item}`);
  }

  async expectAccessDenied() {
    await expect(this.byTestId("access-denied")).toBeVisible();
  }
}
