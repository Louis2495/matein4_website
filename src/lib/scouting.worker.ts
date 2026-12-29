import { scout, indexScoutGames } from "./scouting";

type Request =
  | { type: "source"; games: Parameters<typeof scout>[0]; openings: Parameters<typeof scout>[2]; side: string }
  | { type: "filter"; id: number; opening: string[]; family: string };

let source: Extract<Request, { type: "source" }> | undefined;
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === "source") {
    source = { ...data, games: indexScoutGames(data.games) };
    return;
  }
  if (!source) throw Error("Missing scouting data");
  const report = scout(source.games, source.side, source.openings, data.opening, data.family);
  self.postMessage({ id: data.id, report });
};
