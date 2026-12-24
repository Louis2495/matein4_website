import { Timer, Turtle, Zap } from "lucide-react";
import type { timeGroups } from "../lib/timeControls";

export function Bullet({size = 16}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <g transform="rotate(-40 12 12)" fill="#ff925d">
        <path d="M3 7h10v10H3zM1 7h1v10H1z" />
        <path d="M14 7c4 0 7 1.7 9 5-2 3.3-5 5-9 5Z" fill="#ffbd84"/>
        <path d="M5 9h6" stroke="#ffe1c7" strokeWidth="1.5" strokeLinecap="round"/>
      </g>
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
    case "Standard": return <Turtle size={size} color="#70ce89" strokeWidth={2.3} aria-hidden="true"/>;
  }
}
