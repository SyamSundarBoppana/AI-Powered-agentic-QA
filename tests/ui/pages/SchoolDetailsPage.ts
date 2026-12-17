import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools/:id). Locators prefer test ids / labels / roles.
export class SchoolDetailsPage {
  readonly heading: Locator;
  readonly dashboardLink: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;
  readonly uploadStudentsLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "School Details" });
    this.dashboardLink = page.getByTestId("nav-dashboard");
    this.schoolsLink = page.getByTestId("nav-schools");
    this.addSchoolLink = page.getByTestId("nav-add-school");
    this.uploadStudentsLink = page.getByTestId("upload-link");
  }

  async goto(id: string) {
    await this.page.goto("/schools/:id".replace(':id', id));
  }
}
