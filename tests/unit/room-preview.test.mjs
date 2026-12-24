import test from 'node:test';import assert from 'node:assert/strict';import {Chess} from 'chess.js';
import {previewRoomMove} from '../../src/lib/roomPreview.ts';
test('local move previews are immediate, legal and do not mutate confirmed state',()=>{
 const c=new Chess(),state={initial:c.fen(),fen:c.fen(),positions:[c.fen()],moves:[],notation:[],result:'*'};const next=previewRoomMove(null,'chess',state,'e2e4');assert.ok(next);assert.deepEqual(next.moves,['e2e4']);assert.deepEqual(state.moves,[]);assert.equal(previewRoomMove(null,'chess',state,'e2e5'),null);
});

test("a move preview uses synchronized time and adds the increment once", () => {
  const fen = new Chess().fen();
  const state = {fen, initial:fen, moves:[], positions:[fen], notation:[], result:"*",
    clock:{remaining:{w:60000,b:60000}, startedAt:10000, incrementMs:2000}};
  const next = previewRoomMove(null, "chess", state, "e2e4", 0, undefined, 11500);
  assert.deepEqual(next.clock.remaining, {w:60500,b:60000});
  assert.equal(next.clock.startedAt,11500);
  assert.equal(state.clock.remaining.w,60000);
});
