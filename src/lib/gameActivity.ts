const dayMs = 86400000;

// Count local calendar days independently of elapsed hours and DST changes.
function dayNumber(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;
}

export function gameActivity(games: {created: number}[], daysSelected: number | null, now = new Date(), firstUse?: number) {
  const today = dayNumber(now);
  const counts = new Map<number, number>();
  let oldest = today;
  for (const game of games) {
    if (game.created == null) continue;
    const day = dayNumber(new Date(game.created));
    if (!Number.isFinite(day) || day > today) continue;
    oldest = Math.min(oldest, day);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  if (daysSelected === null && firstUse !== undefined && Number.isFinite(firstUse)) {
    oldest = Math.min(oldest, dayNumber(new Date(firstUse))) - 2;
  }
  const range = daysSelected ?? Math.max(7, today - oldest + 1);
  const first = today - range + 1;
  const size = Math.ceil(range / 30);
  const format = new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    ...(range <= 7 ? { weekday: "short" } :
      range > 365 ? { month: "short", year: "2-digit" } :
      { month: "short", day: "numeric" }),
  });
  // Format only visible bucket endpoints, even for many years of games.
  const buckets = Array.from({length: Math.ceil(range / size)}, (_, i) => {
    const start = first + i * size;
    const end = Math.min(today, start + size - 1);
    const label = format.format(start * dayMs);
    return { label, range: end === start ? label : label + " – " + format.format(end * dayMs), count: 0 };
  });
  for (const [day, count] of counts) {
    if (day >= first) buckets[Math.floor((day - first) / size)].count += count;
  }
  return buckets;
}
