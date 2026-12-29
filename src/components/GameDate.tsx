// Older local records may have no timestamp. Keep the game accessible.
export function GameDate({ created, stacked = false }: { created: number; stacked?: boolean }) {
  const date = new Date(created);
  if (created == null || !Number.isFinite(date.getTime())) return <span>Date unavailable</span>;
  const day = date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return <time dateTime={date.toISOString()}>
    {stacked ? <><span>{day}</span><span>{time}</span></> : day + " · " + time}
  </time>;
}
