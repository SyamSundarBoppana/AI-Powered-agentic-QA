import { Page, Locator } from '@playwright/test';

export class UploadPage {
  readonly viewSchoolLink: Locator;
  readonly importedText: Locator;
  readonly rejectedText: Locator;

  constructor(private page: Page) {
    this.viewSchoolLink = page.getByTestId('view-school-link');
    this.importedText = page.getByText(/imported/i).first();
    this.rejectedText = page.getByText(/rejected/i).first();
  }

  async chooseFile(absolutePath: string) {
    await this.page.getByTestId('students-file').setInputFiles(absolutePath);
  }

  async submit() {
    await this.page.getByTestId('upload-submit').click();
  }

  fileError(pattern: RegExp): Locator {
    return this.page.getByText(pattern).first();
  }
}
