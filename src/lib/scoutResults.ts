import { createContext } from "react";
import { readPart } from "./importProgress";

export const ScoutResults = createContext<string | undefined>(undefined);

// Reads never extend the original search window.
export function recentResult<T>(id: string, part: string) {
  return readPart<T>(id, part, 30 * 60_000);
}
