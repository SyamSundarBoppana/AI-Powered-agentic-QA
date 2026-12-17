import { Page, Locator } from '@playwright/test';

export class NavPage {
  readonly dashboard: Locator;
  readonly schools: Locator;
  readonly addSchool: Locator;
  readonly logout: Locator;

  constructor(private page: Page) {
    this.dashboard = page.getByTestId('nav-dashboard');
    this.schools = page.getByTestId('nav-schools');
    this.addSchool = page.getByTestId('nav-add-school');
    this.logout = page.getByTestId('nav-logout');
  }

  heading(name: string): Locator {
    return this.page.getByRole('heading', { name }).first();
  }
}
