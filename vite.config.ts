import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    tailwindcss(),
    solid({
      ssr: true,
      serverFunctions: true,
      start: {
        middleware: "src/server/middleware.ts",
        nodeServer: true,
        renderMode: "async",
      },
    }),
  ],
  ssr: {
    external: ["node:sqlite", "node:crypto", "node:fs", "node:path", "node:url"],
  },
  optimizeDeps: {
    exclude: ["@hci-nerdz/cult-ui-solid", "@dev-centr/graphwiki"],
  },
  build: {
    target: "esnext",
  },
});
