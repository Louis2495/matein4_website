import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Wrench,
} from "lucide-react";
import { useApp } from "../../lib/context";
import { useControl } from "../../lib/controls";
import { workshop, type Drill } from "../../lib/workshop";
import { Board } from "../../components/Board";
import { MoveBadge } from "../../components/ReviewSymbols";
import { Button, Card, IconButton } from "../../components/UI";
import "./workshop.css";

function Practice({
  drill,
  finish,
  next,
  previous,
  multiple,
}: {
  drill: Drill;
  finish: () => void;
  next: () => void;
  previous: () => void;
  multiple: boolean;
}) {
  const { navigate } = useApp();
  const [hint, setHint] = useState(0);
  const [attempt, setAttempt] = useState("");
  const [round, setRound] = useState(0);
  const [solved, setSolved] = useState("");
  const { fen, answers, played, game, label } = drill;
  const book = label === "Deviation";
  const move = answers[0];
  const board = new Chess(fen);
  const number = board.moveNumber() + (game.human === "w" ? ". " : "… ");
  const correct = solved && board.move(solved);
  const reveal = hint >= 3;
  const solutions = answers.map((m) => new Chess(fen).move(m).san).join(" or ");
  function retry() {
    setHint(0);
    setAttempt("");
    setRound((n) => n + 1);
    setSolved("");
  }
  useControl("previous", previous);
  useControl("next", next);
  return (
    <div className="workshop-practice">
      <div className="board-column">
        <Board
          key={fen + solved + round}
          fen={board.fen()}
          flipped={game.human === "b"}
          disabled={!!correct || reveal}
          moveNavigation
          highlights={correct ? [correct.from, correct.to] : []}
          hint={!correct && hint ? move.slice(0, 2) : undefined}
          guides={
            !correct && hint >= 2
              ? [
                  {
                    from: move.slice(0, 2),
                    to: move.slice(2, 4),
                    color: "#38c9ed",
                  },
                ]
              : []
          }
          onMove={(from, to, promotion) => {
            const result = new Chess(fen).move({
              from,
              to,
              promotion: promotion || "q",
            });
            if (answers.includes(result.lan)) {
              setSolved(result.lan);
              finish();
            } else {
              setAttempt(result.san);
              setRound((n) => n + 1);
            }
          }}
        />
        <div className="board-navigation">
          <IconButton
            label="Previous position"
            disabled={!multiple}
            onClick={previous}
          >
            <ChevronLeft />
          </IconButton>
          <IconButton label="Retry" onClick={retry}>
            <RotateCcw size={18} />
          </IconButton>
          <IconButton label="Next position" disabled={!multiple} onClick={next}>
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      <div className="workshop-detail">
        <small>
          {game.human === "w" ? "White" : "Black"}{correct ? " · Solved" : " to move"} · {drill.count}{" "}
          {drill.count === 1 ? "game" : "games"}
        </small>
        <h2>{book ? "Recall your line" : "Find a better move"}</h2>
        <p>
          You played{" "}
          <b>
            {number}
            {played}
          </b>{" "}
          · {label}
        </p>
        <p className="muted">{drill.topic}</p>
        <p role="status" className={correct ? "workshop-success" : ""}>
          {correct ? (
            <>
              <Check size={18} /> {correct.san} is right!
            </>
          ) : reveal ? (
            solutions
          ) : attempt ? (
            attempt +
            (book
              ? " isn’t in your repertoire here. Try again."
              : " wasn’t the engine’s choice. Try again.")
          ) : book ? (
            "Play any move you prepared for this position."
          ) : (
            "Play the move Game Review recommended."
          )}
        </p>
        <div className="button-row">
          {correct || reveal ? (
            <>
              <Button className="secondary" onClick={retry}>
                Try again
              </Button>
              {multiple && (
                <Button onClick={next}>
                  Next <ArrowRight size={16} />
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                className="secondary"
                disabled={hint >= 2}
                onClick={() => setHint(hint + 1)}
              >
                <Lightbulb size={16} /> Hint
              </Button>
              <Button onClick={() => setHint(3)}>Show answer</Button>
            </>
          )}
        </div>
        <Button
          className="text-button"
          onClick={() => navigate("library", game.id)}
        >
          Review game <ArrowRight size={15} />
        </Button>
      </div>
    </div>
  );
}

export default function Workshop() {
  const { library, navigate } = useApp();
  const { games, activeGame, repertoire } = library;
  const data = useMemo(
    () =>
      workshop(
        activeGame && !games.some((g) => g.id === activeGame.id)
          ? [activeGame, ...games]
          : games,
        repertoire,
      ),
    [games, activeGame, repertoire],
  );
  const [mode, setMode] = useState<"mistakes" | "deviations">("mistakes");
  const [index, select] = useState(0);
  const [done, mark] = useState(new Set<string>());
  const list = data[mode];
  const current = list[index] ?? list[0];
  const book = mode === "deviations";
  const reviewNext = data.pending && (
    <Button
      className="secondary"
      onClick={() => navigate("library", data.pending!.id)}
    >
      Review latest unreviewed game
    </Button>
  );
  return (
    <section className="workshop">
      <div
        className="segmented-control"
        role="group"
        aria-label="Workshop section"
      >
        {(["mistakes", "deviations"] as const).map((id) => (
          <button
            key={id}
            aria-pressed={mode === id}
            onClick={() => {
              select(0);
              setMode(id);
            }}
          >
            {id === "mistakes"
              ? "Mistakes & blunders"
              : "Repertoire deviations"}
          </button>
        ))}
      </div>
      {!current ? (
        <Card className="workshop-empty">
          {book ? <BookOpen size={32} /> : <Wrench size={32} />}
          <h2>
            {book && !repertoire.length
              ? "Add your first line"
              : !data.total
                ? "Play a game to get started"
                : book
                  ? "No deviations found"
                  : "No mistakes to practice yet"}
          </h2>
          <p>
            {book
              ? "Workshop compares your moves in finished standard games with your saved repertoire, including alternate lines."
              : "Review a finished standard game to practice your mistakes and blunders here."}
          </p>
          {book && !repertoire.length ? (
            <Button onClick={() => navigate("learn", "repertoire")}>
              Your repertoire
            </Button>
          ) : !data.total ? (
            <Button onClick={() => navigate("play")}>New game</Button>
          ) : book ? (
            <Button onClick={() => navigate("learn", "repertoire")}>
              Your repertoire
            </Button>
          ) : (
            reviewNext || (
              <Button onClick={() => navigate("library")}>Library</Button>
            )
          )}
        </Card>
      ) : (
        <div className="workshop-content">
          <Practice
            key={mode + current.key}
            drill={current}
            multiple={list.length > 1}
            previous={() => select((index + list.length - 1) % list.length)}
            next={() => select((index + 1) % list.length)}
            finish={() => mark((prev) => new Set(prev).add(mode + current.key))}
          />
          <Card className="workshop-list">
            <h3>{book ? "First deviations" : "Most frequent mistakes"}</h3>
            <div>
              {list.map((item, i) => (
                <button
                  key={item.key}
                  aria-pressed={item === current}
                  onClick={() => select(i)}
                >
                  {done.has(mode + item.key) ? (
                    <Check size={21} />
                  ) : book ? (
                    <BookOpen size={19} />
                  ) : (
                    <MoveBadge label={item.label} />
                  )}
                  <span>
                    <b>{item.played}</b> ·{" "}
                    {item.game.human === "w" ? "White" : "Black"}
                    <small>{item.topic || item.label}</small>
                  </span>
                  <b>×{item.count}</b>
                </button>
              ))}
            </div>
            {!book && reviewNext}
          </Card>
        </div>
      )}
    </section>
  );
}
