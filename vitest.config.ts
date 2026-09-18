import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // Subir o Postgres em processo (PGlite) leva alguns segundos na primeira vez.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
