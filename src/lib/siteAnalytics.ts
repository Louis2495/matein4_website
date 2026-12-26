import { useEffect } from "react";
import { online } from "./online";

let sessionId: string | undefined;
let previousLocation: string | undefined;
let regionLookup: Promise<string | undefined> | undefined;

async function lookupRegion(client: NonNullable<typeof online>) {
  try {
    const { data } = await client.functions.invoke("traffic-region", {
      timeout: 1800,
    });
    if (typeof data?.region === "string" && data.region)
      return data.region as string;
  } catch {
    // Keep recording visits if the location service is unavailable.
  }
}

export function useSitePageTracking(
  page: string,
  detail: string,
  authReady: boolean,
) {
  useEffect(() => {
    if (authReady) trackPage(page, detail);
  }, [page, detail, authReady]);
}

// Persist a coarse first-touch label for this tab. Never send raw URLs or tags.
function sourceForSession() {
  const key = "matein4-traffic-source";
  const channels = ["club", "share", "newsletter", "reddit", "social"];
  try {
    const prior = sessionStorage.getItem(key);
    if (prior && [...channels, "search", "referral", "direct"].includes(prior))
      return prior;
  } catch {}
  const tag = new URLSearchParams(location.search).get("utm_source");
  let source = "direct";
  if (tag && channels.includes(tag)) source = tag;
  else if (document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.origin !== location.origin) {
        const host = ref.hostname;
        source =
          /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|brave\.com)$/.test(
            host,
          )
            ? "search"
            : /(^|\.)reddit\.com$/.test(host)
              ? "reddit"
              : /(^|\.)(facebook\.com|instagram\.com|t\.co|youtube\.com|discord\.com|x\.com)$/.test(
                    host,
                  )
                ? "social"
                : "referral";
      }
    } catch {}
  }
  try {
    sessionStorage.setItem(key, source);
  } catch {}
  return source;
}

export function trackPage(page: string, detail = "") {
  const client = online;
  if (!client || !globalThis.crypto?.randomUUID) return;
  const location = JSON.stringify([page, detail]);
  if (previousLocation === location) return;
  previousLocation = location;
  if (page === "profile" && (detail === "admin" || detail === "analytics"))
    return;

  if (!sessionId) {
    try {
      const key = "matein4-analytics-session";
      sessionId = sessionStorage.getItem(key) || crypto.randomUUID();
      sessionStorage.setItem(key, sessionId);
    } catch {
      sessionId ??= crypto.randomUUID();
    }
  }
  const arizona =
    Intl.DateTimeFormat().resolvedOptions().timeZone === "America/Phoenix";
  const visit = { p_session: sessionId, p_page: page === "workshop" ? "learn" : page, p_arizona: arizona };
  const p_source = sourceForSession();
  regionLookup ??= lookupRegion(client);
  void regionLookup
    .then(async (region) => {
      const { error } = await client.rpc("record_site_page", {
        ...visit,
        p_region: region,
        p_source,
      });
      // The frontend and database can deploy in either order.
      if (error?.code === "PGRST202")
        await client.rpc("record_site_page", { ...visit, p_region: region });
    })
    .catch(() => {});
}
