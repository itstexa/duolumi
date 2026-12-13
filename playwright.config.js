import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./e2e', timeout:45000, workers:1,
  use:{baseURL:'http://localhost:3000',browserName:'chromium',trace:'retain-on-failure'},
  webServer:{command:'npm start',url:'http://localhost:3000/healthz',reuseExistingServer:!process.env.CI,timeout:15000}
});
