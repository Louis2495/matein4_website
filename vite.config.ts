import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  build: {
    rollupOptions: {
      input: { index: "index.html", guide: "src/guide.ts" },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "guide" ? "guide.js" : "assets/[name]-[hash].js",
      },
    },
  },
  plugins: [react()],
  base:
    process.env.VITE_BASE_PATH ||
    (process.env.CF_PAGES ? "/" : "/NovaChess_website/"),
});
