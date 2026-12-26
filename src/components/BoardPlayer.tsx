import CountryFlag from "./CountryFlag";
import type {ReactNode} from "react";
import {useApp} from "../lib/context";
import {screenName} from "../lib/screenName";
import type {SavedGame} from "../lib/types";
export function TurnClock({running, label, time, speedrun = false}: {
  running: boolean; label: string; time: string; speedrun?: boolean;
}) {
  return <span className={`turn-clock${speedrun ? " speedrun-clock" : ""}${running ? " is-active" : ""}`}
    role="timer" aria-label={label}>
    {running && <svg className="running-clock-icon" width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12.5" fill="#fffaec" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 4v1.5 M24 14h-1.5 M14 24v-1.5 M4 14h1.5"
        stroke="#94704a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M9.5 11L14 14L19 8.5" stroke="#241c11" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="14" cy="14" r="1.7" fill="#241c11" />
    </svg>}
    <span className="clock-digits">{time}</span>
  </span>;
}

export function GameScore({result,side}:{result?:string;side:'w'|'b'}) {
 if(!result || result==='*')return null;
 const score=result==='1/2-1/2'?'½':result===(side==='w'?'1-0':'0-1')?'1':'0';
 return <span className={`board-player-score score-${score==='1'?'win':score==='0'?'loss':'draw'}`}>{score}</span>;
}
export default function BoardPlayer({name,country,rating,side,result,placement,clock}:{name:string;country?:string;rating?:number;side:'w'|'b';result?:string;placement:'top'|'bottom';clock?:ReactNode}) {
 return <div className={`board-player-label player-${placement}`} aria-label={`${side==='w'?'White':'Black'} player`}><GameScore result={result} side={side}/><b><CountryFlag country={country}/>{name}</b><span className={rating != null ? "board-rating" : undefined}>({rating ?? '—'})</span>{clock}</div>;
}

export function SavedBoardPlayer({game,side,placement,clock}:{game:SavedGame;side:'w'|'b';placement:'top'|'bottom';clock?:ReactNode}) {
 const {library}=useApp();const own=side===game.human;
 const name=(side==='w'?game.whiteName:game.blackName) || (own ? (game.origin==='archive'?'White':screenName(library.profile,'You')) : game.opponent || 'Computer');
 const rating=own ? game.humanRating ?? (game.origin==='archive'?undefined:library.localRating) : game.opponentRating ?? game.botRating;
 return <BoardPlayer country={game.origin==="archive" ? undefined : own ? library.profile.country : game.country} name={name} rating={rating} side={side} placement={placement} result={game.result} clock={clock}/>;
}
