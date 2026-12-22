import { useEffect } from "react";
import { online } from "./online";

let sessionId: string | undefined;
let previousLocation: string | undefined;

export function useSitePageTracking(page: string, detail: string, authReady: boolean) {
  useEffect(() => {
    const client = online;
    if (!client || !authReady || !globalThis.crypto?.randomUUID) return;
    const location = JSON.stringify([page, detail, authReady]);
    if (previousLocation === location) return;
    previousLocation = location;
    if (page === "profile" && (detail === "admin" || detail === "analytics")) return;

    if (!sessionId) {
      try {
        const key = "matein4-analytics-session";
        sessionId = sessionStorage.getItem(key) || crypto.randomUUID();
        sessionStorage.setItem(key, sessionId);
      } catch {
        sessionId ??= crypto.randomUUID();
      }
    }
    const arizona = Intl.DateTimeFormat().resolvedOptions().timeZone === "America/Phoenix";
    void client.rpc("record_site_page", { p_session: sessionId, p_page: page, p_arizona: arizona }).then(undefined, () => {});
  }, [page, detail, authReady]);
}
