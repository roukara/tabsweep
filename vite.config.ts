/// <reference types="vitest/config" />
import { resolve } from "node:path";
import { defineConfig } from "vite";

const src = resolve(import.meta.dirname, "src");

export default defineConfig({
  root: src,
  base: "./",
  publicDir: resolve(import.meta.dirname, "public"),
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    target: "chrome120",
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: resolve(src, "popup.html"),
        options: resolve(src, "options.html"),
      },
    },
  },
  server: { open: "/popup.html" },
  test: { root: import.meta.dirname, include: ["src/**/*.test.ts"] },
});
