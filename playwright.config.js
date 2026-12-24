const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './playwright-tests',
  timeout: 60_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: {
    timeout: 20_000
  },
  use: {
    baseURL: 'http://127.0.0.1:4326',
    headless: true,
    // Tests stub requests with page.route, which a service worker would bypass.
    // offline.spec.js turns it back on.
    serviceWorkers: 'block',
    viewport: { width: 1280, height: 1800 },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4326',
    url: 'http://127.0.0.1:4326',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium'
      }
    }
  ]
});
