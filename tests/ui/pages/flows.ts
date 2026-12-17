import { Page } from '@playwright/test';
import { creds, Role } from '../../support/creds';
import { LoginPage } from './LoginPage';

/** Log in through the real login page and wait for the post-login redirect. */
export async function signIn(page: Page, role: Role) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(creds[role].username, creds[role].password);
  await page.waitForURL((u) => u.pathname === '/');
  await page.goto('/schools'); // tests start from the Schools list
}
