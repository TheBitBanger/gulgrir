import { configDefaults, defineConfig } from "vitest/config";

const onDatabase = ["test/session.test.ts", "test/timers.test.ts"];

export default defineConfig({
  test: {
    silent: "passed-only",
    projects: [
      { test: { name: "app", exclude: [...configDefaults.exclude, ...onDatabase] } },
      {
        test: {
          name: "database",
          include: onDatabase,
          globalSetup: "test/disposable-database.ts",
        },
      },
    ],
  },
});
