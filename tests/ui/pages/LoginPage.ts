import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /login). Locators prefer test ids / labels / roles.
export class LoginPage {
  readonly heading: Locator;
  readonly usernameField: Locator;
  readonly passwordField: Locator;
  readonly signInButton: Locator;
  readonly submitButton: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Login" });
    this.usernameField = page.getByTestId("login-username");
    this.passwordField = page.getByTestId("login-password");
    this.signInButton = page.getByTestId("login-submit");
    this.submitButton = page.getByTestId("login-submit");
  }

  async goto() {
    await this.page.goto("/login");
  }

  async fill(values: { username?: string; password?: string }) {
    if (values.username !== undefined) await this.usernameField.fill(values.username);
    if (values.password !== undefined) await this.passwordField.fill(values.password);
  }

  async login(username: string, password: string) {
    await this.usernameField.fill(username);
    await this.passwordField.fill(password);
    await this.signInButton.click();
  }
}
