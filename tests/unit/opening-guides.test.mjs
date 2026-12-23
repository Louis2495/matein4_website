import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guides, openingPages, position } from "../../scripts/opening-guides.mjs";

test("opening guides link to the correct lesson, board, hub and related position", () => {
  const lessons = JSON.parse(readFileSync("public/data/lessons.json", "utf8"));
  const pages = openingPages("/chess/", lessons);
  assert.equal(Object.keys(pages).length, guides.length + 1);
  for (const guide of guides) {
    const { board, id } = position(guide, lessons);
    const article = pages["openings/" + guide.slug].content;
    assert.equal(article.match(/<span class="(light|dark)">/g).length, 64);
    assert.ok(article.includes("/chess/learn/lessons/#learn/lessons:" + id));
    assert.ok(article.includes("/chess/analysis/#analysis/fen:" + encodeURIComponent(board.fen())));
    assert.ok(pages.openings.content.includes("/chess/openings/" + guide.slug + "/"));
    assert.ok(article.includes("/chess/openings/" + guide.compare + "/"));
    assert.ok(article.includes("Show the idea"));
  }
});
