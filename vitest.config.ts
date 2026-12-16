import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: { include: ["packages/**/*.test.ts"] },
  resolve: {
    alias: {
      "@timeprint/contracts": fileURLToPath(
        new URL("./packages/contracts/src/index.ts", import.meta.url),
      ),
      "@timeprint/timeline": fileURLToPath(
        new URL("./packages/timeline/src/index.ts", import.meta.url),
      ),
    },
  },
});
