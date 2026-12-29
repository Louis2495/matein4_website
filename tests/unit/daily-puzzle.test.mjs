import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailyIndex, dailyPool, packSize } from "../../src/lib/dailyPuzzle.ts";

test("daily packs preserve the full library's calendar selection across a leap year", () => {
  const puzzles = JSON.parse(readFileSync("public/data/puzzles.json", "utf8"));
  const pool = dailyPool(puzzles);
  const packs = [];
  for (let i = 0; i < pool.length; i += packSize) packs.push(pool.slice(i,i+packSize));
  const original = puzzles.filter(p => p.sourceRating >= 1000 && p.sourceRating <= 2200)
    .sort((a,b) => a.id.localeCompare(b.id, "en"));
  for (let day = 1; day <= 366; day++) {
    const date = new Date(Date.UTC(2028,0,day)).toISOString().slice(0,10);
    let hash = 14695981039346656037n;
    for (const byte of new TextEncoder().encode(date))
      hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
    const index = dailyIndex(date, pool.length);
    const selected = packs[Math.floor(index / packSize)][index % packSize];
    assert.equal(selected.id, original[Number(hash % BigInt(original.length))].id, date);
  }
});

test("daily selection still works for a library outside the rating range", () => {
  const first = {id:"one", sourceRating:900};
  assert.deepEqual(dailyPool([first,{id:"two",sourceRating:2300}]),[first]);
});
