import { useEffect } from "react";
import { online } from "./online";

let sessionId: string | undefined;
let previousLocation: string | undefined;
let regionLookup: Promise<string | undefined> | undefined;

async function lookupRegion(client: NonNullable<typeof online>) {
  try {
    const { data } = await client.functions.invoke("traffic-region", { timeout: 1800 });
    if (typeof data?.region === "string" && data.region) return data.region as string;
  } catch {
    // Keep recording visits if the location service is unavailable.
  }
}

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
    const visit = { p_session: sessionId, p_page: page, p_arizona: arizona };
    regionLookup ??= lookupRegion(client);
    void regionLookup.then(async region => {
      const { error } = await client.rpc("record_site_page", { ...visit, p_region: region });
      // The frontend and database can deploy in either order.
      if (region && error?.code === "PGRST202") await client.rpc("record_site_page", visit);
    }).catch(() => {});
  }, [page, detail, authReady]);
}
