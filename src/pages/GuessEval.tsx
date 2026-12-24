import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { ArrowRight } from "lucide-react";
import { useApp } from "../lib/context";
import { useData } from "../lib/store";
import { search, sanLine, scoreLabel, type EngineLine } from "../lib/engine";
import type { PuzzleData } from "../lib/types";
import { Board } from "../components/Board";
import { Card, Button, Field, Loading, Modal } from "../components/UI";
import { online } from "../lib/online";
import { useEvalRoom, type Match } from "./useEvalRoom";

function pointsFor(guess: number, target: number) {
  return Math.max(0, Math.round(100 - Math.abs(guess - target) * 20));
}

export default function GuessEval() {
  const { data, error } = useData<PuzzleData[]>("puzzles");
  const { detail, navigate } = useApp();
  const [setup, setSetup] = useState(false);
  const [game, setGame] = useState<{ room: string; rounds: number }>();
  const invite = /^eval\/([a-f0-9-]{36})$/.exec(detail)?.[1];
  const pool = useMemo(
    () => data?.filter((p) => !p.themes.some((theme) => /mate/i.test(theme))),
    [data],
  );
  if (!pool) return <Loading error={error} />;
  if (!pool.length) return <p role="alert">No suitable positions available.</p>;
  if (invite || game)
    return (
      <FriendGame
        puzzles={pool}
        room={invite || game?.room || ""}
        rounds={game?.rounds}
        leave={() => {
          setGame(undefined);
          navigate("puzzles", "eval");
        }}
      />
    );
  return (
    <>
      <EvalGame puzzles={pool} invite={() => setSetup(true)} />
      {setup && (
        <FriendSetup
          max={pool.length}
          close={() => setSetup(false)}
          start={(rounds, room) => {
            setSetup(false);
            setGame({ rounds, room });
          }}
        />
      )}
    </>
  );
}
type Positions = { puzzles: PuzzleData[] };
function EvalGame({ puzzles, invite }: Positions & { invite: () => void }) {
  const { setLibrary, library } = useApp();
  const [round, setRound] = useState(0),
    [score, setScore] = useState(0),
    [guess, setGuess] = useState(""),
    [answer, setAnswer] = useState<number | null>(null),
    [seed, setSeed] = useState(Math.floor(Math.random() * puzzles.length));
  const submitted = useRef(false);
  const { position, error } = useEvaluation(puzzles, seed, round);
  const target = position?.target ?? null;
  const fen = position?.fen ?? "";
  const review = useReview(fen, answer !== null, position?.line);
  useEffect(() => {
    submitted.current = false;
  }, [round, seed]);
  const difference =
      answer !== null && target !== null ? Math.abs(answer - target) : null,
    points = difference === null ? 0 : pointsFor(difference, 0);
  function submit() {
    if (
      target === null ||
      submitted.current ||
      guess.trim() === "" ||
      !Number.isFinite(+guess)
    )
      return;
    submitted.current = true;
    const n = Math.max(-15, Math.min(15, +guess));
    setAnswer(n);
    const earned = pointsFor(n, target);
    setScore((s) => s + earned);
    setLibrary((l) => ({
      ...l,
      progress: {
        ...l.progress,
        evalPerfect:
          (l.progress.evalPerfect || 0) +
          (Math.abs(n - target) <= 0.25 ? 1 : 0),
        evalBest: Math.max(l.progress.evalBest || 0, score + earned),
      },
    }));
  }
  return (
    <div className="chess-layout guess-eval-layout">
      <div className="board-column">{review.board}</div>
      <Card className="eval-game-panel">
        <div className="card-heading">
          <h2>Guess the eval</h2>
          <Button className="secondary" onClick={invite}>
            Play a friend
          </Button>
        </div>
        <div className="game-score-row">
          <span>Round {round + 1} / 5</span>
          <b>{score} pts</b>
        </div>
        {fen && (
          <GuessForm
            fen={fen}
            guess={guess}
            setGuess={setGuess}
            locked={answer !== null}
            submit={submit}
          />
        )}
        {error && <p role="alert">{error}</p>}
        {answer !== null && target !== null && (
          <div className="eval-result" role="status">
            <strong>
              {target >= 0 ? "+" : ""}
              {target.toFixed(2)}
            </strong>
            {review.analysis}
            <p>
              {difference! <= 0.25
                ? "Within a quarter pawn"
                : `${difference!.toFixed(2)} pawns away`}{" "}
              · +{points} pts
            </p>
            {round < 4 ? (
              <Button
                onClick={() => {
                  setRound((r) => r + 1);
                  setAnswer(null);
                  setGuess("");
                }}
              >
                Next position
                <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <h3>{score} / 500</h3>
                <Button
                  onClick={() => {
                    setRound(0);
                    setScore(0);
                    setAnswer(null);
                    setGuess("");
                    setSeed(Math.floor(Math.random() * puzzles.length));
                  }}
                >
                  Play again
                </Button>
              </>
            )}
          </div>
        )}
        <p className="caption">Best: {library.progress.evalBest || 0}</p>
      </Card>
    </div>
  );
}

function useEvaluation(
  puzzles: PuzzleData[],
  seed: number | undefined,
  round: number,
) {
  const [checked, setChecked] = useState<{
    seed: number;
    round: number;
    index: number;
    fen: string;
    target: number;
    line: string;
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (seed === undefined) return;
    const ctrl = new AbortController();
    setError("");
    async function select(start: number) {
      for (let i = 0; i < puzzles.length; i++) {
        const index = (start + round * 137 + i) % puzzles.length;
        const fen = puzzles[index].fen;
        const { lines } = await search(fen, {
          time: 1800,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        const line = lines[0];
        if (!line || line.mate !== null) continue;
        // Engine scores are already from White's perspective.
        const target = Math.max(-15, Math.min(15, line.score / 100));
        setChecked({
          seed: start,
          round,
          index,
          fen,
          target,
          line: sanLine(fen, line.moves),
        });
        return;
      }
      throw new Error("No suitable positions available.");
    }
    select(seed).catch((e) => {
      if (!ctrl.signal.aborted) setError(e.message);
    });
    return () => ctrl.abort();
  }, [puzzles, seed, round]);
  return {
    position:
      checked && checked.seed === seed && checked.round === round
        ? checked
        : null,
    error,
  };
}

function useReview(start: string, unlocked: boolean, initial?: string) {
  const [path, setPath] = useState<string[]>([]);
  useEffect(() => {
    setPath([]);
  }, [start, unlocked]);
  const fen = unlocked && path[0] === start ? path[path.length - 1] : start;
  const [analysis, setAnalysis] = useState<{
    fen: string;
    line?: EngineLine;
    message?: string;
  }>();
  const original = fen === start ? initial : undefined;
  useEffect(() => {
    if (!unlocked || !fen || original) return;
    const game = new Chess(fen);
    if (game.isGameOver()) {
      setAnalysis({ fen, message: game.isCheckmate() ? "Checkmate" : "Draw" });
      return;
    }
    const ctrl = new AbortController();
    search(fen, { time: 1200, signal: ctrl.signal })
      .then(({ lines }) => {
        if (!ctrl.signal.aborted) setAnalysis({ fen, line: lines[0] });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setAnalysis({ fen, message: "Analysis unavailable" });
      });
    return () => ctrl.abort();
  }, [unlocked, fen, original]);
  const current = analysis?.fen === fen ? analysis : undefined;
  const line = current?.line;
  function move(from: string, to: string, promotion?: string) {
    const game = new Chess(fen);
    game.move({ from, to, promotion });
    setPath([...(path.length ? path : [start]), game.fen()]);
  }
  return {
    board: fen ? (
      <Board
        fen={fen}
        flipped={start.split(" ")[1] === "b"}
        disabled={!unlocked}
        onMove={unlocked ? move : undefined}
      />
    ) : (
      <p role="status">Finding a position…</p>
    ),
    analysis: (
      <div className="eval-analysis">
        <b>Top line {line && fen !== start && scoreLabel(line)}</b>
        <p>
          {original ??
            (line
              ? sanLine(fen, line.moves)
              : (current?.message ?? "Analyzing…"))}
        </p>
        {path.length > 1 && (
          <div>
            <Button
              className="secondary"
              onClick={() => setPath(path.slice(0, -1))}
            >
              Undo move
            </Button>
            <Button className="secondary" onClick={() => setPath([])}>
              Reset board
            </Button>
          </div>
        )}
      </div>
    ),
  };
}

function GuessForm({
  fen,
  guess,
  setGuess,
  locked,
  submit,
}: {
  fen: string;
  guess: string;
  setGuess: (value: string) => void;
  locked: boolean;
  submit: () => void;
}) {
  const white = fen.split(" ")[1] === "w";
  return (
    <>
      <div className="eval-turn">
        <span style={{ background: white ? "#fff" : "#151515" }} />
        {white ? "White" : "Black"} to move
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Your evaluation">
          <input
            inputMode="decimal"
            type="number"
            step="0.1"
            min={-15}
            max={15}
            value={guess}
            disabled={locked}
            onChange={(e) => setGuess(e.target.value)}
            placeholder="+0.0"
          />
        </Field>
        <div className="eval-guess-scale">
          <input
            type="range"
            aria-label="Evaluation slider"
            min={-15}
            max={15}
            step="0.1"
            value={guess || "0"}
            disabled={locked}
            onPointerDown={() => {
              // Tapping the centered thumb doesn't fire a change event.
              if (!guess) setGuess("0");
            }}
            onChange={(e) => setGuess(e.target.value)}
          />
          <div aria-hidden="true">
            <span>−15</span>
            <span>0</span>
            <span>+15</span>
          </div>
        </div>
        <Button disabled={locked || guess.trim() === ""} type="submit">
          Lock in
        </Button>
      </form>
    </>
  );
}

function FriendSetup({
  max,
  close,
  start,
}: {
  max: number;
  close: () => void;
  start: (rounds: number, room: string) => void;
}) {
  const [choice, setChoice] = useState("5");
  const [custom, setCustom] = useState("");
  const rounds = Number(choice === "Custom" ? custom : choice);
  const valid = Number.isInteger(rounds) && rounds > 0 && rounds <= max;
  return (
    <Modal title="Play a friend" onClose={close}>
      <div className="eval-setup">
        <strong>Rounds</strong>
        <div className="eval-choices">
          {["5", "10", "Custom"].map((n) => (
            <Button
              key={n}
              aria-pressed={choice === n}
              className={choice === n ? "" : "secondary"}
              onClick={() => setChoice(n)}
            >
              {n}
            </Button>
          ))}
        </div>
        {choice === "Custom" && (
          <Field label="Number of rounds">
            <input
              type="number"
              min={1}
              max={max}
              inputMode="numeric"
              value={custom}
              placeholder={`1–${max}`}
              onChange={(e) => setCustom(e.target.value)}
            />
          </Field>
        )}
        {online && (
          <Button
            disabled={!valid}
            onClick={() => start(rounds, crypto.randomUUID())}
          >
            Create invite link
          </Button>
        )}
        <Button
          className={online ? "secondary" : ""}
          disabled={!valid}
          onClick={() => start(rounds, "")}
        >
          Play on this device
        </Button>
      </div>
    </Modal>
  );
}

function FriendGame({
  puzzles,
  room,
  rounds,
  leave,
}: Positions & { room: string; rounds?: number; leave: () => void }) {
  const local = !room;
  const [id] = useState(() => crypto.randomUUID());
  const [host, setHost] = useState<Match | null>(() =>
    rounds
      ? {
          seed: Math.floor(Math.random() * puzzles.length),
          round: 0,
          position: null,
          rounds,
          scores: [0, 0],
          result: null,
        }
      : null,
  );
  const [guess, setGuess] = useState("");
  const [first, setFirst] = useState<number | null>(null);
  const [passing, setPassing] = useState(false);
  const [locked, setLocked] = useState<{
    round: number;
    guess: number;
    ready: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const { position, error } = useEvaluation(
    puzzles,
    host?.seed,
    host?.round ?? 0,
  );
  const published = useMemo(
    () => host && { ...host, position: position?.index ?? null },
    [host, position],
  );
  const { peer, remote, status } = useEvalRoom(
    room,
    published,
    {
      id,
      round: locked?.round ?? -1,
      guess: locked?.guess ?? null,
      ready: locked?.ready ?? false,
    },
    puzzles.length,
  );
  const match = published || remote;
  const fen = match?.position != null ? puzzles[match.position].fen : "";
  const waiting = !local && (host ? !peer : !remote);
  const target = position?.target ?? null;
  const review = useReview(fen, !!match?.result, match?.result?.line);
  const second = host && peer?.round === host.round ? peer.guess : null;
  function reveal(m: Match, a: number, b: number, t: number) {
    if (!position) return;
    setHost({
      ...m,
      result: { first: a, second: b, target: t, line: position.line },
      scores: [m.scores[0] + pointsFor(a, t), m.scores[1] + pointsFor(b, t)],
    });
  }
  useEffect(() => {
    if (
      host &&
      !host.result &&
      first !== null &&
      second !== null &&
      target !== null
    )
      reveal(host, first, second, target);
  }, [host, first, second, target]);
  const round = match?.round;
  useEffect(() => {
    setGuess("");
    setFirst(null);
    setPassing(false);
  }, [round]);

  const link =
    location.origin + import.meta.env.BASE_URL + "#puzzles/eval/" + room;
  const labels = local
    ? ["Player 1", "Player 2"]
    : host
      ? ["You", "Friend"]
      : ["Friend", "You"];
  const heading = (
    <div className="card-heading">
      <h2>Play a friend</h2>
      <Button className="secondary" onClick={leave}>
        Exit
      </Button>
    </div>
  );
  if (waiting || !match)
    return (
      <Card className="eval-game-panel eval-setup">
        {heading}
        {host && (
          <>
            <strong>{host.rounds} rounds</strong>
            <p>Send this link to your friend and keep this tab open.</p>
            <input
              aria-label="Invite link"
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
            />
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {
                  document
                    .querySelector<HTMLInputElement>(
                      '[aria-label="Invite link"]',
                    )
                    ?.select();
                }
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
          </>
        )}
        <p role="status">
          {!online
            ? "Online matches are unavailable."
            : status || (host ? "Waiting for your friend…" : "Joining match…")}
        </p>
      </Card>
    );
  const { scores, result } = match;
  const final = match.round + 1 === match.rounds;
  const submitted = host
    ? !local && first !== null
    : locked?.round === match.round;
  function submit() {
    if (!match || submitted || !guess.trim() || !Number.isFinite(+guess))
      return;
    if (!host) setLocked({ round: match.round, guess: +guess, ready: false });
    else if (target !== null) {
      if (local && first !== null) reveal(host, first, +guess, target);
      else {
        setFirst(+guess);
        setPassing(local);
      }
    }
    setGuess("");
  }
  const ready = host
    ? local || (peer?.round === match.round && peer.ready)
    : !locked?.ready;
  return (
    <div className="chess-layout guess-eval-layout">
      <div className="board-column">{review.board}</div>
      <Card className="eval-game-panel">
        {heading}
        <p className="caption">
          Round {match.round + 1} / {match.rounds}
        </p>
        <div className="game-score-row">
          {scores.map((score, i) => (
            <b key={i}>
              {labels[i]} · {score}
            </b>
          ))}
        </div>
        {!local && status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        {!fen ? null : result ? (
          <div className="eval-result" role="status">
            <strong>
              Stockfish {result.target > 0 ? "+" : ""}
              {result.target.toFixed(2)}
            </strong>
            {review.analysis}
            {[result.first, result.second].map((n, i) => (
              <span key={i}>
                {labels[i]} · {n > 0 ? "+" : ""}
                {n.toFixed(1)} · +{pointsFor(n, result.target)} pts
              </span>
            ))}
            {final ? (
              <>
                <h3>
                  {scores[0] === scores[1]
                    ? "Draw"
                    : local
                      ? scores[0] > scores[1]
                        ? "Player 1 wins"
                        : "Player 2 wins"
                      : scores[0] > scores[1] === !!host
                        ? "You win"
                        : "Your friend wins"}
                </h3>
                <Button onClick={leave}>Done</Button>
              </>
            ) : (
              <Button
                disabled={!ready}
                onClick={() => {
                  if (host)
                    setHost({ ...host, round: host.round + 1, result: null });
                  else if (locked) setLocked({ ...locked, ready: true });
                }}
              >
                {ready ? "Next position" : "Waiting for your friend…"}
              </Button>
            )}
          </div>
        ) : passing ? (
          <Button onClick={() => setPassing(false)}>Pass to Player 2</Button>
        ) : submitted ? (
          <p role="status">Guess locked in. Waiting for your friend…</p>
        ) : (
          <>
            {local && <h3>{first === null ? "Player 1" : "Player 2"}</h3>}
            <GuessForm
              fen={fen}
              guess={guess}
              setGuess={setGuess}
              locked={false}
              submit={submit}
            />
          </>
        )}
      </Card>
    </div>
  );
}
