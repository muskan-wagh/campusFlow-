import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      include: [
        "src/auth/**/*.ts",
        "src/db/entity-store.ts",
        "src/handlers/core-api.ts",
        "src/handlers/ws.ts",
        "src/lib/config.ts",
        "src/lib/errors.ts",
        "src/lib/ids.ts",
        "src/lib/validate.ts",
        "src/repositories/**/*.ts",
        "src/services/**/*.ts",
      ],
      exclude: [
        "src/**/*.test.ts",
        "src/test-support/**",
        "src/services/razorpay.ts",
        "src/services/notifications.ts",
        "src/services/local-s3.ts",
      ],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 60,
      },
    },
  },
});
