import { defineConfig } from "vitest/config";
import path from "path";

// Modules under test import `@/db`, which reads DATABASE_URL at import time
// even for tests that never touch the database. Load `.env` the same way
// Next.js does so the process doesn't crash on an undefined connection
// string.
try {
  process.loadEnvFile(path.resolve(__dirname, ".env"));
} catch {
  // Pas de .env (ex: CI) : les variables sont supposées déjà présentes.
}

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
