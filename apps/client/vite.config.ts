import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  server: {
    port: 5173,
    strictPort: true,
    host: "127.0.0.1",
    fs: { allow: ["../.."] },
  },
  build: {
    outDir: "../../dist/client",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1600,
  },
});
