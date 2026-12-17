import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools/:id/students/upload). Locators prefer test ids / labels / roles.
export class UploadStudentsPage {
  readonly heading: Locator;
  readonly studentsCSVFileField: Locator;
  readonly uploadButton: Locator;
  readonly submitButton: Locator;
  readonly dashboardLink: Locator;
  readonly schoolsLink: Locator;
  readonly addSchoolLink: Locator;
  readonly viewSchoolLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Upload Students" });
    this.studentsCSVFileField = page.getByTestId("students-file");
    this.uploadButton = page.getByTestId("upload-submit");
    this.submitButton = page.getByTestId("upload-submit");
    this.dashboardLink = page.getByTestId("nav-dashboard");
    this.schoolsLink = page.getByTestId("nav-schools");
    this.addSchoolLink = page.getByTestId("nav-add-school");
    this.viewSchoolLink = page.getByTestId("view-school-link");
  }

  async goto(id: string) {
    await this.page.goto("/schools/:id/students/upload".replace(':id', id));
  }

  async chooseFile(filePath: string) {
    await this.studentsCSVFileField.setInputFiles(filePath);
  }
}
