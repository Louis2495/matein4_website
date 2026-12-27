import test from "node:test";
import assert from "node:assert/strict";
import { dailyStreak } from "../../src/lib/dailyStreak.ts";

test("daily streak counts completions across midnight, gaps and daylight saving", () => {
  const done = {completed:true};
  const days = {"2026-03-09":done,"2026-03-07":done,"2026-03-08":done,"2026-03-10":{completed:false}};
  assert.deepEqual(dailyStreak({}, "2026-03-09"), {current:0,best:0});
  assert.deepEqual(dailyStreak(days, "2026-03-10"), {current:3,best:3});
  assert.deepEqual(dailyStreak(days, "2026-03-11"), {current:0,best:3});
  days["2026-03-11"] = {completed:true,correct:false};
  assert.deepEqual(dailyStreak(days, "2026-03-11"), {current:1,best:3});
});
