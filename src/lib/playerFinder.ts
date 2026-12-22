export type Platform = "Chess.com" | "Lichess";
export type Account = { site: Platform; username: string; evidence: string; source: string };
export type RecordMatch = {
  id: number;
  name: string;
  title?: string;
  federation: string;
  standard?: number;
  rapid?: number;
  blitz?: number;
};
export type Publication = {
  name: string;
  source: string;
  fide?: string;
  university: string[];
  linkedin?: string;
  records: { label: string; url: string }[];
  accounts: Account[];
};
export type Club = { name: string; url: string; invite?: string };
export type Findings = {
  alternative?: string;
  records: RecordMatch[];
  publications: Publication[];
  accounts: Account[];
  clubs: Record<string, Club[]>;
  unavailable: string[];
};

// Keep explicitly delimited family names intact, including multi-word surnames.
export function pairingNames(raw: string) {
  const clean = raw
    .normalize("NFKC")
    .replace(/[，、،]/g, ",")
    .replace(/[‐‑–—]/g, "-")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:board|bd\.?)\s*)?#?\d+[.):\-]?\s+/i, "")
    .replace(/\s*(?:\[[^\]]*\]|\([^)]*\)|"[^"]*"|“[^”]*”)\s*/g, " ")
    .trim()
    .replace(/(?:[\s,]+(?:\d{3,8}|unrated|Unrated|UR|W?[GIFC]M|NM))+$/, "")
    .replace(/^(?:(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+)+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  let suffix = "";
  const parts = clean
    .split(",")
    .map((part) =>
      part
        .trim()
        .replace(/^(?:W?[GIFC]M|NM)\.?\s+/, "")
        .replace(/(?:^|\s+)(Jr\.?|Sr\.?|II|III|IV|V)$/i, (match, value) => {
          if (
            value.toUpperCase() === "V" &&
            (!match.startsWith(" ") || part.trim().split(" ").length < 3)
          )
            return match;
          suffix = value;
          return "";
        })
        .trim(),
    )
    .filter(Boolean);
  let given: string[], family: string[];
  if (parts.length > 1) {
    family = parts[0].split(" ");
    given = parts.slice(1).join(" ").split(" ");
  } else {
    const words = (parts[0] || "").split(" ");
    const upper = words.findIndex((word) => /\p{Ll}/u.test(word));
    if (upper > 0 && words.slice(0, upper).every((w) => /^\p{Lu}{2,}$/u.test(w))) {
      family = words.slice(0, upper);
      given = words.slice(upper);
    } else {
      let start = words.length - 1;
      while (
        start > 1 &&
        /^(?:de|del|da|di|dos|du|la|le|van|von|der|den|al|bin|el|st\.?)$/i.test(words[start - 1])
      )
        start--;
      given = words.slice(0, start);
      family = words.slice(start);
    }
  }
  const full = [...given, ...family, suffix].filter(Boolean).join(" ");
  const short = [given[0], ...family].filter(Boolean).join(" ");
  return { full, short };
}

function key(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function sameName(a: string, b: string) {
  const tokens = (s: string) => key(s).split(" ").sort().join(" ");
  return tokens(a) === tokens(b);
}
export function profileUrl(site: Platform, username: string) {
  return (
    (site === "Chess.com" ? "https://www.chess.com/member/" : "https://lichess.org/@/") +
    encodeURIComponent(username)
  );
}

export function linkedAccounts(links: string[], evidence: string, source: string) {
  const found: Account[] = [];
  for (const link of links) {
    const match =
      /^https?:\/\/(?:www\.)?(chess\.com\/member|lichess\.org\/@)\/([\w-]{2,50})\/?(?:[?#].*)?$/i.exec(
        link,
      );
    if (!match) continue;
    const site = match[1].toLowerCase().startsWith("chess") ? "Chess.com" : "Lichess";
    found.push({ site, username: match[2], evidence, source });
  }
  return [...new Map(found.map((a) => [a.site + a.username.toLowerCase(), a])).values()];
}

export function clubResults(
  school: string,
  teams: { id: string; name: string; description?: string }[],
): Club[] {
  return teams
    .filter((t) => /^[\w-]+$/.test(t.id) && (" " + key(t.name) + " ").includes(" " + key(school) + " "))
    .slice(0, 3)
    .map((t) => {
      const code = t.description?.match(
        /https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)([\w-]{2,64})(?=[\s.,!?)\]#\/]|$)/i,
      )?.[1];
      return {
        name: t.name,
        url: "https://lichess.org/team/" + t.id,
        invite: code ? "https://discord.gg/" + code : undefined,
      };
    });
}

type Claim = { rank: string; mainsnak: { datavalue?: { value: string | { id: string } } } };
type Entity = {
  id: string;
  labels?: { en?: { value: string } };
  claims?: Record<string, Claim[]>;
  sitelinks?: { enwiki?: { title: string } };
};
function values(item: Entity, property: string) {
  return (item.claims?.[property] || []).flatMap((c) => {
    const value = c.mainsnak.datavalue?.value;
    if (!value || c.rank === "deprecated") return [];
    return typeof value === "string" ? [value] : value.id ? [value.id] : [];
  });
}

export async function findPlayer(raw: string, signal: AbortSignal, update: (data: Findings) => void) {
  const { full, short } = pairingNames(raw);
  let name = full;
  const data: Findings = { records: [], publications: [], accounts: [], clubs: {}, unavailable: [] };
  const publish = () => {
    if (signal.aborted) return;
    // Prefer the sourced entry when two directories list the same handle.
    const published = data.publications.flatMap((p) => p.accounts);
    const accounts = data.accounts.filter(
      (a) =>
        !published.some(
          (p) => p.site === a.site && p.username.toLowerCase() === a.username.toLowerCase(),
        ),
    );
    update({ ...data, accounts });
  };
  async function read<T>(source: string, url: string): Promise<T | undefined> {
    try {
      if (signal.aborted || data.unavailable.includes(source)) return;
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
        referrerPolicy: "no-referrer",
        credentials: "omit",
        cache: "no-store",
      });
      if (response.status === 404 && (source === "Chess.com" || source === "Lichess")) return;
      if (response.status === 429 && url.startsWith("https://lichess.org/")) {
        data.unavailable = [
          ...new Set([...data.unavailable, "Lichess", "FIDE search", "Club directory"]),
        ];
        publish();
        return;
      }
      if (!response.ok) throw Error();
      const body = await response.json();
      if (!body || body.error) throw Error();
      return body;
    } catch {
      if (!signal.aborted && !data.unavailable.includes(source)) {
        data.unavailable = [...data.unavailable, source];
        publish();
      }
    }
  }
  function add(accounts: Account[]) {
    const all = new Map(data.accounts.map((a) => [a.site + a.username.toLowerCase(), a]));
    for (const account of accounts) all.set(account.site + account.username.toLowerCase(), account);
    data.accounts = [...all.values()];
    publish();
  }
  // A matching handle alone is insufficient. Require the name on the public profile too.

  async function chess() {
    const handle = key(name).replaceAll(" ", "");
    if (!/^[a-z][a-z0-9]{2,29}$/.test(handle)) return;
    const result = await read<{ name?: string; username: string }>(
      "Chess.com",
      "https://api.chess.com/pub/player/" + handle,
    );
    if (result?.name && sameName(result.name, name) && result.username?.toLowerCase() === handle)
      add([
        {
          site: "Chess.com",
          username: result.username,
          evidence: "Matching public name",
          source: profileUrl("Chess.com", result.username),
        },
      ]);
  }
  async function lichess() {
    const handle = key(name).replaceAll(" ", "");
    const records = await read<RecordMatch[]>(
      "FIDE search",
      "https://lichess.org/api/fide/player?q=" + encodeURIComponent(name),
    );
    if (Array.isArray(records)) {
      data.records = [...new Map([...data.records, ...records].map((r) => [r.id, r])).values()]
        .filter((r) => Number.isInteger(r.id) && r.name)
        .sort((a, b) => Number(sameName(b.name, name)) - Number(sameName(a.name, name)))
        .slice(0, 10);
      publish();
    }
    if (!/^[a-z][a-z0-9]{2,29}$/.test(handle) || signal.aborted) return;
    const result = await read<{ username: string; profile?: { realName?: string; links?: string } }>(
      "Lichess",
      "https://lichess.org/api/user/" + handle + "?trophies=false&ratingHistory=false",
    );
    if (
      result?.profile?.realName &&
      sameName(result.profile.realName, name) &&
      result.username.toLowerCase() === handle
    ) {
      const source = profileUrl("Lichess", result.username);
      add([
        { site: "Lichess", username: result.username, evidence: "Matching public name", source },
        ...linkedAccounts(result.profile.links?.split(/\s+/) || [], "Linked on Lichess", source),
      ]);
    }
  }
  const wiki = "https://www.wikidata.org/w/api.php?format=json&origin=*&";
  async function entities(ids: string[], props: string) {
    if (!ids.length) return {};
    const result = await read<{ entities: Record<string, Entity> }>(
      "Wikidata",
      wiki +
        "action=wbgetentities&languages=en&sitefilter=enwiki&props=" +
        props +
        "&ids=" +
        encodeURIComponent(ids.join("|")),
    );
    return result?.entities || {};
  }
  async function publications() {
    const result = await read<{ search: { id: string; label: string; match?: { text: string } }[] }>(
      "Wikidata",
      wiki + "action=wbsearchentities&language=en&limit=10&search=" + encodeURIComponent(name),
    );
    const hits =
      result?.search
        ?.filter(
          (h) =>
            h.label &&
            (sameName(h.label, name) || sameName(h.match?.text || "", name)) &&
            /^Q\d+$/.test(h.id),
        )
        .slice(0, 5) || [];
    const items = await entities(
      hits.map((h) => h.id),
      "claims|sitelinks|labels",
    );
    // Restrict enrichment to people with a published chess identity.
    const players = Object.values(items).filter(
      (e) =>
        ["P1440", "P3654", "P8976", "P3558", "P11065"].some((p) => values(e, p).length) ||
        values(e, "P106").includes("Q10873124"),
    );
    const schools = await entities(
      [...new Set(players.flatMap((e) => values(e, "P69")))].slice(0, 20),
      "labels",
    );
    for (const item of players) {
      if (signal.aborted) return;
      const title = item.sitelinks?.enwiki?.title;
      const linkedin = values(item, "P6634")[0];
      const source = "https://www.wikidata.org/wiki/" + item.id;
      // P11065 identifies a Chess.com biography, not the member username (P3654).
      const records = [
        ["P3558", "US Chess", "https://www.uschess.org/msa/MbrDtlMain.php?"],
        ["P11065", "Chess.com biography", "https://www.chess.com/players/"],
        ["P1665", "Chessgames", "https://www.chessgames.com/perl/chessplayer?pid="],
        ["P3314", "365Chess", "https://www.365chess.com/players/"],
      ].flatMap(([id, label, base]) =>
        values(item, id)
          .slice(0, 1)
          .map((value) => ({ label, url: base + encodeURIComponent(value) })),
      );
      const entry: Publication = {
        name: item.labels?.en?.value || name,
        source,
        records,
        fide: values(item, "P1440").find((v) => /^\d+$/.test(v)),
        university: values(item, "P69")
          .map((id) => schools[id]?.labels?.en?.value || "")
          .filter((s) =>
            /university|college|universit[éä]|universidad|institute of technology|polytechnic/i.test(s),
          ),
        linkedin:
          linkedin && /^[\w-]+$/.test(linkedin) ? "https://www.linkedin.com/in/" + linkedin : undefined,
        accounts: linkedAccounts(
          [
            ...values(item, "P3654").map((u) => profileUrl("Chess.com", u)),
            ...values(item, "P8976").map((u) => profileUrl("Lichess", u)),
          ],
          "Listed on Wikidata",
          source,
        ),
      };
      data.publications = [...data.publications, entry];
      publish();
      if (title && new Set(entry.accounts.map((a) => a.site)).size < 2) {
        const article = await read<{ query: { pages: { extlinks?: { url: string }[] }[] } }>(
          "Wikipedia",
          "https://en.wikipedia.org/w/api.php?origin=*&action=query&format=json&formatversion=2&prop=extlinks&ellimit=500&titles=" +
            encodeURIComponent(title),
        );
        const links = article?.query?.pages?.[0]?.extlinks?.map((l) => l.url) || [];
        const extra = linkedAccounts(
          links,
          "Article link · verify player",
          "https://en.wikipedia.org/wiki/" + encodeURIComponent(title),
        ).filter((a) => !entry.accounts.some((known) => known.site === a.site));
        if (extra.length) {
          data.publications = data.publications.map((p) =>
            p === entry ? { ...p, accounts: [...entry.accounts, ...extra] } : p,
          );
          publish();
        }
      }
    }
  }
  const sources = ["Chess.com", "Lichess", "Wikidata"];
  async function run() {
    const statuses = await Promise.allSettled([chess(), lichess(), publications()]);
    statuses.forEach((status, index) => {
      if (status.status === "rejected" && !data.unavailable.includes(sources[index]))
        data.unavailable = [...data.unavailable, sources[index]];
    });
    publish();
  }
  await run();
  if (
    !signal.aborted &&
    short !== full &&
    !data.accounts.length &&
    !data.publications.length &&
    short.includes(" ")
  ) {
    name = short;
    data.alternative = short;
    publish();
    await run();
  }
  if (data.unavailable.includes("Club directory")) return;
  for (const school of [...new Set(data.publications.flatMap((p) => p.university))].slice(0, 3)) {
    if (signal.aborted) return;
    const teams = await read<{
      currentPageResults: { id: string; name: string; description?: string }[];
    }>("Club directory", "https://lichess.org/api/team/search?text=" + encodeURIComponent(school));
    if (!teams) break;
    data.clubs = { ...data.clubs, [school]: clubResults(school, teams.currentPageResults || []) };
    publish();
  }
}
