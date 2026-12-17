import { defineConfig, devices } from '@playwright/test'

/**
 * Frontend smoke tests for the Agentic QA dashboard itself
 * (not the QA tests the agent generates for other applications).
 */
const PORT = 5180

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
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // --bypass-lock lets tests run while a normal `npm run dev` server is also open.
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // Tests run without a backend: empty API URL = "Backend not connected" in live mode.
    env: { VITE_API_URL: '' },
  },
})
