import {
  workshopIndex,
  type PublicGame,
  type ImportedGame,
  type Candidate,
  type Local,
  type Source,
} from "./workshopGames";
import type { Repertoire, WorkshopAccounts } from "./types";

import { readPart, writePart, streamLichess } from "./importProgress";

function order(a: Candidate, b: Candidate) {
  return (
    b.count - a.count ||
    b.priority - a.priority ||
    b.game.created - a.game.created
  );
}

async function request(url: string) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: {
      Accept: url.startsWith("https://lichess.org/")
        ? "application/x-ndjson"
        : "application/json",
    },
  });
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? "Rate limited. Try again later."
        : response.status === 404
          ? "Username not found."
          : "Could not load games.",
    );
  return response;
}

async function chesscom(
  name: string,
  add: (g: PublicGame) => ImportedGame | undefined,
  restore: (games: ImportedGame[]) => void,
  job: string,
  since: number,
) {
  const root =
    "https://api.chess.com/pub/player/" +
    encodeURIComponent(name.toLowerCase()) +
    "/games/";
  const archives: string[] = await readPart<string[]>(job,"archives") ??
    (await (await request(root + "archives")).json()).archives.map((url: string) =>
      typeof url === "string" && url.toLowerCase().startsWith(root) ? url.slice(root.length) : "");
  await writePart(job,"archives",archives);
  const firstMonth = new Date(since)
    .toISOString()
    .slice(0, 7)
    .replace("-", "/");
  for (const month of archives.reverse()) {
    if (month < firstMonth || !/^\d{4}\/\d{2}$/.test(month)) continue;
    const saved = await readPart<ImportedGame[]>(job,month);
    if (saved) { restore(saved); continue; }
    const { games } = await (await request(root + month)).json();
    const records: ImportedGame[] = [];
    for (const g of games.reverse()) {
      const record = add(g);
      if (record) records.push(record);
    }
    await writePart(job,month,records);
  }
}

async function lichess(
  name: string,
  add: (g: PublicGame) => ImportedGame | undefined,
  restore: (games: ImportedGame[]) => void,
  job: string,
  since: number,
) {
  await streamLichess<PublicGame,ImportedGame>(job, until => request(
    "https://lichess.org/api/games/user/" + encodeURIComponent(name) +
      "?moves=true&clocks=false&evals=false&opening=false&finished=true" +
      (since ? "&since=" + since : "") + (until ? "&until=" + until : ""),
  ), async rows => rows.flatMap(row => add(row) ?? []), restore);
}

// Recheck recent results without replaying the entire archive on every poll.
// The overlap catches games started before the first scan but finished later.
async function recentGames(
  accounts: WorkshopAccounts, ids: Set<string>, since: number, started: number,
) {
  const cutoff = Math.max(since, started - 86400000);
  const recent = workshopIndex([], since);
  const additions: ImportedGame[] = [];
  const errors: string[] = [];
  function accept(site: Source, name: string, row: PublicGame) {
    const id = site === "Chess.com" ? row.url : row.id;
    if (!id || ids.has(site + ":" + id)) return;
    try {
      const game = recent.add(site, name, row);
      if (game) additions.push(game);
    } catch { /* Skip malformed records without losing the rest of the update. */ }
  }
  async function chess(name: string) {
    const root = "https://api.chess.com/pub/player/" + encodeURIComponent(name.toLowerCase()) + "/games/";
    const { archives } = await (await request(root + "archives")).json();
    const month = new Date(cutoff).toISOString().slice(0, 7).replace("-", "/");
    for (const url of archives) {
      if (typeof url !== "string" || !url.toLowerCase().startsWith(root)) continue;
      const key = url.slice(root.length);
      if (!/^\d{4}\/\d{2}$/.test(key) || key < month) continue;
      const { games } = await (await request(root + key)).json();
      for (const row of games) accept("Chess.com", name, row);
    }
  }
  async function lichessUpdates(name: string) {
    const response = await request("https://lichess.org/api/games/user/" + encodeURIComponent(name) +
      "?moves=true&clocks=false&evals=false&opening=false&finished=true&since=" + cutoff);
    for (const line of (await response.text()).split("\n")) {
      if (line.trim()) accept("Lichess", name, JSON.parse(line));
    }
  }
  await Promise.all([
    accounts.chesscom && chess(accounts.chesscom).catch(() => errors.push("Chess.com · Update failed.")),
    accounts.lichess && lichessUpdates(accounts.lichess).catch(() => errors.push("Lichess · Update failed.")),
  ]);
  return { additions, errors };
}

async function load({
  job,
  started,
  accounts,
  repertoire,
  local,
  since,
  reviewedKeys,
}: {
  job: string;
  started: number;
  accounts: WorkshopAccounts;
  repertoire: Repertoire[];
  local: Local[];
  since: number;
  reviewedKeys: Set<string>;
}) {
  const index = workshopIndex(repertoire, since, reviewedKeys);
  const repeated = () => [...index.queue.values()].sort(order);
  const errors: string[] = [];
  let preview = false;
  function progress() {
    self.postMessage({
      totals: index.totals,
      errors,
      deviations: [...index.deviations.values()],
    });
  }
  for (const game of local)
    try {
      index.local(game);
    } catch {
      /* Ignore incomplete local records. */
    }
  async function receive(
    site: Source,
    name: string | undefined,
    stream: typeof chesscom,
  ) {
    if (!name) return;
    let skipped = 0;
    try {
      function notify() {
        const count = index.totals[site];
        if (count <= 8 || count % 100 === 1) progress();
        if (!preview && count >= 8) {
          preview = true;
          self.postMessage({ preview: repeated().slice(0, 24) });
        }
      }
      await stream(name, g => {
        try {
          const record = index.add(site, name, g);
          if (record) notify();
          return record;
        } catch { skipped++; }
      }, games => {
        for (const game of games) {
          index.restore(game);
          notify();
        }
      }, job, since);
    } catch (error) {
      errors.push(
        site +
          " · " +
          (error instanceof TypeError
            ? "Connection failed."
            : (error as Error).message),
      );
    }
    if (skipped)
      errors.push(site + " · " + skipped + " unreadable games skipped");
    progress();
  }
  await Promise.all([
    receive("Chess.com", accounts.chesscom, chesscom),
    receive("Lichess", accounts.lichess, lichess),
  ]);
  const extra = await readPart<ImportedGame[]>(job, "updates") ?? [];
  for (const game of extra) index.restore(game);
  index.releaseSingles();
  const queue = repeated().reverse();
  index.queue.clear();
  self.postMessage({
    totals: index.totals,
    errors,
    deviations: [...index.deviations.values()],
    size: queue.length,
  });
  listen(queue, index.ids, accounts, job, since, started, extra);
}

// Keep just game IDs and the small update batch once the queue drains.
function listen(queue: Candidate[], ids: Set<string>, accounts: WorkshopAccounts,
  job: string, since: number, started: number, extra: ImportedGame[]) {
  self.onmessage = async ({data}) => {
    if (data === "next") {
      self.postMessage({ batch: queue.splice(-128).reverse() });
      return;
    }
    const { additions, errors } = await recentGames(accounts, ids, since, started);
    if (additions.length) await writePart(job, "updates", [...extra, ...additions]);
    self.postMessage({ refreshed: true, changed: additions.length > 0, errors });
  };
}
self.onmessage = ({ data }) => {
  void load(data).catch(() => self.postMessage({ failed: true }));
};
