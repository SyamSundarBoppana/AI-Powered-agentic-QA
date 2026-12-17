import { Page } from '@playwright/test';
import { hasFeedback } from './feedback';

export type SchoolFormData = {
  name: string;
  city: string;
  board: string;
  email: string;
  phone: string;
};

export class SchoolFormPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/schools/new');
  }

  async fill(data: Partial<SchoolFormData>) {
    if (data.name) await this.page.getByTestId('school-name').fill(data.name);
    if (data.city) await this.page.getByTestId('school-city').fill(data.city);
    if (data.board) await this.page.getByTestId('school-board').selectOption(data.board);
    if (data.email) await this.page.getByTestId('school-email').fill(data.email);
    if (data.phone) await this.page.getByTestId('school-phone').fill(data.phone);
  }

  async submit() {
    await this.page.getByTestId('school-submit').click();
  }

  async createAndGetId(data: SchoolFormData): Promise<string> {
    await this.goto();
    await this.fill(data);
    await this.submit();
    await this.page.waitForURL(/\/schools\/\d+\/students\/upload/);
    const match = this.page.url().match(/\/schools\/(\d+)\/students\/upload/);
    return match ? match[1] : '';
  }

  async feedbackShown(): Promise<boolean> {
    return hasFeedback(
      this.page,
      ['school-name', 'school-city', 'school-board', 'school-email', 'school-phone'],
      /required|invalid|must|please|error/i
    );
  }
}
