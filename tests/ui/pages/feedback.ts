import { Page } from '@playwright/test';

// True when the page shows validation text or a field reports native invalid state.
export async function hasFeedback(page: Page, fieldTestIds: string[], pattern: RegExp): Promise<boolean> {
  if ((await page.getByText(pattern).count()) > 0) return true;
  for (const id of fieldTestIds) {
    const invalid = await page.getByTestId(id).evaluate((el) => !(el as HTMLInputElement).validity.valid);
    if (invalid) return true;
  }
  return false;
}
