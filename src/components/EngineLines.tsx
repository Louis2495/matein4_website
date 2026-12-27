import { ArrowUpRight } from "lucide-react";
import type { Move } from "chess.js";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { enginePlies } from "../lib/engineNotation";
import { scoreLabel, type EngineLine } from "../lib/engine";

type LinesProps = {
  fen: string; lines: EngineLine[]; lineCount: number;
};

export function EngineArrowToggle({ enabled, onChange, className = "" }: {
  enabled: boolean; onChange: (next: boolean) => void; className?: string;
}) {
  return (
    <button type="button" className={`review-arrow-toggle ${className}`} role="switch"
      aria-label="Engine arrow" aria-checked={enabled}
      title={enabled ? "Hide best move arrow" : "Show best move arrow"}
      onClick={() => onChange(!enabled)}>
      <ArrowUpRight size={22} strokeWidth={2.6} aria-hidden="true" />
    </button>
  );
}

type Preview = {onPreview: (move: Move | null) => void};

export function EngineLines({fen, lines, lineCount, onPreview}: LinesProps & Preview) {
  return (
    <ol className="review-variations" aria-label="Top lines">
      {Array.from({length: lineCount}, (_, i) => (
        <EngineVariation key={fen + ":" + i} fen={fen} line={lines[i]} onPreview={onPreview} />
      ))}
    </ol>
  );
}

const EngineVariation = memo(function EngineVariation({fen, line, onPreview}: Preview & {
  fen: string; line?: EngineLine;
}) {
  // Hold the line still while the pointer travels between its moves.
  const [held, setHeld] = useState<EngineLine>();
  const shown = held ?? line;
  const plies = useMemo(() => shown ? enginePlies(fen, shown.moves) : [], [fen, shown]);
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = track.current!;
    const text = row.firstElementChild as HTMLElement;
    // Measure the actual SAN, including long captures, checks and promotions.
    const fit = () => {
      const scale = Math.min(1, row.clientWidth / Math.max(1, text.offsetWidth + 1));
      text.style.transform = `scale(${scale})`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);
  function preview(move: Move) {
    return {
      onPointerEnter: (event: React.PointerEvent) => {
        if (event.pointerType !== "mouse" || event.buttons) return;
        setHeld(shown);
        onPreview(move);
      },
      onPointerLeave: () => onPreview(null),
    };
  }
  const first = plies[0]?.move;
  const score = shown?.score ?? 0;
  return (
    <li onPointerLeave={() => { setHeld(undefined); onPreview(null); }}>
      <div className="review-candidate">
        <b {...(first && preview(first))}>{first?.san ?? "…"}</b>
        <strong data-side={score > 0 ? "white" : score < 0 ? "black" : undefined}>
          {scoreLabel(shown).replace(/^\+/, "")}
        </strong>
      </div>
      <div className="review-continuation" ref={track}>
        <div>
          {plies.map(({number, move}, i) => (
            <span key={i} {...preview(move)}>
              {move.color === "w" ? <small>{number}.</small> : i === 0 && <small>{number}...</small>}
              {move.san}
            </span>
          ))}
        </div>
      </div>
    </li>
  );
});
