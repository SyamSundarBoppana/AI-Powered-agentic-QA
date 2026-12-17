import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools/new). Locators prefer test ids / labels / roles.
export class AddSchoolPage {
  readonly heading: Locator;
  readonly schoolNameField: Locator;
  readonly cityField: Locator;
  readonly contactEmailField: Locator;
  readonly submitButton: Locator;
  readonly schoolsLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Add School" });
    this.schoolNameField = page.getByTestId("school-name");
    this.cityField = page.getByTestId("school-city");
    this.contactEmailField = page.getByTestId("school-email");
    this.submitButton = page.getByTestId("submit-school");
    this.schoolsLink = page.getByRole("link", { name: "Schools" });
  }

  async goto() {
    await this.page.goto("/schools/new");
  }

  async fill(values: { name?: string; city?: string; contactEmail?: string }) {
    if (values.name !== undefined) await this.schoolNameField.fill(values.name);
    if (values.city !== undefined) await this.cityField.fill(values.city);
    if (values.contactEmail !== undefined) await this.contactEmailField.fill(values.contactEmail);
  }
}
