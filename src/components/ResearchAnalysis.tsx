import { useLayoutEffect, useRef } from "react";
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
  showLines = true,
  numbered = false,
  notationLabel = "Research notation",
}: {
  showLines?: boolean;
  numbered?: boolean;
  notationLabel?: string;
  fen: string;
  lines: EngineLine[];
  score: string;
  status: string;
  history: ReturnType<typeof useExploration>;
  forward: () => void;
  play: (move: string) => void;
}) {
  const suggestions = useRef<HTMLDivElement>(null);
  const { cursor, seek, line } = history;
  // Size both variations from the longer one, reserving each score's width.
  useLayoutEffect(() => {
    const box = suggestions.current;
    if (!box) return;
    const rows = box.querySelectorAll<HTMLElement>(".research-line span");
    const range = document.createRange();
    let width = -1;
    function fit() {
      if (!box || box.clientWidth === width) return;
      width = box.clientWidth;
      box.style.removeProperty("--move-size");
      let scale = 1;
      rows.forEach((row) => {
        range.selectNodeContents(row);
        const needed = range.getBoundingClientRect().width;
        if (needed > row.clientWidth && row.clientWidth > 1)
          scale = Math.min(scale, (row.clientWidth - 1) / needed);
      });
      if (scale < 1) box.style.setProperty("--move-size", scale + "em");
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [fen, lines, status, numbered, showLines]);
  useControl("previous", () => seek(Math.max(0, cursor - 1)));
  useControl("next", forward);
  useControl("first", () => seek(0));
  useControl("last", () => seek(line.length));
  return (
    <>
      {showLines && (
        <Card className="research-analysis" aria-label="Top lines">
          <h3>
            Top lines <strong>{score}</strong>
          </h3>
          {status ? (
            <small>{status}</small>
          ) : (
            <div className="research-suggestions" ref={suggestions}>
              {[0, 1].map((i) => {
                const line = lines[i];
                const moves =
                  line &&
                  engineMoveRows(fen, line.moves, 6)
                    .flatMap(({number, white, black}) => [
                      numbered && (white ? number + "." : number + "..."), white, black,
                    ])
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
                    <span>
                      <strong>{moves?.[0] ?? "…"}</strong>{" "}
                      {moves?.slice(1).join(" ")}
                    </span>
                    <b>{scoreLabel(line)}</b>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}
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
