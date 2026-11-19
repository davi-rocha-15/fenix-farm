import path from "node:path";
import { defineConfig } from "vitest/config";

// Integration tests talk to the fenix_test database (see .env.example).
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://fenix:fenix@localhost:5433/fenix_test";

const testEnv = {
  DATABASE_URL: testDatabaseUrl,
  BETTER_AUTH_SECRET: "test-secret-0123456789-abcdefghijklmnop",
  BETTER_AUTH_URL: "http://localhost:3000",
  TRUSTED_ORIGINS: "http://localhost:3000",
  BACKUP_MARKER_PATH: "/tmp/fenix-test-missing-marker",
};

const alias = { "@": path.resolve(import.meta.dirname, "src") };

export default defineConfig({
  resolve: { alias },
  test: {
    globals: true,
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          env: testEnv,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          env: testEnv,
          // One shared database: run files one after another.
          fileParallelism: false,
          globalSetup: ["tests/integration/global-setup.ts"],
          setupFiles: ["tests/integration/setup.ts"],
        },
      },
    ],
  },
});
