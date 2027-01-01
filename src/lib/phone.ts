// The app installs its bridge before the website module runs.
export const phoneApp = typeof window !== "undefined" && "Matein4Native" in window;

function firstUse() {
  if (!phoneApp) return;
  try {
    const key = "matein4-first-use";
    const stored = Number(localStorage.getItem(key));
    if (stored > 0 && stored <= Date.now()) return stored;
    const now = Date.now();
    localStorage.setItem(key, String(now));
    return now;
  } catch { return; }
}
export const firstUseDate = firstUse();

// A single-use annotation lets the next touch draw without a mouse modifier.
export type PhoneMark = "mark" | "markBlue" | "markRed" | "markGold";
export let pendingMark: PhoneMark | undefined;
export function selectMark(mark?: PhoneMark) {
  pendingMark = mark;
  window.dispatchEvent(new Event("matein4-mark"));
}
