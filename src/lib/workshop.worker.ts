import {
  workshopIndex,
  type PublicGame,
  type Candidate,
  type Local,
  type Source,
} from "./workshopGames";
import type { Repertoire, WorkshopAccounts } from "./types";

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
  add: (g: PublicGame) => void,
  since: number,
) {
  const root =
    "https://api.chess.com/pub/player/" +
    encodeURIComponent(name.toLowerCase()) +
    "/games/";
  const { archives } = await (await request(root + "archives")).json();
  const firstMonth = new Date(since)
    .toISOString()
    .slice(0, 7)
    .replace("-", "/");
  for (const url of archives.reverse()) {
    if (
      typeof url !== "string" ||
      !url.toLowerCase().startsWith(root) ||
      url.slice(root.length) < firstMonth ||
      !/^\d{4}\/\d{2}$/.test(url.slice(root.length))
    )
      continue;
    const { games } = await (await request(url)).json();
    for (const g of games.reverse()) add(g);
  }
}

async function lichess(
  name: string,
  add: (g: PublicGame) => void,
  since: number,
) {
  const response = await request(
    "https://lichess.org/api/games/user/" +
      encodeURIComponent(name) +
      "?moves=true&clocks=false&evals=false&opening=false&finished=true" +
      (since ? "&since=" + since : ""),
  );
  if (!response.body) throw new Error("Game stream unavailable.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    pending += value ?? "";
    const lines = pending.split("\n");
    pending = done ? "" : lines.pop()!;
    for (const line of lines) if (line.trim()) add(JSON.parse(line));
    if (done) break;
  }
}

async function load({
  accounts,
  repertoire,
  local,
  since,
  reviewedKeys,
}: {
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
      await stream(
        name,
        (g) => {
          try {
            index.add(site, name, g);
          } catch {
            skipped++;
          }
          const count = index.totals[site];
          if (count % 100 === 1) progress();
          // Start checking recent games while long archives are still streaming.
          if (!preview && count >= 8) {
            preview = true;
            progress();
            self.postMessage({
              preview: repeated().slice(0, 24),
            });
          }
        },
        since,
      );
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
