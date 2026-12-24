import test from "node:test";
import assert from "node:assert/strict";
import {compareActivity, dailyFiguresCsv, trafficInsights} from "../../src/lib/trafficInsights.ts";

test("traffic comparison skips the current partial day and suggests an experiment based on page activity", () => {
  const days = [2,2,2,4,4,4,999].map(views => ({views, signups:0}));
  const notes = trafficInsights({days, sessions:40, views:1017, pages:[
    {page:"home",views:700,sessions:31,solo:10},
    {page:"puzzles",views:300,sessions:16,solo:5},
    {page:"play",views:17,sessions:12,solo:8},
  ]});
  assert.deepEqual(notes.map(n => n.title), ["Views up 100%", "Promote Puzzles", "Give Home a next step"]);
  assert.match(notes[2].text, /10 of 31 sessions/);
});

test("empty and new sites never generate percentage changes against zero", () => {
  const empty = {days:[], views:0, sessions:0, pages:[]};
  assert.equal(trafficInsights(empty)[0].title, "Establish a baseline");
  const notes = trafficInsights({...empty,views:5, sessions:1,days:[0,0,0,1,2,2,0].map(views => ({views,signups:0}))});
  assert.doesNotMatch(JSON.stringify(notes), /NaN|Infinity|%/);
});

test("daily averages exclude partial days and CSV exports only daily figures", () => {
  const days = [1,2,3,2,4,6,999].map((views,i)=>({day:"2026-11-0"+(i+1),views,sessions:0,signups:0,ratedGames:0}));
  assert.deepEqual(compareActivity(days,"views"),{size:3,before:2,recent:4,change:100});
  assert.equal(compareActivity(days,"sessions").change,null);
  assert.equal(compareActivity([],"views"),null);
  assert.equal(dailyFiguresCsv(days).split("\r\n").at(-1),"2026-11-07,999,0,0,0");
});
