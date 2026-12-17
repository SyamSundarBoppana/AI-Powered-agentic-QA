import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools/new). Locators prefer test ids / labels / roles.
export class AddSchoolPage {
  readonly heading: Locator;
  readonly schoolNameField: Locator;
  readonly cityField: Locator;
  readonly boardField: Locator;
  readonly contactEmailField: Locator;
  readonly phone10DigitsField: Locator;
  readonly createSchoolButton: Locator;
  readonly submitButton: Locator;
  readonly dashboardLink: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Add School" });
    this.schoolNameField = page.getByTestId("school-name");
    this.cityField = page.getByTestId("school-city");
    this.boardField = page.getByTestId("school-board");
    this.contactEmailField = page.getByTestId("school-email");
    this.phone10DigitsField = page.getByTestId("school-phone");
    this.createSchoolButton = page.getByTestId("school-submit");
    this.submitButton = page.getByTestId("school-submit");
    this.dashboardLink = page.getByTestId("nav-dashboard");
    this.schoolsLink = page.getByTestId("nav-schools");
    this.addSchoolLink = page.getByTestId("nav-add-school");
  }

  async goto() {
    await this.page.goto("/schools/new");
  }

  async fill(values: { name?: string; city?: string; board?: string; contactEmail?: string; phone?: string }) {
    if (values.name !== undefined) await this.schoolNameField.fill(values.name);
    if (values.city !== undefined) await this.cityField.fill(values.city);
    if (values.board !== undefined) await this.boardField.selectOption(values.board);
    if (values.contactEmail !== undefined) await this.contactEmailField.fill(values.contactEmail);
    if (values.phone !== undefined) await this.phone10DigitsField.fill(values.phone);
  }
}
