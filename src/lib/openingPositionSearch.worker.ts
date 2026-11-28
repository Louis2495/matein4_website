import { findOpeningPositions } from "./openingPositionSearch";
import type { Opening } from "./types";

self.onmessage = ({ data }: MessageEvent<{ fen: string; openings: Opening[] }>) => {
  self.postMessage(findOpeningPositions(data.fen, data.openings));
};
