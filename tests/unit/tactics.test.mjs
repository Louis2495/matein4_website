import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { themes, tacticPages } from "../../scripts/tactics.mjs";

test("every tactics set has three distinct legal puzzles and links to the exact positions", () => {
  const puzzles = JSON.parse(readFileSync("public/data/puzzles.json", "utf8"));
  const pages = tacticPages("/chess/", puzzles);
  const used = new Set();
  for (const [slug, theme] of themes) {
    assert.ok(pages.tactics.content.includes("/chess/tactics/" + slug + "/"));
    const items = pages["tactics/"+slug].content.split('<article class="exercise">').slice(1);
    assert.equal(items.length, 3);
    let rating = 0;
    for (const item of items) {
      const id = item.match(/lichess.org\/training\/(\w+)/)[1];
      const puzzle = puzzles.find(p => p.id === id);
      assert.ok(!used.has(id) && puzzle.themes.includes(theme));
      used.add(id);
      assert.ok(puzzle.sourceRating >= rating);
      rating = puzzle.sourceRating;
      const game = new Chess(puzzle.fen);
      game.move(puzzle.moves[0]);
      assert.ok(item.includes("/chess/analysis/#analysis/fen:" + encodeURIComponent(game.fen())));
      assert.equal(item.match(/<span class="(light|dark)">/g).length,64);
      for (const move of puzzle.moves.slice(1)) assert.ok(item.includes(game.move(move).san));
      if (theme.startsWith("mateIn")) assert.ok(game.isCheckmate());
    }
  }
});
