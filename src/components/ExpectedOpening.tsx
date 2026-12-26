import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { ArrowRight, Search } from "lucide-react";
import { researchPlies, type ResearchGame } from "../lib/researchGames";
import type { Opening } from "../lib/types";

export function notation(moves: string[], start = 0) {
  const board = new Chess();
  return moves
    .map((move, i) => {
      const san = board.move(move).san;
      if (i < start) return "";
      return (
        (i % 2 ? (i === start ? (i + 1) / 2 + "… " : "") : i / 2 + 1 + ". ") +
        san
      );
    })
    .slice(start)
    .join(" ");
}

function parseMoves(value: string) {
  const tokens = value
    .replace(/\d+\.(?:\.\.)?|\d+…/g, " ")
    .trim()
    .split(/\s+/);
  if (tokens.length > researchPlies) return;
  const board = new Chess();
  try {
    return tokens.map((token) => {
      const m = board.move(token.replace(/[!?]+$/, ""));
      if (m.from === m.to) throw new Error("A move is required");
      return m.from + m.to + (m.promotion || "");
    });
  } catch {
    return;
  }
}
function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export default function ExpectedOpening({
  openings,
  games,
  side,
  selected,
  boardMoves,
  choose,
  play,
}: {
  openings: Opening[] | null;
  games: ResearchGame[];
  side: string;
  selected: string[];
  boardMoves: string[];
  choose: (moves: string[]) => void;
  play: (moves: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const catalogue = useMemo(
    () =>
      openings
        ?.map((o) => ({ ...o, search: normalize(o.name + " " + o.eco) }))
        .sort((a, b) => a.moves.length - b.moves.length),
    [openings],
  );
  const options = useMemo(() => {
    const value = query.trim();
    if (!value) return [];
    const eco = /^[a-e]\d{2}$/i.test(value);
    const moves = eco ? undefined : parseMoves(value);
    if (moves?.length) return [{ name: "Use this move order", moves }];
    // Do not reinterpret illegal notation as fragments of unrelated ECO codes.
    if (
      !eco &&
      /^(?:\d+[.…]|[a-h][1-8](?:\s|$)|[KQRBN][a-h][1-8]\b)/.test(value)
    )
      return [];
    const terms = normalize(value).split(" ");
    if (!terms[0]) return [];
    return (
      catalogue
        ?.filter((o) =>
          eco
            ? o.eco === value.toUpperCase()
            : terms.every((word) => o.search.includes(word)),
        )
        .slice(0, 5)
        .map((o) => ({ name: o.eco + " · " + o.name, moves: o.moves })) ?? []
    );
  }, [catalogue, query]);
  const suggestions = useMemo(
    () =>
      options.map((o) => {
        const count = side
          ? games.reduce(
              (n, g) =>
                n +
                Number(
                  g.color === side &&
                    ["1-0", "0-1", "1/2-1/2"].includes(g.result) &&
                    o.moves.every((m, i) => g.moves[i] === m),
                ),
              0,
            )
          : null;
        return { ...o, count, label: notation(o.moves) };
      }),
    [options, side, games],
  );
  function apply(moves: string[]) {
    setQuery("");
    setEditing(false);
    choose(moves);
  }
  const match = useMemo(() => {
    if (!selected.length) return;
    return catalogue?.find(
      (o) =>
        o.moves.length === selected.length &&
        selected.every((move, i) => o.moves[i] === move),
    );
  }, [catalogue, selected]);
  if (selected.length && !editing)
    return (
      <section className="scout-expected">
        <div className="scout-row">
          <strong>{match?.name || "Expected opening"}</strong>
          <div className="scout-tools">
            <button onClick={() => apply(selected.slice(0, -1))}>
              Back one move
            </button>
            <button onClick={() => setEditing(true)}>Change</button>
            <button onClick={() => apply([])}>All openings</button>
          </div>
        </div>
        <button className="scout-position" onClick={() => play(selected)}>
          {notation(selected)} <ArrowRight size={16} />
        </button>
      </section>
    );
  return (
    <form
      className="scout-expected"
      onSubmit={(e) => {
        e.preventDefault();
        if (options.length) apply(options[0].moves);
      }}
    >
      <div className="scout-row">
        <label htmlFor="expected-opening">
          Expected opening <span>· Optional</span>
        </label>
        <div className="scout-tools">
          {!!boardMoves.length && boardMoves.length <= researchPlies && (
            <button type="button" onClick={() => apply(boardMoves)}>
              Use board moves
            </button>
          )}
          {editing && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setEditing(false);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="scout-search">
        <Search size={17} />
        <input
          id="expected-opening"
          autoComplete="off"
          type="search"
          maxLength={360}
          placeholder="Sicilian, B20 or 1. e4 c5"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {query.trim() && (
        <div className="scout-options">
          {suggestions.map((o) => (
            <button
              key={o.moves.join()}
              type="button"
              onClick={() => apply(o.moves)}
            >
              <span>
                {o.name}
                <small>{o.label}</small>
              </span>
              {o.count !== null && (
                <span className="scout-count">
                  {o.count} {o.count === 1 ? "game" : "games"}
                </span>
              )}
              <ArrowRight size={16} />
            </button>
          ))}
          {!options.length && (
            <small role="status">
              No match. Check the opening name or enter legal moves from move 1,
              up to {researchPlies / 2} moves per side.
            </small>
          )}
        </div>
      )}
    </form>
  );
}
