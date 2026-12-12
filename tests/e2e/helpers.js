export const DEMO_PASSWORD = "demo1234";

export async function loginAs(page, email, password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByTestId("login-email-input").fill(email);
  await page.getByTestId("login-password-input").fill(password);
  await page.getByTestId("login-submit-button").click();
}

/** Logs in and waits until the dashboard has loaded. */
export async function signIn(page, email, password = DEMO_PASSWORD) {
  await loginAs(page, email, password);
  await page.getByTestId("dashboard-heading").waitFor();
}
