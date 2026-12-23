import { Hourglass, Timer, Zap } from "lucide-react";
import type { timeGroups } from "../lib/timeControls";

export function Bullet({size = 16}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5.4 13.2 13 5.6c2.4-2.4 5.5-3.1 8.3-3-0.1 3.4-0.9 6.2-3.1 8.4l-7.5 7.5zM2 16.6l2.1-2.1 5.3 5.3L7.3 22z" />
    </svg>
  );
}

const icons = { Bullet, Blitz: Zap, Rapid: Timer, Standard: Hourglass };

export default function TimeCategoryIcon({group, size = 18}: {
  group: typeof timeGroups[number]["name"];
  size?: number;
}) {
  const Icon = icons[group];
  return <Icon size={size} aria-hidden="true" />;
}
