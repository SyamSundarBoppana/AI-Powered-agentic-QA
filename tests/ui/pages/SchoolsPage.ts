import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools). Locators prefer test ids / labels / roles.
export class SchoolsPage {
  readonly heading: Locator;
  readonly dashboardLink: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;
  readonly addSchoolLink2: Locator;
  readonly greenwoodHighLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Schools" });
    this.dashboardLink = page.getByTestId("nav-dashboard");
    this.schoolsLink = page.getByTestId("nav-schools");
    this.addSchoolLink = page.getByTestId("nav-add-school");
    this.addSchoolLink2 = page.getByTestId("add-school-link");
    this.greenwoodHighLink = page.getByTestId("school-link-1");
  }

  async goto() {
    await this.page.goto("/schools");
  }
}
