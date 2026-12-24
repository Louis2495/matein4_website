import { Timer, Zap } from "lucide-react";
import type { timeGroups } from "../lib/timeControls";

export function Bullet({size = 16}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <g transform="rotate(-22 12 12)">
        <path d="M3 8h2M1 12h4M3 16h2" stroke="#ffb469" strokeWidth="1.9" strokeLinecap="round"/>
        <rect x="7" y="6" width="2.5" height="12" rx="1" fill="#ff934e"/>
        <path d="M11 6h3c4.6 0 8.9 3.5 8.9 6s-4.3 6-8.9 6h-3Z" fill="#ff934e"/>
        <path d="M13 8.7q3-.2 5 1.6" fill="none" stroke="#ffdfac" strokeWidth="1.6" strokeLinecap="round"/>
      </g>
    </svg>
  );
}

function Turtle({size}: {size: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#92df87" d="M1 14h13l2.5-2.4a3.6 3.6 0 1 1 3.6 3.6h-1.5L16 17l.8 2a1.3 1.3 0 0 1-1.2 1.8h-2.1L12 18H8l-1.6 2.8H4.3A1.3 1.3 0 0 1 3.1 19l.8-2Q1 16.5 1 14Z"/>
      <circle cx="20.7" cy="10.9" r="1" fill="#164533"/>
      <path fill="#43ba79" d="M2 14a7.5 9 0 0 1 15 0Z"/>
      <path fill="none" stroke="#a1e898" strokeWidth="1.5" strokeLinecap="round" d="M5.3 10.8Q6.4 7.9 9 7.7"/>
      <path stroke="#207a54" strokeWidth="2" strokeLinecap="round" d="M2 14.4h15"/>
    </svg>
  );
}

export default function TimeCategoryIcon({group, size = 18}: {
  group: typeof timeGroups[number]["name"];
  size?: number;
}) {
  switch (group) {
    case "Bullet": return <Bullet size={size}/>;
    case "Blitz": return <Zap size={size} color="#ffd43b" fill="#ffd43b" aria-hidden="true"/>;
    case "Rapid": return <Timer size={size} color="#60bafa" strokeWidth={2.4} aria-hidden="true"/>;
    case "Standard": return <Turtle size={size}/>;
  }
}
