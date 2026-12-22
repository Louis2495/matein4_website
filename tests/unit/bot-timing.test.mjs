import test from "node:test";
import assert from "node:assert/strict";
import { queueBotThinkMs } from "../../src/lib/teamComputer.ts";

test("bot time budget responds to complexity, clock pressure and increment", () => {
  const delay = change => queueBotThinkMs({
    legal:32, captures:4, check:false, recapture:false, ply:24,
    remaining:150000, increment:0, rating:1217, ...change,
  }, () => .5);
  const tactical = delay({});
  for (const option of [{legal:1},{recapture:true},{ply:3,captures:0},{remaining:10000}])
    assert.ok(delay(option) < tactical);
  assert.ok(delay({increment:2000}) > tactical);
  assert.ok(delay({remaining:2500}) <= 300);
});
