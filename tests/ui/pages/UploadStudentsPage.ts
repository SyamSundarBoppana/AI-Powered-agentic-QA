import { Locator, Page } from '@playwright/test';

// Generated from the app map (screen /schools/:id/students). Locators prefer test ids / labels / roles.
export class UploadStudentsPage {
  readonly heading: Locator;
  readonly studentsCSVFileField: Locator;
  readonly uploadButton: Locator;
  readonly schoolsLink: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: "Upload Students" });
    this.studentsCSVFileField = page.getByTestId("students-file");
    this.uploadButton = page.getByTestId("upload-submit");
    this.schoolsLink = page.getByRole("link", { name: "Schools" });
  }

  async goto(id: string) {
    await this.page.goto("/schools/:id/students".replace(':id', id));
  }

  async chooseFile(filePath: string) {
    await this.studentsCSVFileField.setInputFiles(filePath);
  }
}
