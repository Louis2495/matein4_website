import {Chess} from 'chess.js';
export const researchPlies = 60;
export type GameStamp = {sourceId?: string; createdAt?: number};
export type ResearchGame=GameStamp & {speed?:string;positions?:string[];lastPosition?:string;moves:string[];result:string;color:string};
export function indexResearchGame(game: ResearchGame) {
  const board = new Chess();
  const positions = game.moves.map(move => {
    const hash = board.hash();
    const m = board.move(move);
    if (m.from === m.to) throw Error("Invalid move");
    return hash;
  });
  return {...game, positions, lastPosition:board.hash()};
}
// PGN clocks are in seconds. Saved clock labels use minutes, e.g. 3|2.
export function researchSpeed(clock = "", local = false) {
 const value = clock.trim().toLowerCase();
 if (["bullet", "blitz", "rapid"].includes(value)) return value;
 const match = /^(\d+)(?:([+:|])(\d+))?$/.exec(value);
 if (!match) return undefined;
 const base = Number(match[1]);
 const minutes = local && match[2] !== ":" && base < 60;
 const seconds = base * (minutes ? 60 : 1) + 40 * Number(match[3] || 0);
 if (!seconds || seconds >= 1800) return undefined;
 return seconds < 180 ? "bullet" : seconds < 600 ? "blitz" : "rapid";
}
const initial='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Research explores the first 30 full moves. Keep the original PGN for export,
// but never replay the rest of a long game just to build its opening prefix.
export function parseResearchPGN(pgn:string,username=''):(ResearchGame & {pgn:string})|null {
 try{
  const headers:Record<string,string>={};
  const body=pgn.replace(/^\s*\[(\w+)\s+"((?:\\.|[^"\\])*)"\]\s*$/gm,(_,key,value)=>{headers[key]=value.replace(/\\([\\"])/g,'$1');return '';});
  if(headers.Variant&&!['standard','chess'].includes(headers.Variant.toLowerCase()))return null;
  if(headers.FEN&&headers.FEN!==initial)return null;
  const player=username.trim().toLowerCase();
  const white=headers.White?.trim().toLowerCase(), black=headers.Black?.trim().toLowerCase();
  if(player && white && black && white!==player && black!==player)return null;
  const hasResult = ["1-0","0-1","1/2-1/2"].includes(headers.Result);
  const board=new Chess(),moves:string[]=[],positions:string[]=[];let token='',comment=false,lineComment=false,variation=0,result=headers.Result||'*',finished=false;
  const consume=()=>{
   const san=token.replace(/^\d+\.(?:\.\.)?/,'').replace(/\$\d+/g,'').replace(/[!?]+$/,'');token='';
   if(!san||/^\.+$/.test(san)||san==='e.p.')return;
   if(['1-0','0-1','1/2-1/2','*'].includes(san)){if(!hasResult)result=san;finished=true;return;}
   // A headerless game can end well after the stored opening. Read its
   // result without replaying or storing any additional moves.
   if(moves.length>=researchPlies)return;
   positions.push(board.hash());
   const m=board.move(san);
   if(m.from===m.to)throw Error("Null moves are not playable");
   moves.push(m.from+m.to+(m.promotion||''));
  };
  for(let i=0;i<=body.length&&!finished&&(!hasResult||moves.length<researchPlies);i++){
   const ch=body[i]||' ';
   if(lineComment){if(ch==='\n')lineComment=false;continue;}
   if(comment){if(ch==='}')comment=false;continue;}
   if(ch==='{'){consume();comment=true;continue;}
   if(ch===';'||(ch==='%'&&(i===0||body[i-1]==='\n'))){consume();lineComment=true;continue;}
   if(ch==='('){consume();variation++;continue;}
   if(ch===')'){variation=Math.max(0,variation-1);continue;}
   if(variation)continue;
   if(/\s/.test(ch))consume();else token+=ch;
  }
  return moves.length?{moves,positions,lastPosition:board.hash(),result,speed:headers.Speed || researchSpeed(headers.TimeControl),color:player ? (white===player || (!white && black && black!==player) ? 'w' : 'b') : 'both',pgn}:null;
 }catch{return null;}
}
