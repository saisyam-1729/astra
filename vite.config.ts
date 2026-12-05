import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages serves the game from a sub-path (/<repo>/); the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? "/",
  server: { port: 5173, strictPort: false },
  build: { target: "es2022" },
});
