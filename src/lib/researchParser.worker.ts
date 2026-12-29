import {parseResearchPGN,type GameStamp} from './researchGames';
self.onmessage=({data}:{data:{id:number;pgns:string[];username:string;stamps?:GameStamp[]}})=>{
 const games = [];
 for (const [index,pgn] of data.pgns.entries()) {
   const game = parseResearchPGN(pgn, data.username);
   if (!game) continue;
   const { moves, positions, color, result, speed } = game;
   games.push({ moves, positions, color, result, speed, ...data.stamps?.[index] });
 }
 self.postMessage({id:data.id,games});
};
