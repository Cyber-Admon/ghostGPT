import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/ghostgpt/",
  publicDir: "public",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../public/ghostgpt",
    emptyOutDir: true,
    // Hex hashes are lowercase-only, so asset URLs survive the lowercase redirect.
    rolldownOptions: { output: { hashCharacters: "hex" } },
  },
  server: {
    proxy: {
      "/ghostgpt/api": "http://127.0.0.1:8787",
    },
  },
});