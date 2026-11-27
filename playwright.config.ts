import { defineConfig } from "@playwright/test";
const baseURL = process.env.RAG_TEST_ORIGIN ?? "http://127.0.0.1:3010";
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.RAG_BROWSER_EXECUTABLE },
    screenshot: "only-on-failure",
  },
  webServer: process.env.RAG_TEST_ORIGIN
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3010",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        env: { APP_ORIGIN: baseURL, NEXT_TELEMETRY_DISABLED: "1" },
        timeout: 90_000,
      },
});
