import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dailyPool, packSize } from "./src/lib/dailyPuzzle";

function dailyPacks(): Plugin {
  const puzzles = dailyPool(JSON.parse(readFileSync("public/data/puzzles.json","utf8")));
  const version = createHash("sha256").update(JSON.stringify(puzzles)).digest("hex").slice(0,12);
  return {
    name: "daily-puzzles",
    config(_, {command}) {
      const metadata = command === "build" ? {version, count:puzzles.length} : null;
      return {define: {__DAILY_PACKS__: JSON.stringify(metadata)}};
    },
    generateBundle() {
      for (let i = 0; i < puzzles.length; i += packSize) {
        this.emitFile({
          type: "asset",
          fileName: `data/daily/${version}-${i / packSize}.json`,
          source: JSON.stringify(puzzles.slice(i, i + packSize)),
        });
      }
    },
  };
}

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
  plugins: [react(), dailyPacks()],
  base:
    process.env.VITE_BASE_PATH ||
    (process.env.CF_PAGES ? "/" : "/NovaChess_website/"),
});
