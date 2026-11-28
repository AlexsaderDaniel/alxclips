import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Os testes de banco compartilham o mesmo banco alx_test: rodam em série.
export default defineConfig({
  // O site importa "@/..." (como no tsconfig do apps/web).
  resolve: { alias: { "@": fileURLToPath(new URL("./apps/web", import.meta.url)) } },
  oxc: { jsx: { runtime: "automatic" } }, // o tsconfig do site deixa o JSX para o Next ("preserve")
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
