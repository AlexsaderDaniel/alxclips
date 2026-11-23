import { defineConfig } from "vitest/config";

// Os testes de banco compartilham o mesmo banco alx_test: rodam em série.
export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
