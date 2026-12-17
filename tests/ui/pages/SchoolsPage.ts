import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools). Locators prefer test ids / labels / roles.
export class SchoolsPage {
  readonly heading: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Schools" });
    this.schoolsLink = page.getByRole("link", { name: "Schools" });
    this.addSchoolLink = page.getByTestId("add-school-link");
  }

  async goto() {
    await this.page.goto("/schools");
  }
}
