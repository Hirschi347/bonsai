import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', timeout: 240_000, workers: 3, fullyParallel: true, reporter: 'list',
  use: { actionTimeout: 15000, navigationTimeout: 15000, baseURL: 'http://localhost:1420', viewport: { width: 1440, height: 810 }, locale: 'de-DE' },
  webServer: { command: 'npm run dev', url: 'http://localhost:1420', reuseExistingServer: true },
});
