import test from 'node:test';import assert from 'node:assert/strict';
import { weakComputerMove } from '../../src/lib/computerStrength.ts';
import { Chess } from 'chess.js';
import { classifyMove, performanceRating, reviewLabel } from '../../src/lib/gameReview.ts';
const legal=['e2e4','d2d4','g1f3','f2f3'];const lines=legal.map((m,i)=>({moves:[m],score:-i*100,depth:16,rank:i+1,mate:null}));
function sample(rating,sign=1){let seed=8123;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);let total=0;for(let i=0;i<10000;i++){const move=weakComputerMove(legal,lines.map(l=>({...l,score:l.score*sign})),sign===1?'w':'b',rating,random,legal[0]);assert.ok(legal.includes(move));total+=legal.indexOf(move)*100;}return total/10000;}
test('lower computer targets make progressively larger errors without illegal moves or color bias',()=>{const a=sample(600),b=sample(1000),c=sample(1300);assert.ok(a>b+25);assert.ok(b>c+25);assert.equal(sample(1000,-1),b);assert.equal(weakComputerMove([],lines,'w',1000), '');assert.equal(weakComputerMove(['a7a8q'],[],'w',1000,()=>0),'a7a8q');});
test('review distinguishes theory from mistakes and requires enough play for performance estimates',()=>{assert.equal(classifyMove(false,0,true),'Book');assert.equal(classifyMove(false,180,true),'Mistake');assert.equal(classifyMove(false,300,false),'Blunder');assert.equal(classifyMove(true,0,false),'Best');const rows=Array.from({length:12},()=>({label:'Good',loss:20}));assert.equal(performanceRating(rows.slice(0,7)),null);assert.equal(performanceRating(rows.map(r=>({...r,label:'Book'}))),null);assert.ok(performanceRating(rows)>performanceRating(rows.map(r=>({...r,loss:160}))));assert.ok(performanceRating(rows)<=3000);});

test('near-minimum targets preserve the native calibrated move rather than jumping to full strength',()=>{assert.equal(weakComputerMove(legal,lines,'w',1319,()=>.5,'d2d4'),'d2d4');assert.equal(weakComputerMove(['a7a8q'],[], 'w',500,()=>0,'a7a8q'),'a7a8q');});

test('only Ke2 and Ke7 on fullmove two override review labels', () => {
  const board = new Chess();
  for (const san of ['e4','e5','Ke2','Ke7','Ke1','Ke8','Ke2','Ke7']) {
    const before = board.fen();
    const played = board.move(san);
    const expected = ['Ke2','Ke7'].includes(san) && before.endsWith(' 2') ? 'Brilliant' : 'Blunder';
    assert.equal(reviewLabel(before, played.san, 'Blunder'), expected);
  }
  const fen = '4k3/8/8/8/8/8/8/4K3 w - - 0 2';
  assert.equal(reviewLabel(fen, 'Ke2+', 'Best'), 'Brilliant');
  for (const move of ['Kxe2','Ne2','Ke3','Qe7']) assert.equal(reviewLabel(fen, move, 'Good'), 'Good');
});

test("review measures competitive decisions and discounts changes in already decided positions", () => {
  const move = (score, afterScore, loss = Math.abs(score - afterScore)) =>
    ({ label: "Good", score, afterScore, loss });
  const game = Array.from({length: 24}, (_, i) => move(0, -(i % 3) * 24));
  const rating = performanceRating(game);
  assert.ok(rating >= 1950 && rating <= 2150);
  const lost = [...game, move(-581, -10000), move(-744, -10000)];
  assert.ok(Math.abs(performanceRating(lost) - rating) <= 75);
  const reversal = [...game, move(250, -10000)];
  assert.ok(performanceRating(reversal) < rating - 100);
  assert.equal(performanceRating(reversal), performanceRating(reversal.map(
    r => ({ ...r, score: -r.score, afterScore: -r.afterScore })
  )));
  assert.equal(performanceRating([...game, move(0, -300, 0)]), performanceRating([...game, move(0, 0)]));
  assert.equal(performanceRating([...game, {label:"Book",loss:0}]), rating);
});

test("a short perfect stretch carries less evidence than a long one", () => {
  const perfect = Array.from({length: 40}, () => ({label:"Best",score:0,afterScore:0,loss:0}));
  assert.ok(performanceRating(perfect.slice(0,8)) < performanceRating(perfect));
  assert.ok(performanceRating(perfect.map(r => ({ ...r, score:1000, afterScore:1000 }))) < performanceRating(perfect));
});
