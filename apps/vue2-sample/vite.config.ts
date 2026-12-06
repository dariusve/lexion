import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@lexion-rte/core": fileURLToPath(
        new URL("../../packages/core/src/index.ts", import.meta.url)
      ),
      "@lexion-rte/starter-kit": fileURLToPath(
        new URL("../../packages/starter-kit/src/index.ts", import.meta.url)
      ),
      "@lexion-rte/tools": fileURLToPath(
        new URL("../../packages/tools/src/index.ts", import.meta.url)
      ),
      "@lexion-rte/ui": fileURLToPath(new URL("../../packages/ui/src/index.ts", import.meta.url)),
      "@lexion-rte/web": fileURLToPath(new URL("../../packages/web/src/index.ts", import.meta.url)),
      "@lexion-rte/vue2": fileURLToPath(
        new URL("../../packages/vue2/src/index.ts", import.meta.url)
      )
    }
  }
});
