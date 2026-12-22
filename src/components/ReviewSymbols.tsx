import { reviewQuality } from "../lib/gameReview";

export const moveLabels = ["Book", "Brilliant", "Best", "Great", "Good", "Inaccuracy", "Mistake", "Blunder"] as const;

function Exclamation({x}: {x: number}) {
  return <g transform={`translate(${x} 0)`}>
    <path d="M0 8v12" stroke="currentColor" strokeWidth="7" />
    <circle cy="32" r="3.6" />
  </g>;
}

function Question({x}: {x: number}) {
  return <g transform={`translate(${x} 0)`}>
    <path d="M-6.4 13C-6.4 5 6.4 5 6.4 13C6.4 18 0 17 0 21"
      fill="none" stroke="currentColor" strokeWidth="5.4" />
    <circle cy="31.5" r="3.2" />
  </g>;
}

const symbols = {
  book: <path d="M3 8Q11 5 18.5 9V33Q11 29 3 32ZM37 8Q29 5 21.5 9V33Q29 29 37 32Z" />,
  brilliant: <><Exclamation x={13}/><Exclamation x={27}/></>,
  best: <path d="M18.5 3Q20 0 21.5 3L26 12.5 36.5 14Q40 14.5 37.5 17L30 24.5 31.8 35Q32.3 38 29.5 36.5L20 31.5 10.5 36.5Q7.7 38 8.2 35L10 24.5 2.5 17Q0 14.5 3.5 14L14 12.5Z" />,
  great: <path d="M19 2H32L23 16H35L11 39 16 23H5Z" />,
  good: <path d="M5 20 15.5 30.5 35 9.5" fill="none" stroke="currentColor" strokeWidth="7" />,
  inaccuracy: <>
    <path d="M11 13C11 2 29 2 29 13C29 18 20 17 20 21" fill="none" stroke="currentColor" strokeWidth="6.5" />
    <circle cx="20" cy="33" r="3.8" />
  </>,
  mistake: <><Question x={13}/><Exclamation x={32.5}/></>,
  blunder: <><Question x={10}/><Question x={30}/></>,
};

export function MoveBadge({ label, decorative = false }: { label: string; decorative?: boolean }) {
  const quality = reviewQuality(label);
  const name = quality === "great" ? "Great" : label;
  return <span className={`move-quality quality-${quality}`}
    role={decorative ? undefined : "img"} aria-hidden={decorative || undefined}
    aria-label={decorative ? undefined : name} title={decorative ? undefined : name}>
    <svg viewBox="0 0 40 40" aria-hidden="true" fill="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {symbols[quality]}
    </svg>
  </span>;
}
