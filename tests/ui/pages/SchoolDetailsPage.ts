import { Page, Locator } from '@playwright/test';

export class SchoolDetailsPage {
  readonly uploadLink: Locator;

  constructor(private page: Page) {
    this.uploadLink = page.getByTestId('upload-link');
  }

  async openUpload() {
    await this.uploadLink.click();
  }
}
