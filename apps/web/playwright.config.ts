import { defineConfig, devices } from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT ?? '5198'
const gp04Live = process.env.GP04_LIVE === '1'
const gp04ApiPort = process.env.GP04_API_PORT ?? '5204'

export default defineConfig({
  testDir: 'e2e',
  // The merge gate builds and runs every other check at the same time, so a first page can take over 5 s.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Guard 933-test local merge runs against one-off OS scheduling stalls; real bugs still fail twice.
  retries: 1,
  reporter: 'line',
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'host', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'projector',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
      testMatch: /responsive|gp04-(?:challenge|shots)/,
    },
    {
      name: 'ipad',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
      testMatch: /responsive/,
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      testMatch: /responsive|shots|gp04-gameplay/,
    },
  ],
  webServer: {
    command: `pnpm exec vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: port !== '5198' && !gp04Live,
    env: gp04Live ? { EP_DEV_API_ORIGIN: `http://127.0.0.1:${gp04ApiPort}` } : {},
  },
})
