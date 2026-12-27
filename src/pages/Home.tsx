import { DailyStreak } from "../components/DailyStreak";
import { useSignupWelcome } from "../lib/online";
import { useBackup } from "../lib/accountBackup";
import CountryFlag from "../components/CountryFlag";
import {SavedBoardPlayer} from "../components/BoardPlayer";
import {createPortal} from "react-dom";
import {screenName} from "../lib/screenName";
import { variantList } from "../lib/variants";
import { duration } from "../lib/speedrun";
import DailyMeme from "../components/DailyMeme";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronRight, Dices, RotateCcw } from "lucide-react";
import { useApp } from "../lib/context";
import { useData, useToday, today, emptyLibrary, base } from "../lib/store";
import type { PuzzleData, SavedGame } from "../lib/types";
import { Chess } from "chess.js";
import { Board } from "../components/Board";
import { Button } from "../components/UI";
import { isStudy } from "../lib/library";
const multiplayerVariants = { vote: "Vote Chess", team: "Team Chess", throne: "Throne" };

function variantShortcut(id: string) {
  if (Object.hasOwn(multiplayerVariants, id)) return multiplayerVariants[id as keyof typeof multiplayerVariants];
  if (id === "speedrun") return "Speedrun";
  return variantList.find(variant => variant.id === id && id !== "chess")?.name;
}

export function dailyPuzzle(puzzles: PuzzleData[]) {
  const choices = puzzles
    .filter((p) => p.sourceRating >= 1000 && p.sourceRating <= 2200)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!choices.length) return puzzles[0];
  let hash = 14695981039346656037n;
  for (const b of new TextEncoder().encode(today()))
    hash = BigInt.asUintN(64, (hash ^ BigInt(b)) * 1099511628211n);
  return choices[Number(hash % BigInt(choices.length))];
}
export default function HomePage() {
  const { library, navigate, appearance } = useApp();
  const { data } = useData<PuzzleData[]>("puzzles");
  const date = useToday();
  const fen = useMemo(() => {
    if (!data?.length) return "";
    const puzzle = dailyPuzzle(data);
    const c = new Chess(puzzle.fen);
    c.move(puzzle.moves[0]);
    return c.fen();
  }, [data, date]);
  const daily = !!library.progress.daily?.[date]?.completed;
  const resumable = library.activeGame?.result === "*";
  const name = screenName(library.profile, "");
  const owner = useBackup()?.owner;
  const signupName = useSignupWelcome(owner);
  const welcome = signupName ? `Welcome, ${signupName}!` : name && name !== emptyLibrary.profile.name ? `Welcome back, ${name}!` : "Welcome to Matein4";
  const games = useMemo(() => library.games
    .filter(game => !isStudy(game) && game.folder !== "Studies")
    .sort((a, b) => b.created - a.created), [library.games]);
  const recent = games.slice(0, 3);
  const lastPlayed = useMemo(() => {
    if (library.lastPlayedVariant) return library.lastPlayedVariant;
    function shortcut(game: SavedGame) {
      if (game.origin === "archive" || isStudy(game) || !(game.moves.length || game.partner?.moves.length)) return;
      const online = game.id.startsWith("online-");
      const mode = online && game.variant === "chess"
        ? Object.entries(multiplayerVariants).find(([, variant]) => variant === game.title)?.[0]
        : undefined;
      const id = game.speedrun ? "speedrun" : mode ?? game.variant;
      if (id !== "vote" && variantShortcut(id)) return { id, online };
    }
    const active = library.activeGame;
    const current = active && shortcut(active);
    for (const game of games) {
      if (current && active.created > game.created) return current;
      const candidate = shortcut(game);
      if (candidate) return candidate;
    }
    return current;
  }, [games, library.activeGame, library.lastPlayedVariant]);
  const recentVariant = lastPlayed && lastPlayed.id !== "vote" ? variantShortcut(lastPlayed.id) : undefined;
  const appStoreUrl = import.meta.env.VITE_APP_STORE_URL?.trim();
  const showMemes = appearance.showMemes && !("Matein4Native" in window);
  return (
    <div className="chess-home">
      <div className="home-intro">
        <div className="home-choices">
          <section className="home-start" aria-label="New game">
            <h1>{welcome}</h1>
            <div className="home-actions">
              <Button onClick={() => navigate("play")}>New game</Button>
              {resumable && (
                <Button className="secondary" onClick={() => navigate(library.activeGame?.variant !== "chess" || library.activeGame?.speedrun ? "variants" : "play", "resume")}>
                  <RotateCcw size={17}/> Resume saved game
                </Button>
              )}
            </div>
          </section>
          <div className="home-links">
            {lastPlayed && recentVariant && (
              <button onClick={() => navigate("variants", `choose/${lastPlayed.online ? "online/" : ""}${lastPlayed.id}`)}>
                <Dices/>{recentVariant}<ChevronRight/>
              </button>
            )}
          </div>
        </div>
        <section
          className={`daily-position${daily ? " is-completed" : ""}`}
          aria-labelledby="daily-title"
          role="link"
          tabIndex={0}
          onClick={() => navigate("puzzles", "daily")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              navigate("puzzles", "daily");
            }
          }}
        >
          <div className="home-line">
            <h2 id="daily-title">Daily puzzle</h2>
            <DailyStreak date={date} />
          </div>
          <div className="daily-board-preview" inert>
            {fen && <Board fen={fen} flipped={fen.split(" ")[1] === "b"} disabled compact />}
          </div>
        </section>
      </div>
      {recent.length > 0 && (
        <section className="game-history home-recent" aria-labelledby="recent-games-title">
          <div className="home-line">
            <h2 id="recent-games-title">Recent games</h2>
            <button className="text-link" onClick={() => navigate("library")}>
              View all
              <ArrowRight size={14} />
            </button>
          </div>
          <ol className="home-recent-list">{recent.map((g) => (
            <RecentGame key={g.id} game={g} open={() => navigate("library", g.id)} />
          ))}</ol>
        </section>
      )}
      {showMemes && <div className="home-more"><DailyMeme/></div>}
      <nav className="home-resources" aria-label="Chess resources">
        <a href={base+"openings/"}>Chess opening guides</a>
        <a href={base+"tactics/"}>Puzzles by theme</a>
        <a href={base+"puzzles/eval/"}>Guess the eval</a>
        <a href={base+"learn/endgames/"}>Endgame lessons</a>
        <a href={base+"learn/trivia/"}>Chess trivia</a>
      </nav>
      {appStoreUrl && <footer><a className="text-link" href={appStoreUrl}>Get Matein4 on the App Store <ArrowRight size={14}/></a></footer>}
    </div>
  );
}

function RecentGame({ game: g, open }: { game: SavedGame; open: () => void }) {
  const {library}=useApp();
  const [preview, setPreview] = useState<number | null>(null);
  const scrubberRef=useRef<HTMLDivElement>(null);
  const positions = g.positions.length ? g.positions : [g.initial];
  const result = g.result === "*" ? "unfinished" : g.result === "1/2-1/2" ? "draw" :
    (g.result === "1-0") === (g.human === "w") ? "win" : "loss";
  const outcome = {win: "Win", loss: "Loss", draw: "Draw", unfinished: "Unfinished"}[result];
  const opponent = screenName({name: g.opponent}, g.opponent || g.origin === "archive" ? "Opponent" : "Computer");
  const yourRating = g.humanRating ?? (g.origin === "archive" ? undefined : library.localRating);
  const scores = g.result === "1-0" ? ["1", "0"] : g.result === "0-1" ? ["0", "1"]
    : g.result === "1/2-1/2" ? ["½", "½"] : ["—", "—"];
  const moves = Math.ceil(g.moves.length / 2);
  const playedAt = new Date(g.created);
  const variant = g.speedrun ? "Speedrun" : variantList.find(v => v.id === g.variant)?.name || g.title;
  return <li className={`recent-game-entry result-${result}`}>
    <button className="recent-game-row" onClick={open}>
      <span className="recent-heading">
        <span className="recent-result">{outcome}</span>
        <span className="recent-format">{variant}{g.timeControl && ` · ${g.timeControl}`}</span>
        <ChevronRight size={17} aria-hidden="true" />
      </span>
      <span className="recent-players">
        {(["w", "b"] as const).map((side, i) => {
          const yours = side === g.human;
          const name = (side === "w" ? g.whiteName : g.blackName) ||
            (yours ? screenName(library.profile, "You") : opponent);
          const rating = yours ? yourRating : g.opponentRating ?? g.botRating;
          return <span className="recent-player" key={side}>
            <span className={`recent-color-chip ${side === "w" ? "white" : "black"}`}
              role="img" aria-label={side === "w" ? "White" : "Black"} />
            <span className="recent-identity">
              <span className="recent-player-name" title={name}>{name}</span>
              {g.origin !== "archive" && <CountryFlag country={yours ? library.profile.country : g.country}/> }
              {rating != null && <span className="recent-rating"> ({rating})</span>}
            </span>
            <span className="recent-player-score">{scores[i]}</span>
          </span>;
        })}
      </span>
      <span className="recent-meta">
        <span>{moves} {moves === 1 ? "move" : "moves"}{g.speedrun && ` · ${duration(g.speedrun.elapsedMs)}`}</span>
        <time dateTime={playedAt.toISOString()}>
          <span>{playedAt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}</span>
          <span>{playedAt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
        </time>
      </span>
    </button>
    <div ref={scrubberRef} className="recent-game-scrubber" onPointerLeave={() => setPreview(null)}>
      <input type="range" min={0} max={positions.length - 1} value={preview ?? 0}
        aria-label={`Preview ${g.title}`} onChange={e => setPreview(Number(e.target.value))}
        onFocus={() => setPreview(0)} onBlur={() => setPreview(null)}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect();
          setPreview(Math.max(0, Math.min(positions.length - 1, Math.round((e.clientX-r.left)/r.width*(positions.length-1))))); }} />
      {preview !== null && <RecentGamePreview game={g} anchor={scrubberRef.current} fen={positions[preview] || g.initial} flipped={g.human === "b"}/>}
    </div>
  </li>;
}

function RecentGamePreview({game,anchor,fen,flipped}:{game:SavedGame;anchor:HTMLElement|null;fen:string;flipped:boolean}) {
 const ref=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState({left:0,top:0});
 useLayoutEffect(()=>{
  const popup=ref.current;if(!anchor||!popup)return;
  const place=()=>{
   const bar = anchor.getBoundingClientRect();
   const above = bar.top, below = innerHeight - bar.bottom;
   // The board is square. Reserve the remaining height for player labels and material.
   const extra = popup.offsetHeight - popup.offsetWidth;
   popup.style.maxWidth = Math.max(0, Math.max(above, below) - extra - 20) + "px";
   const { width, height } = popup.getBoundingClientRect();
   setPosition({
     left: Math.max(8, Math.min(document.documentElement.clientWidth - width - 8, bar.right - width)),
     top: above >= below ? bar.top - height - 12 : bar.bottom + 12,
   });
  };
  const observer=new ResizeObserver(place);observer.observe(popup);place();
  window.addEventListener('scroll',place,true);window.addEventListener('resize',place);
  return()=>{observer.disconnect();window.removeEventListener('scroll',place,true);window.removeEventListener('resize',place);};
 },[anchor]);
 return createPortal(<div ref={ref} className="recent-game-preview" style={{position:'fixed',left:position.left,top:position.top,bottom:'auto',right:'auto',zIndex:1000}} aria-live="off"><SavedBoardPlayer game={game} side={flipped?'w':'b'} placement="top"/><Board fen={fen} flipped={flipped} disabled compact/><SavedBoardPlayer game={game} side={flipped?'b':'w'} placement="bottom"/></div>,document.querySelector('.app') || document.body);
}
