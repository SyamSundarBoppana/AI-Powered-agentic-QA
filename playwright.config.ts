import { defineConfig } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts/,
  retries: 1,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  workers: 1, // deterministic evidence/log correlation against the shared in-memory target app
  reporter: [['list']],
  outputDir: process.env.PW_OUTPUT_DIR || 'runs/latest/evidence',
  use: {
    actionTimeout: 5_000,
    baseURL: process.env.TARGET_URL || 'http://localhost:4000',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'on' /* evidence for passing tests too; video and trace only on failure */,
  },
});
