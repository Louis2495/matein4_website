import { scout } from "./scouting";

self.onmessage = ({ data }) => {
  self.postMessage(
    scout(data.games, data.side, data.openings, data.plan, data.opening),
  );
};
