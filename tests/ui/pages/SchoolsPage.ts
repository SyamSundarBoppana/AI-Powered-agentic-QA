import { Page } from '@playwright/test';

export class SchoolsPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/schools');
  }

  async openSchool(id: number) {
    await this.page.getByTestId(`school-link-${id}`).click();
  }
}
