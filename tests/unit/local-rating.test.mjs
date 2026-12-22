import { test } from "node:test";
import assert from "node:assert/strict";
import { localRatingUpdate, ratedGameCount } from "../../src/lib/localRating.ts";
const game = { rated: true, human: "b", result: "0-1", variant: "chess", botRating: 1500 };
const library = { localRating: 1500, games: [] };
test("new players calibrate faster and results account for side and opponent", () => {
  for (const [games, gain] of [[0,100],[4,100],[5,50],[10,30],[20,16]]) {
    const l = {...library, localRatedGames: games};
    assert.deepEqual(localRatingUpdate(l,game),{localRating:1500+gain,localRatedGames:games+1});
    assert.equal(localRatingUpdate(l,{...game,human:"w"}).localRating,1500-gain);
  }
  assert.equal(localRatingUpdate(library,{...game,result:"1/2-1/2"}).localRating,1500);
  assert.ok(localRatingUpdate(library,{...game,botRating:1800}).localRating > 1600);
  assert.ok(localRatingUpdate(library,{...game,botRating:1200}).localRating < 1600);
});
test("only finished rated computer games count towards placement", () => {
  const others = [{...game, rated:false}, {...game,result:"*"}, {...game,variant:"atomic"}];
  for (const g of others) assert.deepEqual(localRatingUpdate(library,g), {});
  assert.equal(ratedGameCount({games:[game,...others,{...game,origin:"archive"}]}),1);
});
