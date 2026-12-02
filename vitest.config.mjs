import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
      // The real package throws when imported outside a React Server Component.
      "server-only": path.resolve(root, "tests/support/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{js,jsx}", "tests/components/**/*.test.{js,jsx}"],
    setupFiles: ["tests/support/setup.js"],
    env: { SESSION_SECRET: "unit-test-secret-that-is-at-least-32-chars-long", NODE_ENV: "test" },
  },
});
