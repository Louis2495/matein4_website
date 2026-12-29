import {parseResearchPGN} from './researchGames';
self.onmessage=({data}:{data:{id:number;pgns:string[];username:string}})=>{
 const games = [];
 for (const pgn of data.pgns) {
   const game = parseResearchPGN(pgn, data.username);
   if (!game) continue;
   const { moves, positions, color, result, speed } = game;
   games.push({ moves, positions, color, result, speed });
 }
 self.postMessage({id:data.id,games});
};
