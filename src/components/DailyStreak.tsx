import { Flame } from "lucide-react";
import { useApp } from "../lib/context";
import { dailyStreak } from "../lib/dailyStreak";

export function DailyStreak({ date }: { date: string }) {
  const { library } = useApp();
  const history = library.progress.daily ?? {};
  const { current, best } = dailyStreak(history, date);
  const label = current + (current === 1 ? " day" : " days");
  const detail = history[date]?.completed ? "Completed today" :
    current ? "Finish today’s puzzle to keep your streak" : "Finish today’s puzzle to start a streak";
  return <span className="daily-streak" title={detail + " · Best " + best + (best === 1 ? " day" : " days")}>
    <Flame size={16} aria-hidden="true" />
    <span className="sr-only">Daily puzzle streak </span>{label}
  </span>;
}
