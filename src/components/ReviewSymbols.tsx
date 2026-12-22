import { BookOpenText, Check, Star, Sparkles, CircleHelp, TriangleAlert, X } from "lucide-react";
import { reviewQuality } from "../lib/gameReview";
import { useApp } from "../lib/context";
import type { ReviewStyle } from "../lib/types";
import "./reviewSymbols.css";
export const moveLabels = ["Book", "Brilliant", "Best", "Great", "Good", "Inaccuracy", "Mistake", "Blunder"] as const;
const moveSymbols = {
  book: <BookOpenText aria-hidden="true" />,
  brilliant: <strong aria-hidden="true">!!</strong>,
  best: <Star fill="currentColor" aria-hidden="true" />,
  great: <Sparkles aria-hidden="true" />,
  good: <Check aria-hidden="true" />,
  inaccuracy: <CircleHelp aria-hidden="true" />,
  mistake: <TriangleAlert aria-hidden="true" />,
  blunder: <X aria-hidden="true" />,
};

// Each mark is drawn on a 32-unit grid, including at 17px in the summary.
const pop = {
  book: <path d="M4 7Q10 5 15 9V26Q10 22 4 24ZM28 7Q22 5 17 9V26Q22 22 28 24Z"/>,
  brilliant: <path d="M8 5h6l-1 14H9Zm10 0h6l-1 14h-4ZM8 24a3 3 0 1 0 6 0 3 3 0 1 0-6 0m10 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/>,
  best: <path d="m16 2 4.5 9 10 1.4-7.3 7 1.8 10-9-4.8-9 4.8 1.8-10-7.3-7 10-1.4Z"/>,
  great: <path d="M16 3h9l-6 10h9L10 30l4-12H5Z"/>,
  good: <path d="m6 16 7 7 13-15" fill="none" stroke="currentColor" strokeWidth="6"/>,
  inaccuracy: <><path d="M9 11c0-9 15-9 14 0 0 4-7 5-7 8" fill="none" stroke="currentColor" strokeWidth="5"/><circle cx="16" cy="25" r="3"/></>,
  mistake: <path d="M12 4h8l-1.5 15h-5ZM12.5 25a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0"/>,
  blunder: <path d="m8 8 16 16M8 24 24 8" stroke="currentColor" strokeWidth="6"/>,
};

const stickers = {
  book: <>
    <path fill="#68baff" d="M8 2h19v23H8a5 5 0 0 0 0 5h19v-9H8q-3 0-4 2V6q0-4 4-4Z"/>
    <path fill="#f6fcff" d="M8 22h18v6H8a3 3 0 0 1 0-6"/>
    <path fill="#245ac0" d="M8 2h3v19H8q-3 0-4 2V6q0-4 4-4Z"/>
    <path fill="#fff" d="M14 7h10v4H14Z"/><path fill="#ff5669" d="M16 22h7v9l-3.5-2-3.5 2Z"/>
  </>,
  brilliant: <>
    <path fill="#29e8d1" d="M8 3h16l7 10-15 17L1 13Z"/>
    <path fill="#a9fff6" d="M8 3h16l-3 10H1Z"/>
    <path fill="#00acbc" d="M1 13h9l6 17Zm21 0h9L16 30Z"/>
    <path fill="#fff" d="m16 3 6 10H10Z"/>
  </>,
  best: <>
    <path fill="#ffce31" d="m1 7 9 6 6-11 6 11 9-6-4 19H5Z"/>
    <path fill="#ff8a19" d="M5 24h22v5H5Z"/>
    <path fill="#fff8ab" d="M1 7l9 6 6-11-5 19H4Z"/>
    <path fill="#ff674c" d="m16 12 3 5-3 4-3-4Z"/>
  </>,
  great: <>
    <path fill="#af78ff" d="M15 1q3 12 15 15-12 3-15 15Q12 19 0 16 12 13 15 1Z"/>
    <path fill="#efcaff" d="M15 1v15H0Q12 13 15 1Zm0 15h15q-12 3-15 15Z"/>
    <path fill="#fff8b0" d="m26 0 2 5 4 1-4 2-2 5-2-5-5-2 5-1Z"/>
  </>,
  good: <>
    <path fill="none" stroke="#109459" strokeWidth="8" d="m5 18 8 9 14-18"/>
    <path fill="none" stroke="#69fa8c" strokeWidth="8" d="m5 15 8 9L27 6"/>
  </>,
  inaccuracy: <>
    <path fill="#ff87cf" d="M16 1a15 13 0 1 1-4 25l-9 5 2-9A15 13 0 0 1 16 1Z"/>
    <g fill="#561c55" transform="translate(3 1) scale(.81)">{pop.inaccuracy}</g>
  </>,
  mistake: <>
    <path fill="#ff8c23" stroke="#ff8c23" strokeWidth="5" d="m16 4 13 23H3Z"/>
    <path fill="#ffbd51" d="M16 3v23H3Z"/>
    <path fill="#512314" d="M13 11h6l-1 9h-4Zm0 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/>
  </>,
  blunder: <>
    <path fill="#ff3959" d="M10 1h12l9 9v12l-9 9H10l-9-9V10Z"/>
    <path fill="#ff7282" d="M10 1h12l7 7-25 17-3-3V10Z"/>
    <path stroke="#fff" strokeWidth="4.5" d="m10 10 12 12m0-12L10 22"/>
  </>,
};

const neon = {
  book: <path d="M3 6q8-2 13 3 5-5 13-3v19q-8-2-13 3-5-5-13-3Zm13 3v18"/>,
  brilliant: <path d="M8 5h16l6 9-14 15L2 14Zm-6 9h28M11 14l5-9 5 9-5 15Z"/>,
  best: <path d="m4 9 6 5 6-10 6 10 6-5-3 13H7Zm4 19h16"/>,
  great: <path d="M17 3 5 19h9l-1 10 14-17H17Z"/>,
  good: <path d="m4 16 8 8L28 8" strokeWidth="5"/>,
  inaccuracy: pop.inaccuracy,
  mistake: <path d="m16 3 14 25H2Zm0 10v5m0 5h.01"/>,
  blunder: <path d="m7 7 18 18M7 25 25 7" strokeWidth="5"/>,
};

const styles = ["Pop", "Sticker", "Neon", "Classic"] as const;
const symbols = { Pop: pop, Sticker: stickers, Neon: neon, Classic: moveSymbols };

export function MoveBadge({ label, decorative = false, preview }: {
  label: string; decorative?: boolean; preview?: ReviewStyle;
}) {
  const { appearance } = useApp();
  const quality = reviewQuality(label);
  const choice = preview ?? appearance.reviewSymbols?.[quality] ?? "Classic";
  const style = styles.includes(choice) ? choice : "Classic";
  const name = quality === "great" ? "Great" : label;
  return <span className={`move-quality quality-${quality}`} data-style={style}
    role={decorative ? undefined : "img"} aria-hidden={decorative || undefined}
    aria-label={decorative ? undefined : name} title={decorative ? undefined : name}>
    {style === "Classic" ? moveSymbols[quality] :
      <svg viewBox="0 0 32 32" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round"
        fill={style === "Neon" ? "none" : "currentColor"} stroke={style === "Neon" ? "currentColor" : "none"}>
        {symbols[style][quality]}
      </svg>}
  </span>;
}

export function ReviewSymbolPicker() {
  const { appearance, setAppearance } = useApp();
  const selected = (label: string) => appearance.reviewSymbols?.[reviewQuality(label)] ?? "Classic";
  function apply(style: ReviewStyle, label?: string) {
    setAppearance(a => ({
      ...a,
      reviewSymbols: label ? {...a.reviewSymbols, [reviewQuality(label)]:style}
        : Object.fromEntries(moveLabels.map(move => [reviewQuality(move),style])),
    }));
  }
  return <section className="symbol-picker" aria-label="Game review symbols">
    <h3>Game review symbols</h3>
    <p>Choose a column for the whole set or tap individual icons to mix styles.</p>
    <div className="symbol-row symbol-styles">
      <span>Apply all</span>
      {styles.map(style => <button key={style} aria-label={`Use ${style} for all moves`}
        aria-pressed={moveLabels.every(label => selected(label) === style)}
        onClick={() => apply(style)}>{style}</button>)}
    </div>
    {moveLabels.map(label => <div className="symbol-row" role="group" aria-label={label} key={label}>
      <span>{label}</span>
      {styles.map(style => <button key={style} aria-label={`${label} in ${style}`}
        aria-pressed={selected(label) === style} onClick={() => apply(style,label)}>
        <MoveBadge label={label} preview={style} decorative />
      </button>)}
    </div>)}
  </section>;
}
