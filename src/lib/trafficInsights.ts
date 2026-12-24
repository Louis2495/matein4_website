export type Day = { day: string; views: number; sessions: number; signups: number; ratedGames: number };
export type PageTraffic = { page: string; views: number; sessions?: number; solo?: number };
export type Snapshot = {
  views: number;
  sessions: number;
  accounts: number;
  filters?: { enabled: boolean; emails: string[] };
  days: Day[];
  pages: PageTraffic[];
  sources?: { source: string; sessions: number; tools: number; guides: number; both_pages: number }[];
  locations?: { day: string; region: string; views: number }[];
  pageDays?: (PageTraffic & { day: string })[];
};

export function pageName(page: string) {
  if (page === "openings") return "Opening guides";
  return page === "signin" ? "Sign in" : page.charAt(0).toUpperCase() + page.slice(1);
}

const ideas: Record<string, string> = {
  puzzles: "Post a daily position in a chess club channel and link to the puzzle for the solution.",
  analysis: "Share an annotated tactical position with a link to open it on the analysis board.",
  learn: "Share a short opening lesson and link directly to the practice exercise.",
  variants: "Invite a club to a variant night and share the rules alongside the game link.",
  research: "Publish a sample opponent preparation guide and link to the research tool.",
  play: "Organize a club blitz hour and share a direct link to Play.",
};

export function trafficInsights({ days, pages, sessions, views }: Snapshot) {
  if (!views) return [{ title: "Establish a baseline", text: "No page views in this range. Check a longer period before comparing promotion ideas." }];
  const notes: {title:string; text:string}[] = [];
  // The last bucket is today in UTC and is still accumulating traffic.
  const complete = days.slice(0, -1);
  const size = Math.min(7, Math.floor(complete.length / 2));
  if (size >= 3) {
    const total = (rows: Day[]) => rows.reduce((sum, d) => sum + d.views, 0);
    const prior = total(complete.slice(-2 * size, -size));
    const recent = total(complete.slice(-size));
    if (prior > 0) {
      const change = Math.round(100 * (recent - prior) / prior);
      notes.push({
        title: change ? `Views ${change > 0 ? "up" : "down"} ${Math.abs(change)}%` : "Views held steady",
        text: `${recent} views in the last ${size} full days compared with ${prior} in the preceding ${size}. ` +
          (change > 0 ? "Check the busiest day’s pages and repeat one promotion from that day." :
            "Try one new distribution channel this week and track sessions over the same weekdays."),
      });
    }
  }
  const feature = pages.filter(p => Object.hasOwn(ideas, p.page)).sort((a,b) => b.views - a.views)[0];
  if (feature) notes.push({
    title: `Promote ${pageName(feature.page)}`,
    text: `This tool drew ${feature.views} of ${views} page views. ${ideas[feature.page]}`,
  });
  const isolated = pages.filter(p => (p.solo ?? 0) >= 3 && p.page !== "signin" && p.page !== "profile")
    .sort((a,b) => b.solo! - a.solo!)[0];
  if (isolated) {
    notes.push({
      title: `Give ${pageName(isolated.page)} a next step`,
      text: `${isolated.solo} of ${isolated.sessions} sessions that visited this page saw no other page category. ` +
        (isolated.page === "puzzles" ? "Test a link to analyze the finished position." : "Test a direct link to the daily puzzle.") +
        " Check whether the share falls next week.",
    });
  } else if (sessions) {
    const signups = days.reduce((sum, d) => sum + d.signups, 0);
    notes.push({
      title: "Track new accounts",
      text: `${signups} new accounts and ${sessions} browser sessions in this period. Test a signup prompt after a completed game and compare new accounts per 100 sessions next week.`,
    });
  }
  return notes;
}

// Compare daily averages across equal windows, excluding today's partial UTC bucket.
export function compareActivity(days: Day[], metric: Exclude<keyof Day, "day">) {
  const size = Math.min(7, Math.floor((days.length - 1) / 2));
  if (size < 1) return null;
  const complete = days.slice(-2 * size - 1, -1);
  const average = (rows: Day[]) => rows.reduce((sum, d) => sum + d[metric], 0) / size;
  const before = average(complete.slice(0, size));
  const recent = average(complete.slice(size));
  return {size, before, recent, change: before ? Math.round(100 * (recent - before) / before) : null};
}

export function dailyFiguresCsv(days: Day[]) {
  return ["Date (UTC),Page views,Browser sessions,New accounts,Rated games",
    ...days.map(d => [d.day, d.views, d.sessions, d.signups, d.ratedGames].join(",")),
  ].join("\r\n");
}
