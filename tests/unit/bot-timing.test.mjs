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

import { runQueueTimer } from "../../supabase/functions/chess/queue-timer.ts";
test("the server retries a transient failure and honors the remaining queue time", async () => {
  const waits = [];
  let calls = 0;
  await runQueueTimer(Date.now()+3000, async () => {
    if (++calls === 1) throw Error("offline");
    return calls === 2 ? 210 : 0;
  }, async ms => {waits.push(ms);});
  assert.equal(calls,3);
  assert.ok(waits[0] <= 3000 && waits[0] > 0);
  assert.deepEqual(waits.slice(1),[500,210]);
});

import { queueBotName } from "../../src/lib/queueBots.ts";
test("all 18 matchmaking names stay distinct across randomized rating offsets", () => {
  const roster = Array.from({length:18}, (_,i) => queueBotName(400 + 100*i + 19));
  assert.equal(new Set(roster).size, 18);
  assert.equal(roster[0], "Goodknight (Bot)");
  assert.equal(roster[10], "NotABot (Bot)");
  assert.equal(roster[17], "enxo (Bot)");
  roster.forEach((name,i) => {
    assert.equal(queueBotName(400 + 100*i - 19), name);
    assert.match(name, / \(Bot\)$/);
  });
  assert.equal(queueBotName(), "Matein4 Bot");
});
