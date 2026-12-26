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

async function load({
  job,
  accounts,
  repertoire,
  local,
  since,
  reviewedKeys,
}: {
  job: string;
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
  index.releaseSingles();
  const queue = repeated().reverse();
  index.queue.clear();
  self.postMessage({
    totals: index.totals,
    errors,
    deviations: [...index.deviations.values()],
    size: queue.length,
  });
  self.onmessage = () => {
    self.postMessage({ batch: queue.splice(-128).reverse() });
  };
}
self.onmessage = ({ data }) => {
  void load(data).catch(() => self.postMessage({ failed: true }));
};
