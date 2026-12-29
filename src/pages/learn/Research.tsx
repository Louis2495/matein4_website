import { recentResult } from "../../lib/scoutResults";
import { useExploration } from "../../components/Exploration";
import { ResearchAnalysis } from "../../components/ResearchAnalysis";
import ScoutingReport from "../../components/ScoutingReport";
import {researchParser,cachedArchive,cacheArchive} from "../../lib/researchLoader";
import {researchSpeed, researchPlies, type GameStamp, type ResearchGame as PublicGame} from "../../lib/researchGames";
import ResearchLoadingAnimation from "../../components/ResearchLoadingAnimation";
import {screenName} from "../../lib/screenName";
import { isMatein4Game } from "../../lib/library";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  LoaderCircle,
} from "lucide-react";
import { useApp } from "../../lib/context";
import { useBackup } from "../../lib/accountBackup";
import { readPart, savedImport, saveImport, streamLichess, writePart } from "../../lib/importProgress";
import { initialFen, uid } from "../../lib/store";
import { useBarValue, useEngine, useSettledEvaluation, scoreLabel } from "../../lib/engine";
import { Board } from "../../components/Board";
import { Card, Button, IconButton } from "../../components/UI";

function localDay(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

function archiveMonth(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 7).replace("-", "/");
}

function loadedStatus(count: number) {
  return count + (count === 1 ? " game loaded" : " games loaded");
}

export default function Research() {
  const { library, tab } = useApp();
  const owner = useBackup()?.owner ?? "guest";
  const [resume] = useState(() => savedImport("research", owner));
  const [site, setSite] = useState(resume?.site ?? "Chess.com"),
    [username, setUsername] = useState(resume?.username ?? ""),
    [startDate, setStartDate] = useState(resume?.startDate ?? ""),
    [player, setPlayer] = useState<{site:string; name:string; searchId:string; country?:string}>(),
    [games, setGames] = useState<PublicGame[]>([]),
    [sourceOpen, setSourceOpen] = useState(true),
    [side, setSide] = useState(resume?.side ?? "w"),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const identity = player?.name ?? "";
  const loaded = !busy && games.length > 0 && status === loadedStatus(games.length);
  const [reportOpen,setReportOpen]=useState(false);
  useEffect(()=>{if(tab!=="research")setReportOpen(false)},[tab]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    if (resume) void load(resume.active ? resume : undefined);
    return () => {
      const current = controller.current;
      controller.current = null;
      current?.abort();
    };
  }, []);
  const history = useExploration(initialFen);
  const { line, path, cursor, seek } = history;
  const c = useMemo(() => {
    const board = new Chess();
    path.forEach(move => board.move(move));
    return board;
  }, [path]);
  function replay(moves: string[]) {
    history.replay(moves);
  }
  function play(move: string) {
    if (line[cursor] === move) seek(cursor + 1);
    else replay([...path, move]);
  }
  const back = () => seek(Math.max(0, cursor - 1));

  const terminal = useMemo(() => c.isCheckmate() ? "Checkmate" : c.isDraw() ? "Draw" : "", [c]);
  const showAnalysis = games.length > 0 && !busy && tab === "research";
  const engine = useEngine(c.fen(), tab === "research" && !busy && !reportOpen && !terminal, 2, 6);
  const evaluation = engine.lines[0];
  const score = terminal === "Checkmate" ? (c.turn()==="w" ? "0–1" : "1–0") : terminal ? "0.00" : scoreLabel(evaluation);
  const settled = useSettledEvaluation(c.fen(), engine.liveLine);
  const white = useBarValue(terminal === "Checkmate" ? (c.turn()==="w" ? -10000 : 10000)
    : terminal ? 0 : settled?.score, 0, player?.searchId);
  const matching = useMemo(
    () =>
      games.filter(
        (g) =>
          (g.color === "both" || g.color === side) &&
          path.every((m, i) => g.moves[i] === m),
      ),
    [games, path, side],
  );
  const branches = useMemo(() => {
    const map = new Map<
      string,
      {
        move: string;
        san: string;
        count: number;
        white: number;
        draw: number;
        black: number;
      }
    >();
    for (const g of matching) {
      const move = g.moves[path.length];
      if (!move) continue;
      let current = map.get(move);
      if (!current) {
        // A damaged local record or a stale archive must not break the explorer.
        try {
          const san = new Chess(c.fen()).move(move).san;
          current = { move, san, count: 0, white: 0, draw: 0, black: 0 };
          map.set(move, current);
        } catch { continue; }
      }
      current.count++;
      if (g.result === "1-0") current.white++;
      if (g.result === "0-1") current.black++;
      if (g.result === "1/2-1/2") current.draw++;
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [matching, path]);
  const continuation = line[cursor] ?? branches[0]?.move;
  const forward = () => { if (continuation) play(continuation); };
  async function load(previous?: typeof resume) {
    if (!username.trim()) return;
    const until = previous?.started ?? Date.now();
    // Interpret the calendar day in the visitor's time zone, including DST.
    const since = startDate ? new Date(startDate + "T00:00:00").getTime() : undefined;
    if (since !== undefined && (!Number.isFinite(since) || since > until)) {
      setError("Choose today or an earlier date.");
      return;
    }
    const inRange = (time: number) => since === undefined || (time >= since && time <= until);
    // Keep the last loaded player available if a replacement lookup fails.
    const prior = previous ? undefined : savedImport("research", owner);
    let stopped = false, failed = false;
    const job = {id: previous?.id ?? uid(), started: until, site, username, startDate, side, active: true};
    saveImport("research", owner, job);
    setBusy(true);
    setError("");
    setStatus(loadedStatus(0));
    const ctrl = new AbortController();
    controller.current = ctrl;
    const name = username.trim();
    const target = {site, name, searchId:job.id, country:undefined as string | undefined};
    const searchKey = JSON.stringify(["research-v1", owner, site, name.toLowerCase(), since]);
    // Keep archive order even when two months finish out of order.
    const batches: PublicGame[][] = [];
    let count = 0, published = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function publish() {
      clearTimeout(timer);
      timer = undefined;
      if (controller.current !== ctrl || published === count) return;
      if (!published) {
        setPlayer(target);
        history.newPosition();
      }
      published = count;
      setGames(batches.flat());
      setStatus(loadedStatus(count));
    }
    function append(batch: PublicGame[], index = batches.length) {
      if (!batch.length || ctrl.signal.aborted) return;
      if (batches[index]) batches[index].push(...batch);
      else batches[index] = batch;
      count += batch.length;
      // Show the first moves immediately, then coalesce rapid stream updates.
      if (!published) publish();
      else timer ??= setTimeout(publish, 250);
    }
    let parser:ReturnType<typeof researchParser>|undefined;
    const parse=(pgns:string[], stamps:GameStamp[]) => (parser??=researchParser(ctrl.signal)).parse(pgns,name,stamps);
    let retryAt=0;
    const pause=(ms:number)=>new Promise<void>((resolve,reject)=>{
      if(ctrl.signal.aborted){reject(new DOMException('Canceled','AbortError'));return;}
      const abort=()=>{clearTimeout(timer);reject(new DOMException('Canceled','AbortError'));};
      const timer=setTimeout(()=>{ctrl.signal.removeEventListener('abort',abort);resolve();},ms);
      ctrl.signal.addEventListener('abort',abort,{once:true});
    });
    async function json(url:string){
      for(let attempt=0;attempt<2;attempt++){
        if(retryAt>Date.now())await pause(retryAt-Date.now());
        const response=await fetch(url,{signal:ctrl.signal});
        if(response.status===429&&attempt===0){
          const header=response.headers.get('Retry-After');
          const wait=header?(Number.isFinite(Number(header))?Number(header)*1000:Date.parse(header)-Date.now()):1000;
          retryAt=Date.now()+Math.max(1000,Number.isFinite(wait)?wait:1000);continue;
        }
        if(!response.ok)throw new Error(response.status===429?'Rate limit reached. Retry later.':`Service returned HTTP ${response.status}.`);
        return response.json();
      }
    }
    try {
      const savedSearch = await recentResult<{id:string; games:PublicGame[]}>(searchKey, "games");
      ctrl.signal.throwIfAborted();
      if (savedSearch) {
        target.searchId = savedSearch.id;
        target.country = await readPart<string>(savedSearch.id, "country");
        ctrl.signal.throwIfAborted();
        append(savedSearch.games);
      } else if (site === "Matein4") {
        if (name.toLowerCase() !== screenName(library.profile).toLowerCase())
          throw Error("No games saved on Matein4 for that username.");
        const records =
          library.activeGame &&
          !library.games.some((g) => g.id === library.activeGame?.id)
            ? [...library.games, library.activeGame]
            : library.games;
        async function appendLocal(batch: PublicGame[]) {
          if (!batch.length) return;
          parser ??= researchParser(ctrl.signal);
          append(await parser.parse([], name, undefined, batch));
        }
        let local: PublicGame[] = [];
        for (const g of records.filter(
          (g) =>
            inRange(g.created) && isMatein4Game(g) &&
            ["chess", "blind", "blindtext"].includes(g.variant),
        )) {
          if (local.length === 100) {
            await appendLocal(local);
            local = [];
            await pause(0);
          }
          if (g.initial !== initialFen || !g.moves?.length) continue;
          const moves = g.moves.slice(0, researchPlies);
          local.push({moves, speed:researchSpeed(g.timeControl, true), result:g.result, color:g.human});
        }
        await appendLocal(local);
      } else if (site === "Chess.com") {
        const archives = await readPart<{archives:string[]}>(job.id, "archives") ?? await json(
          `https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`,
        );
        await writePart(job.id, "archives", archives);
        const firstMonth = since === undefined ? "" : archiveMonth(since);
        const currentMonth = archiveMonth(until);
        const urls = (archives.archives as string[]).filter(url => {
          const month = url.slice(-7);
          return !firstMonth || (month >= firstMonth && month <= currentMonth);
        });
        let next=0;
        await Promise.all(Array.from({length:Math.min(2,urls.length)},async()=>{
          while(!ctrl.signal.aborted){
            const index=next++;if(index>=urls.length)return;
            const url = urls[index];
            const current = url.endsWith(currentMonth);
            const cutoff = firstMonth && url.endsWith(firstMonth) ? since : undefined;
            // Refresh the live month and fetch a final copy after rollover.
            // Keep partial date ranges separate from complete monthly archives.
            const key = JSON.stringify(["chess-v6",name.toLowerCase(),url,cutoff,current]);
            const saved = await cachedArchive(key);
            const cached = current ? await readPart<PublicGame[]>(job.id,url) : saved;
            ctrl.signal.throwIfAborted();
            if (cached) {
              append(cached, index);
              continue;
            }
            const archive = await json(url);
            const records: {url?: string; uuid?: string; rules?: string; time_class?: string; pgn?: string; end_time: number}[] = archive.games || [];
            const known = new Map(saved?.filter(g => g.sourceId).map(g => [g.sourceId,g]));
            const month: PublicGame[] = [];
            const pgns: string[] = [], stamps: GameStamp[] = [];
            for (const g of records) {
              if ((g.rules && g.rules !== "chess") || !inRange(g.end_time * 1000)) continue;
              const sourceId = g.uuid || g.url;
              const priorGame = sourceId && known.get(sourceId);
              if (priorGame && priorGame.result !== "*") {
                month.push(priorGame);
                continue;
              }
              pgns.push(g.time_class && /^[a-z]+$/.test(g.time_class)
                ? `[Speed "${g.time_class}"]\n${g.pgn || ""}` : g.pgn || "");
              stamps.push({sourceId});
            }
            append(month.slice(), index);
            for (let start = 0; start < pgns.length; start += 100) {
              const chunk = await parse(pgns.slice(start, start + 100),stamps.slice(start,start + 100));
              month.push(...chunk);
              append(chunk, index);
            }
            ctrl.signal.throwIfAborted();
            await cacheArchive(key, month);
            if (current) await writePart(job.id,url,month);
          }
        }));
      } else {
        type Player = {user?: {name?: string; id?: string}};
        type Game = { speed?: string; id?: string; createdAt?: number; variant: string; initialFen?: string; moves: string;
          winner?:string; status:string; players?:{white?:Player;black?:Player} };
        // Re-request the newest day to include games finishing late. IDs
        // disambiguate simultaneous games and overlaps with a resumed stream.
        const key = JSON.stringify(["lichess-v1",name.toLowerCase(),since]);
        const saved = await cachedArchive(key) ?? [];
        const known = new Set<string>();
        let newest = 0;
        for (const game of saved) {
          known.add(game.sourceId!);
          newest = Math.max(newest,game.createdAt!);
        }
        const lower = newest ? Math.max(since ?? 0, newest - 86400000) : since;
        append(saved);
        const restore = (games: PublicGame[]) => append(games.filter(game => {
          if (!game.sourceId) return true;
          if (known.has(game.sourceId)) return false;
          known.add(game.sourceId);
          return true;
        }));
        await streamLichess<Game,PublicGame>(job.id, async cursor => {
          const upper = cursor ?? (since === undefined ? undefined : until);
          const r = await fetch(
            `https://lichess.org/api/games/user/${encodeURIComponent(name)}?moves=true&clocks=false&evals=false&opening=false` +
              (lower === undefined ? "" : `&since=${lower}`) + (upper ? `&until=${upper}` : ""),
            { signal: ctrl.signal, headers: { Accept: "application/x-ndjson" } },
          );
          if (!r.ok) throw new Error(`Lichess returned HTTP ${r.status}.`);
          return r;
        }, async rows => {
          const pgns:string[]=[], stamps:GameStamp[]=[];
          for(const g of rows){
            if (g.id && known.has(g.id)) continue;
            if(g.variant!=='standard'||!g.moves||!inRange(g.createdAt ?? 0))continue;
            if(g.initialFen && g.initialFen!=='startpos' && g.initialFen!==initialFen)continue;
            const white=g.players?.white?.user?.name||g.players?.white?.user?.id||'';
            const black=g.players?.black?.user?.name||g.players?.black?.user?.id||'';
            const result=g.winner==='white'?'1-0':g.winner==='black'?'0-1':['draw','stalemate','timeout','outoftime','insufficientMaterialClaim'].includes(g.status)?'1/2-1/2':'*';
            const escape=(value:string)=>value.replace(/\\/g,'\\\\').replace(/"/g,'\\"');
            stamps.push({sourceId:g.id, createdAt:g.createdAt});
            pgns.push(`[Speed "${escape(g.speed || '')}"]\n[White "${escape(white)}"]\n[Black "${escape(black)}"]\n[Result "${result}"]\n\n${g.moves} ${result}`);
          }
          const parsed: PublicGame[] = [];
          for (let start = 0; start < pgns.length; start += 100) {
            const chunk = await parse(pgns.slice(start, start + 100),stamps.slice(start,start + 100));
            parsed.push(...chunk);
            restore(chunk);
          }
          return parsed;
        }, restore, ctrl.signal);
        ctrl.signal.throwIfAborted();
        if (count > saved.length) {
          const complete = batches.flat();
          // Never advance the snapshot from partial, unidentified or ongoing games.
          if (complete.every(g => g.sourceId && g.createdAt && g.result !== "*"))
            await cacheArchive(key, complete);
        }
      }
      if (controller.current !== ctrl) return;
      ctrl.signal.throwIfAborted();
      if (!savedSearch) {
        await writePart(searchKey, "games", {id:job.id, games:batches.flat()});
        ctrl.signal.throwIfAborted();
      }
      if (!count) {
        setGames([]);
        setPlayer(target);
        history.newPosition();
      }
      if (count) setSourceOpen(false);
      if (!savedSearch && count && site !== "Matein4") {
        const chesscom = site === "Chess.com";
        const endpoint = chesscom ? "https://api.chess.com/pub/player/" : "https://lichess.org/api/user/";
        void fetch(endpoint + encodeURIComponent(name), {credentials:"omit",signal:ctrl.signal})
          .then(response => response.ok ? response.json() : null)
          .then(profile => {
            const country = chesscom ? profile?.country?.split("/").pop() : profile?.profile?.flag;
            if (typeof country === "string") {
              void writePart(job.id, "country", country);
              setPlayer(current => current === target ? {...target,country} : current);
            }
          }).catch(()=>{ /* Public profiles may omit the flag. */ });
      }
    } catch (e) {
      if (controller.current !== ctrl) return;
      if (ctrl.signal.aborted) {
        publish();
        stopped = true;
        setStatus("Stopped · " + loadedStatus(count));
      } else {
        failed = true;
        ctrl.abort();
        if (!count) setStatus(games.length ? loadedStatus(games.length) : "");
        setError(`${(e as Error).message}${site === "Matein4" ? "" : " Public access or browser CORS may be unavailable. Try again later."}`);
      }
    } finally {
      parser?.close();
      clearTimeout(timer);
      if (controller.current === ctrl) {
        publish();
        if (count) setSide(current => batches.some(batch => batch.some(g => g.color === current || g.color === "both"))
          ? current : batches.find(batch => batch?.length)![0].color);
        const completed = { ...job, active:false };
        saveImport("research", owner, stopped ? undefined : failed && !count ? prior : completed);
        setBusy(false);
        controller.current = null;
      }
    }
  }
  const boardPlayers = player && games.length ? {
    playerCountries: { [side]: player.site === "Matein4" ? library.profile.country : player.country },
    playerNames: {
      w: side === "w" ? player.name : "Opponents",
      b: side === "b" ? player.name : "Opponents",
    },
  } : undefined;
  return (
    <>
      <div className={`chess-layout research-layout ${games.length ? "research-loaded" : ""}`}>
        <div className="board-column">
          <div className="board-with-eval research-board-with-eval">
            <div className="eval-meter" role="img" aria-label={`Evaluation ${score}`}>
              <div style={{height:`${50 + Math.tanh(white / 450) * 46}%`}}/>
            </div>
          <Board
            moveNavigation
            fen={c.fen()}
            {...boardPlayers}
            guides={branches.slice().reverse().map((b) => {
              // Draw frequent moves last so overlapping arrows stay legible.
              const frequency = b.count / branches[0].count;
              return {
                from: b.move.slice(0, 2),
                to: b.move.slice(2, 4),
                color: `hsl(${188 + 28 * frequency} 95% ${79 - 35 * frequency}%)`,
                opacity: 0.22 + 0.78 * frequency,
              };
            })}
            onMove={(from, to, promotion) => {
              try {
                const m = new Chess(c.fen()).move({
                  from,
                  to,
                  promotion: promotion || "q",
                });
                play(m.from + m.to + (m.promotion || ""));
              } catch {}
            }}
          />
          </div>
          <div className="board-navigation">
            <IconButton
              label="Back"
              disabled={!path.length}
              onClick={back}
            >
              <ChevronLeft size={26} />
            </IconButton>
            <IconButton
              label="Reset"
              disabled={!cursor}
              onClick={() => replay([])}
            >
              <RotateCcw size={26} />
            </IconButton>
            <IconButton
              label="Forward" disabled={!continuation}
              title={line[cursor] || !continuation ? "Forward" : "Most played move · " + branches[0].san} onClick={forward}
            >
              <ChevronRight size={26} />
            </IconButton>
          </div>
        </div>
        <div className="side-panels research-panels">
      <div className={`research-form${busy ? " is-loading" : ""}`}>
      <Card className="research-source-card">
        <button type="button" className="research-source-toggle" aria-expanded={sourceOpen}
          aria-label="Source" aria-describedby={identity ? "research-player" : undefined}
          aria-controls="research-fields" onClick={() => setSourceOpen(!sourceOpen)}>
          <span id="research-player" title={identity || "Source"}>{identity || "Source"}</span> <ChevronDown size={16}/>
        </button>
        <div id="research-fields" className="research-fields" hidden={!sourceOpen}>
          <div className="research-source field">
            <div className="segmented-control" role="group" aria-label="Source">
              {["Matein4", "Chess.com", "Lichess"].map((value) => (
                <button
                  key={value}
                  aria-pressed={site === value}
                  onClick={() => {
                    setSite(value);
                    if (value === "Matein4")
                      setUsername(screenName(library.profile));
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <div className="research-username field"><span>Public username</span>
            <input aria-label="Public username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              maxLength={50}
            />
          </div>
          <div className="research-date field">
            <span>
              <label htmlFor="research-start">Starting from</label>
              {!startDate && <span id="research-all-time">All time</span>}
              {startDate && !busy && (
                <button type="button" onClick={() => setStartDate("")}>Clear</button>
              )}
            </span>
            <input id="research-start" type="date" value={startDate}
              aria-describedby={startDate ? undefined : "research-all-time"}
              max={localDay(new Date())} disabled={busy}
              onChange={e => setStartDate(e.target.value)} />
          </div>
          <div className="research-color field">
            <span>Color</span>
            <div
              className="segmented-control"
              role="group"
              aria-label="Player’s color"
            >
              {[
                ["w", "White"],
                ["b", "Black"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={side === value}
                  onClick={() => setSide(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Button
            disabled={busy || !username.trim()}
            onClick={() => void load()}
          >
            <Search size={16} />
            Load games
          </Button>
        </div>

        {busy && <ResearchLoadingAnimation/>}

        {status && !loaded && (
          <p role="status" className="feedback research-loading">
            {busy && (
              <LoaderCircle
                className="spin"
                size={16}
                aria-label="Loading games"
              />
            )}
            {status}
            {busy && (
              <Button className="secondary" onClick={() => { saveImport("research", owner); controller.current?.abort(); }}>
                Stop
              </Button>
            )}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </Card>
        {loaded && <span role="status" className="sr-only research-loading">{status}</span>}
        {showAnalysis && <ScoutingReport searchId={player?.searchId} boardPlayers={boardPlayers} games={games} identity={identity} side={side} setSide={setSide} open={reportOpen} setOpen={setReportOpen} replay={replay}/>}
        {showAnalysis && <ResearchAnalysis fen={c.fen()} lines={engine.lines} score={score}
          status={terminal || engine.error} history={history}
          play={play} forward={forward} />}
      </div>
        {games.length > 0 && <Card className="research-results">
          <div className="card-heading">
            <h2>Moves</h2>
            <span className="pill">{matching.length} {matching.length === 1 ? "game" : "games"}</span>
          </div>
          <div className="research-branches">
            {branches.map((b) => (
              <button
                key={b.move}
                onClick={() => play(b.move)}
              >
                <b>{b.san}</b>
                <div>
                  <span>
                    {b.count} {b.count === 1 ? "game" : "games"} ·{" "}
                    {Math.round((b.count / Math.max(1, matching.length)) * 100)}
                    %
                  </span>
                  <div className="result-bar">
                    <i style={{ width: `${(b.white / b.count) * 100}%` }} />
                    <i style={{ width: `${(b.draw / b.count) * 100}%` }} />
                    <i style={{ width: `${(b.black / b.count) * 100}%` }} />
                  </div>
                  <small>
                    White {b.white} · Draw {b.draw} · Black {b.black}
                  </small>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
            {!branches.length && games.length > 0 && (
              <p className="muted">No continuations at this position.</p>
            )}
          </div>
        </Card>}
        </div>
      </div>
    </>
  );
}
