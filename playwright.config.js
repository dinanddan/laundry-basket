import { defineConfig } from '@playwright/test'

const preview = new URL(process.env.VITE_BASE_PATH || '/', 'http://127.0.0.1:4173').href
const target = process.env.E2E_BASE_URL || preview

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.js',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 90000,
  expect: { timeout: 12000 },
  use: {
    baseURL: target,
    browserName: 'chromium',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    headless: true,
  },
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: 'npm run preview',
    url: preview,
    reuseExistingServer: false,
    timeout: 30000,
  },
})
