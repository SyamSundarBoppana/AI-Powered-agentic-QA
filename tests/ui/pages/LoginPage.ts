import { Page, Locator } from '@playwright/test';
import { hasFeedback } from './feedback';

export class LoginPage {
  readonly errorMessage: Locator;

  constructor(private page: Page) {
    this.errorMessage = page.getByText(/invalid|incorrect|wrong|failed|error/i).first();
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(username: string, password: string) {
    await this.page.getByTestId('login-username').fill(username);
    await this.page.getByTestId('login-password').fill(password);
    await this.page.getByTestId('login-submit').click();
  }

  async submitEmpty() {
    await this.page.getByTestId('login-submit').click();
  }

  async feedbackShown(): Promise<boolean> {
    return hasFeedback(this.page, ['login-username', 'login-password'], /required|invalid|incorrect|wrong|error|failed/i);
  }
}
