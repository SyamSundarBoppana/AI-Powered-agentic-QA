import { defineConfig, devices } from '@playwright/test'

/**
 * Frontend smoke tests for the Agentic QA dashboard itself
 * (not the QA tests the agent generates for other applications).
 */
const PORT = 5180
/** Second dev server with an API URL set, for the login tests. They mock every /api call, so no backend runs. */
const AUTH_PORT = 5181

const server = (port: number, apiUrl: string) => ({
  // --bypass-lock lets tests run while a normal `npm run dev` server is also open.
  command: `npm run dev -- --port ${port} --strictPort --bypass-lock`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
  timeout: 60_000,
  env: { VITE_API_URL: apiUrl },
})

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', testIgnore: /auth\.spec/, use: { ...devices['Desktop Chrome'] } },
    { name: 'auth', testMatch: /auth\.spec/, use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${AUTH_PORT}` } },
  ],
  // The main tests run without a backend: empty API URL = "Backend not connected" in live mode.
  webServer: [server(PORT, ''), server(AUTH_PORT, `http://localhost:${AUTH_PORT}`)],
})
