import test from 'node:test';
import assert from 'node:assert/strict';
import {gameActivity} from '../../src/lib/gameActivity.ts';

test("All-time activity counts only calendar dates and ignores undated records", () => {
  const games = [{created: new Date(2026, 2, 1, 23).getTime()}, {}, {created:null}, {created:NaN}];
  for (const hour of [0, 23]) {
    const buckets = gameActivity(games, null, new Date(2026,2,12,hour));
    assert.equal(buckets.length, 12);
    assert.equal(buckets[0].count, 1);
    assert.equal(buckets.at(-1).count, 0);
  }
});

test("Long histories keep the chart bounded and date filters include the whole last day", () => {
  const now = new Date(2026,10,3,23);
  const games = [new Date(1971,1,2), new Date(2026,10,1,23), now, now]
    .map(date => ({created:date.getTime()}));
  const all = gameActivity(games,null,now);
  assert.ok(all.length <= 30);
  assert.equal(all.reduce((sum,b)=>sum+b.count,0),4);
  assert.deepEqual(gameActivity(games,3,now).map(b=>b.count),[1,0,2]);
  assert.deepEqual(gameActivity(games,1,now).map(b=>b.count),[2]);
});

test("app all-time includes two days before first use and respects earlier games and explicit periods", () => {
  const now = new Date(2026, 2, 18, 12);
  const installed = new Date(2026, 2, 8, 23).getTime();
  assert.equal(gameActivity([], null, now, installed).length, 13);
  const earlier = [{created:new Date(2026,2,6,18).getTime()}];
  const all = gameActivity(earlier, null, now, installed);
  assert.equal(all[2].count,1);
  assert.equal(gameActivity(earlier, 7, now, installed).length,7);
});
