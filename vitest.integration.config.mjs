import path from "node:path";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/invoice_manager_test";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
      "server-only": path.resolve(root, "tests/support/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.js"],
    globalSetup: ["tests/support/integration-global-setup.js"],
    // Every file shares one database, so files run one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    env: { DATABASE_URL: TEST_DATABASE_URL, SESSION_SECRET: "integration-test-secret-that-is-at-least-32-chars", NODE_ENV: "test" },
  },
});
