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
  },
  server: {
    proxy: {
      "/ghostgpt/api": "http://127.0.0.1:8787",
    },
  },
});