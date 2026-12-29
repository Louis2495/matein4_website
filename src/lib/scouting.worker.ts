import { prepareScout, indexScoutGames } from "./scouting";

type Request =
  | { type: "source"; games: Parameters<typeof prepareScout>[0]; openings: Parameters<typeof prepareScout>[2]; side: string }
  | { type: "filter"; id: number; opening: string[]; family: string };

let reportFor: ReturnType<typeof prepareScout> | undefined;
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === "source") {
    reportFor = prepareScout(indexScoutGames(data.games), data.side, data.openings);
    return;
  }
  if (!reportFor) throw Error("Missing scouting data");
  const report = reportFor(data.opening, data.family);
  self.postMessage({ id: data.id, report });
};
