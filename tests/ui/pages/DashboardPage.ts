import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /). Locators prefer test ids / labels / roles.
export class DashboardPage {
  readonly heading: Locator;
  readonly dashboardLink: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;
  readonly schoolsLink2: Locator;
  readonly addSchoolLink2: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Dashboard" });
    this.dashboardLink = page.getByTestId("nav-dashboard");
    this.schoolsLink = page.getByTestId("nav-schools");
    this.addSchoolLink = page.getByTestId("nav-add-school");
    this.schoolsLink2 = page.getByTestId("dash-schools-link");
    this.addSchoolLink2 = page.getByTestId("dash-add-school-link");
  }

  async goto() {
    await this.page.goto("/");
  }
}
