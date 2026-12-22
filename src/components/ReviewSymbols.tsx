import { reviewQuality } from "../lib/gameReview";

export const moveLabels = ["Book", "Brilliant", "Best", "Great", "Good", "Inaccuracy", "Mistake", "Blunder"] as const;

const symbols = {
  book: <path d="M3 8Q11 5 18.5 10V34Q11 29 3 32ZM37 8Q29 5 21.5 10V34Q29 29 37 32Z" />,
  brilliant: <>
    <path d="M13 7v15M27 7v15" stroke="currentColor" strokeWidth="7.3" />
    <circle cx="13" cy="31.5" r="3.8" /><circle cx="27" cy="31.5" r="3.8" />
  </>,
  best: <path d="M18.4 4Q20 .5 21.6 4L26 13 36 14.6Q40 15.2 37 18.2L30 25 31.7 35Q32.3 38.5 29 36.8L20 32 11 36.8Q7.7 38.5 8.3 35L10 25 3 18.2Q0 15.2 4 14.6L14 13Z" />,
  great: <path d="M19 2H32L23 16H35L11 39 16 23H5Z" />,
  good: <path d="M5 20 15.5 30.5 35 9.5" fill="none" stroke="currentColor" strokeWidth="7" />,
  inaccuracy: <>
    <path d="M11 13C11 1 30 1 29 13C29 19 20 19 20 24" fill="none" stroke="currentColor" strokeWidth="6.5" />
    <circle cx="20" cy="33" r="3.8" />
  </>,
  mistake: <>
    <path d="M20 6v16" stroke="currentColor" strokeWidth="8" />
    <circle cx="20" cy="32" r="4" />
  </>,
  blunder: <>
    {[10, 30].map(x => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M-5.5 13C-5.5 3 5.5 3 5.5 13C5.5 18 0 19 0 23" fill="none" stroke="currentColor" strokeWidth="5.6" />
        <circle cy="31" r="3.3" />
      </g>
    ))}
  </>,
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
