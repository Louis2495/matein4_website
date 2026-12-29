import {indexResearchGame,parseResearchPGN,type ResearchGame,type GameStamp} from './researchGames';
self.onmessage=({data}:{data:{id:number;pgns:string[];username:string;stamps?:GameStamp[];local?:ResearchGame[]}})=>{
 const games = [];
 for (const game of data.local ?? []) {
   try {
     games.push(indexResearchGame(game));
   } catch { /* Skip invalid saved games. */ }
 }
 for (const [index,pgn] of data.pgns.entries()) {
   const game = parseResearchPGN(pgn, data.username);
   if (!game) continue;
   const { moves, positions, lastPosition, color, result, speed } = game;
   games.push({ moves, positions, lastPosition, color, result, speed, ...data.stamps?.[index] });
 }
 self.postMessage({id:data.id,games});
};
