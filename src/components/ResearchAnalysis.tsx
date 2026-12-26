import { ExplorationHistory, type useExploration } from "./Exploration";
import { Card } from "./UI";
import { scoreLabel, type EngineLine } from "../lib/engine";
import { useControl } from "../lib/controls";
import { engineMoveRows } from "../lib/engineNotation";

export function ResearchAnalysis({
  fen,
  lines,
  score,
  status,
  history,
  play,
  forward,
  notationLabel = "Research notation",
}: {
  notationLabel?: string;
  fen: string;
  lines: EngineLine[];
  score: string;
  status: string;
  history: ReturnType<typeof useExploration>;
  forward: () => void;
  play: (move: string) => void;
}) {
  const { cursor, seek, line } = history;
  useControl("previous", () => seek(Math.max(0, cursor - 1)));
  useControl("next", forward);
  useControl("first", () => seek(0));
  useControl("last", () => seek(line.length));
  return (
    <>
      <Card className="research-analysis" aria-label="Top lines">
        <h3>
          Top lines <strong>{score}</strong>
        </h3>
        {status ? (
          <small>{status}</small>
        ) : (
          [0, 1].map((i) => {
            const line = lines[i];
            const moves =
              line &&
              engineMoveRows(fen, line.moves, 6)
                .flatMap((row) => [row.white, row.black])
                .filter(Boolean);
            return (
              <button
                type="button"
                className="research-line"
                key={i}
                disabled={!moves?.length}
                title={moves?.join(" ")}
                onClick={() => play(line.moves[0])}
              >
                <strong>{moves?.[0] ?? "…"}</strong>
                <span>{moves?.slice(1).join(" ")}</span>
                <b>{scoreLabel(line)}</b>
              </button>
            );
          })
        )}
      </Card>
      <Card
        className="research-analysis research-notation"
        aria-label="Notation"
      >
        <h3>Notation</h3>
        <ExplorationHistory history={history} label={notationLabel} />
      </Card>
    </>
  );
}
