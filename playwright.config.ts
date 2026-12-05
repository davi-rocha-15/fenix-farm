import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

// The e2e server runs against the test database, seeded by e2e/global-setup.ts.
export const e2eEnv = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://fenix:fenix@localhost:5433/fenix_test",
  BETTER_AUTH_SECRET: "e2e-secret-0123456789-abcdefghijklmnopq",
  BETTER_AUTH_URL: baseURL,
  TRUSTED_ORIGINS: baseURL,
  BACKUP_MARKER_PATH: "/tmp/fenix-e2e-missing-marker",
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "./e2e",
  // With PUBLIC_URL, only the deployment check runs (the other specs need the
  // seeded test database). Without it, public-url.spec.ts skips itself.
  testMatch: process.env.PUBLIC_URL ? "public-url.spec.ts" : undefined,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: process.env.PUBLIC_URL ? undefined : "./e2e/global-setup.ts",
  use: {
    baseURL: process.env.PUBLIC_URL ?? baseURL,
    trace: "retain-on-failure",
    // Only for exercising a local HTTPS proxy with a self-signed certificate.
    ignoreHTTPSErrors: process.env.PUBLIC_URL_INSECURE === "1",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.PUBLIC_URL
    ? undefined
    : {
        // Production build, not `next dev`: no on-demand compilation stalls,
        // and it is the same standalone server the Docker image runs.
        command: "bash scripts/start-standalone.sh",
        url: `${baseURL}/api/health`,
        reuseExistingServer: false,
        timeout: 300_000,
        env: { ...e2eEnv, PORT: String(PORT), HOSTNAME: "127.0.0.1" },
      },
});
