import {
  federationId,
  parseFIDEProfile,
  parseUSChessMember,
  type FederationProfile,
} from "../../../src/lib/federations.ts";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const cache = new Map<string, { until: number; record: FederationProfile }>();
// US Chess search returns MemberDetail records. Names only narrow the search.
// Only the federation-issued ID can establish the link.
async function findUSChess(id: string, name: string) {
  const parts = name.normalize("NFD").replace(/\p{M}/gu, "").split(/[,\s]+/).filter(Boolean);
  const [surname, given] = parts;
  if (!given) return;
  const queries = [...new Set([given + " " + surname, surname + ", " + given, surname])];
  const signal = AbortSignal.timeout(9000);
  for (const query of queries) {
    const params = new URLSearchParams({ Fuzzy: query, SortBy: "Name", Dir: "Asc", Offset: "0", Size: "50" });
    const response = await fetch("https://ratings-api.uschess.org/api/v1/members?" + params, {
      signal, headers: { Accept: "application/json", "User-Agent": "Matein4/1.0 (https://matein4.com)" },
    });
    if (!response.ok) return;
    const { items } = await response.json();
    if (!Array.isArray(items)) return;
    const matches = items.filter(entry => String(entry?.fideId ?? "").replace(/^0+/, "") === id);
    if (matches.length > 1) return;
    if (matches.length && /^\d{8}$/.test(String(matches[0].id)))
      return parseUSChessMember(matches[0], String(matches[0].id));
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST")
    return new Response(JSON.stringify({ error: "Use POST." }), {
      status: 405,
      headers,
    });
  try {
    const body = await req.json();
    if (!["fide", "uscf"].includes(body.kind) || typeof body.id !== "string")
      throw Error("Invalid federation request.");
    const kind = body.kind as "fide" | "uscf",
      id = federationId(kind, body.id);
    if (!id) throw Error("Member ID is required.");
    const reverse = kind === "fide" && body.linked === true;
    const key = (reverse ? "linked" : kind) + ":" + id,
      cached = cache.get(key);
    if (cached && cached.until > Date.now())
      return new Response(JSON.stringify(cached.record), { headers });
    if (reverse) {
      if (typeof body.name !== "string" || body.name.length > 120) throw Error("Invalid player name.");
      const linked = await findUSChess(id, body.name);
      if (linked && cache.size < 500) cache.set(key, { until: Date.now() + 6 * 3600000, record: linked });
      return new Response(JSON.stringify(linked ?? null), { headers });
    }
    const response = await fetch(
      kind === "fide"
        ? `https://lichess.org/api/fide/player/${id}`
        : `https://ratings-api.uschess.org/api/v1/members/${id}`,
      {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: "application/json", "User-Agent": "Matein4/1.0 (https://matein4.com)" },
      },
    );
    if (response.status === 404) throw Error("Federation member not found. Check the ID.");
    if (!response.ok) throw Error(`Federation record unavailable (${response.status}).`);
    const record =
      kind === "fide"
        ? parseFIDEProfile(await response.json(), id)
        : parseUSChessMember(await response.json(), id);
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, { until: Date.now() + 6 * 3600000, record });
    return new Response(JSON.stringify(record), { headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400,
      headers,
    });
  }
});
