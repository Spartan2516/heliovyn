import { defineConfig, devices } from '@playwright/test';

/** Set HELIOVYN_URL to run the same tests against a published site instead of the local build. */
const published = process.env['HELIOVYN_URL'];
const baseURL = published ?? 'http://localhost:4174/heliovyn/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  ...(process.env['CI'] && { workers: 2 }),
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure', locale: 'en-US', timezoneId: 'America/New_York' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /workflow/ },
    { name: 'safari', use: { ...devices['iPhone 14'] }, testMatch: /workflow/ },
  ],
  ...(!published && {
    webServer: {
      command: 'npm run preview',
      url: baseURL,
      reuseExistingServer: !process.env['CI'],
    },
  }),
});
