import { Chess, DEFAULT_POSITION, type Move } from "chess.js";
import { positionKey, repertoireIndex, type Drill } from "./workshop.ts";
import type { Repertoire, SavedGame } from "./types";

export type Source = "Chess.com" | "Lichess";
export type ImportedGame = Pick<Drill["game"], "id" | "created" | "human" | "moves"> & { source: Source };
export type Candidate = Pick<
  Drill,
  "game" | "ply" | "key" | "fen" | "played" | "count"
> & { move: string; priority: number };
export type Local = Pick<
  SavedGame,
  "id" | "created" | "human" | "moves" | "initial"
> & { reviewed: number[] };
type Player = { username?: string; user?: { name?: string; id?: string } };
export type PublicGame = {
  id?: string;
  url?: string;
  rules?: string;
  variant?: string;
  pgn?: string;
  moves?: string;
  status?: string;
  winner?: string;
  white?: Player;
  black?: Player;
  players?: { white?: Player; black?: Player };
  createdAt?: number;
  end_time?: number;
  initialFen?: string;
};

function playerName(player?: Player) {
  return player?.username || player?.user?.name || player?.user?.id;
}

// Replay complete games, including the middlegame and endgame. Only keep
// training positions and anonymous game references after parsing.
export function workshopIndex(
  repertoire: Repertoire[],
  since = 0,
  reviewedKeys = new Set<string>(),
) {
  const book = repertoireIndex(repertoire);
  const deviations = new Map<string, Drill>();
  const queue = new Map<string, Candidate>();
  // Keep only the position key until a second game qualifies for replay.
  const first = new Set<string>();
  const ids = new Set<string>();
  const totals = { "Chess.com": 0, Lichess: 0 };
  function collect(
    history: Move[],
    game: Omit<Drill["game"], "initial" | "moves">,
    reviewed = new Set<number>(),
  ) {
    let replay: Drill["game"] | undefined;
    function sample() {
      return (replay ??= {
        ...game,
        initial: history[0].before,
        moves: history.map((m) => m.lan),
      });
    }
    const seen = new Set<string>();
    let departed = false;
    for (const [ply, m] of history.entries()) {
      if (m.color !== game.human) continue;
      const position = positionKey(m.before);
      const key = position + " " + m.lan;
      if (seen.has(key)) continue;
      seen.add(key);
      const choices = game.source && !departed && book.get(position);
      if (choices && !choices.some((c) => c.move === m.lan)) {
        departed = true;
        const prior = deviations.get(key);
        if (prior) prior.count++;
        else
          deviations.set(key, {
            game: sample(),
            ply,
            key,
            fen: m.before,
            played: m.san,
            count: 1,
            label: "Deviation",
            answers: choices.map((c) => c.move),
            topic: choices[0].name,
          });
      }
      if (reviewed.has(ply)) continue;
      const prior = queue.get(key);
      if (prior) {
        prior.count++;
        continue;
      }
      const previous = first.has(key);
      if (!previous && !reviewedKeys.has(key)) {
        first.add(key);
        continue;
      }
      first.delete(key);
      const reply = history[ply + 1];
      const priority = reply?.san.endsWith("#")
        ? 5
        : reply?.isCapture()
          ? 2
          : reply?.san.endsWith("+")
            ? 1
            : 0;
      queue.set(key, {
        game: sample(),
        ply,
        key,
        fen: m.before,
        played: m.san,
        move: m.lan,
        count: previous ? 2 : 1,
        priority,
      });
    }
  }
  function local(g: Local) {
    const board = new Chess(g.initial);
    collect(
      g.moves.map((m) => board.move(m)),
      { id: g.id, created: g.created, human: g.human },
      new Set(g.reviewed),
    );
  }
  function add(source: Source, username: string, g: PublicGame) {
    const chesscom = source === "Chess.com";
    const created = chesscom ? (g.end_time ?? 0) * 1000 : (g.createdAt ?? 0);
    if (since && !(created >= since)) return;
    const id = chesscom ? g.url : g.id;
    const ref = id && source + ":" + id;
    if (ref && ids.has(ref)) return;
    const board = new Chess();
    let history: Move[], white: string | undefined, black: string | undefined;
    if (chesscom) {
      if (g.rules !== "chess" || !g.pgn) return;
      board.loadPgn(g.pgn);
      const headers = board.getHeaders();
      if (headers.Variant && !/^(standard|chess)$/i.test(headers.Variant))
        return;
      if (!["1-0", "0-1", "1/2-1/2"].includes(headers.Result)) return;
      white = playerName(g.white) || headers.White;
      black = playerName(g.black) || headers.Black;
      history = board.history({ verbose: true });
    } else {
      if (
        g.variant !== "standard" ||
        !g.moves ||
        (g.initialFen &&
          g.initialFen !== DEFAULT_POSITION &&
          g.initialFen !== "startpos")
      )
        return;
      if (["created", "started", "aborted", "noStart"].includes(g.status || ""))
        return;
      if (
        !["white", "black"].includes(g.winner || "") &&
        ![
          "draw",
          "stalemate",
          "timeout",
          "outoftime",
          "insufficientMaterialClaim",
        ].includes(g.status || "")
      )
        return;
      white = playerName(g.players?.white);
      black = playerName(g.players?.black);
      history = g.moves
        .trim()
        .split(/\s+/)
        .map((m) => board.move(m));
    }
    const name = username.toLowerCase();
    const human =
      white?.toLowerCase() === name
        ? "w"
        : black?.toLowerCase() === name
          ? "b"
          : null;
    if (!human || history[0]?.before !== DEFAULT_POSITION || history.some(m => m.from === m.to)) return;
    if (ref) ids.add(ref);
    totals[source]++;
    const game: Omit<ImportedGame, "moves"> = {source, id: ref || source + totals[source], human, created};
    collect(history, game);
    return {...game, moves: history.map(m => m.lan)};
  }
  function restore(game: ImportedGame) {
    if (ids.has(game.id)) return;
    const board = new Chess();
    const history = game.moves.map(move => board.move(move));
    ids.add(game.id);
    totals[game.source]++;
    collect(history, game);
  }
  return {
    add,
    restore,
    local,
    totals,
    deviations,
    queue,
    ids,
    releaseSingles: () => first.clear(),
  };
}
