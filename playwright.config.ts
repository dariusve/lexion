import { defineConfig, devices } from "@playwright/test";

// Browser tests against the built docs site (`apps/docs`), the Vue 3 sample (`apps/vue-sample`,
// `vue3*.spec.ts`) and the Vue 2 sample (`apps/vue2-sample`, `vue2*.spec.ts`): `pnpm test:e2e`.
// The packages must be built first (`pnpm build:packages`); `test:e2e` builds the apps.
const port = 4173;
const vue2SamplePort = 4175;
const vueSamplePort = 4176;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure"
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 14"] } }
  ],
  webServer: [
    {
      command: `pnpm --filter @lexion-rte/docs preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env["CI"],
      timeout: 60_000
    },
    {
      command: `pnpm --filter @lexion-rte/vue2-sample preview --port ${vue2SamplePort} --strictPort`,
      url: `http://localhost:${vue2SamplePort}`,
      reuseExistingServer: !process.env["CI"],
      timeout: 60_000
    },
    {
      command: `pnpm --filter @lexion-rte/vue-sample preview --port ${vueSamplePort} --strictPort`,
      url: `http://localhost:${vueSamplePort}`,
      reuseExistingServer: !process.env["CI"],
      timeout: 60_000
    }
  ]
});
