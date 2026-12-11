// Runs scripts/year-data.ts (npm run db:year) with the app's "@" alias.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: { include: ["scripts/year-data.ts", "scripts/november-data.ts"], environment: "node", testTimeout: 600_000 },
});
