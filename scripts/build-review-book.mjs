// One-time data refresh. Run with node scripts/build-review-book.mjs [local eco.json checkout].
// Commit the generated index so builds and reviews never depend on GitHub.
// Source: https://github.com/JeffML/eco.json (MIT, see public/licenses/eco-json-MIT.txt).
import { readFile, writeFile } from "node:fs/promises";
import { Chess } from "chess.js";

const revision = "36cfd9227f553dec1d39ee20fa0775eea8f8e165";
const read = async file => JSON.parse(await readFile(file, "utf8"));
const edges = new Map();
const start = new Chess().fen();
const cache = new Map();
const key = fen => fen.split(" ").slice(0,4).join(" ");
function add(moves) {
  let fen = start;
  for (const move of moves) {
    const position = key(fen);
    const id = position + " " + move;
    if (!cache.has(id)) {
      const board = new Chess(fen);
      const played = board.move(move);
      if (!edges.has(position)) edges.set(position, new Set());
      edges.get(position).add(played.lan);
      cache.set(id, board.fen());
    }
    fen = cache.get(id);
  }
}

for (const {moves} of await read("public/data/openings.json")) add(moves);
for (const {lines} of await read("public/data/opening-guides.json")) {
  for (const {moves} of lines) add(moves);
}
for (const {moves} of await read("public/data/opening-workbooks.json")) add(moves);
for (const letter of "ABCDE") {
  const file = "eco" + letter + ".json";
  let data;
  if (process.argv[2]) data = await read(process.argv[2] + "/" + file);
  else {
    const response = await fetch(`https://raw.githubusercontent.com/JeffML/eco.json/${revision}/${file}`);
    if (!response.ok) throw Error(file + ": " + response.status);
    data = await response.json();
  }
  for (const {moves} of Object.values(data)) add(moves.replace(/\d+\./g, "").trim().split(/\s+/));
}
const entries = [...edges].sort().map(([fen,moves]) => [fen,[...moves].sort()]);
await writeFile("public/data/review-book.json", JSON.stringify(Object.fromEntries(entries)) + "\n");
console.log(edges.size, "positions,", entries.reduce((n,[,moves]) => n + moves.length,0), "book moves");
