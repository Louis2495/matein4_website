import { displayMatches, isHandleQuery, key, mentionsName } from "../../../src/lib/detectiveNames.ts";

type Entry = { username: string; words: string[] };
export type BioStore = {
  lookup(words: string[]): Promise<string[]>;
  refresh(entries: Entry[]): Promise<void>;
};
const encode = new TextEncoder();
const handle = /^[a-z0-9][a-z0-9_-]{1,29}$/i;
let pausedUntil = 0;
let singleOnlyUntil = 0;

export function wordDigest(secret: string, site: string) {
  const signingKey = crypto.subtle.importKey(
    "raw",
    encode.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return async function digest(word: string) {
    const bytes = await crypto.subtle.sign(
      "HMAC",
      await signingKey,
      encode.encode("detective:" + site + ":" + word),
    );
    return Array.from(new Uint8Array(bytes, 0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  };
}
export function createBioSearch(store: BioStore, secret: string) {
  const digest = wordDigest(secret, "lichess");
  return async (full: string, short: string, leads: string[], signal: AbortSignal) => {
    const words = isHandleQuery(full) ? [full.toLowerCase()] : key(short).split(" ").filter(Boolean);
    if (!words.length || Date.now() < pausedUntil) throw Error("Unavailable");
    const previous = await store.lookup(await Promise.all(words.slice(0, 8).map(digest)));
    const ids = [
      ...new Set(
        [...previous, ...leads]
          .filter((id) => typeof id === "string" && handle.test(id))
          .map((id) => id.toLowerCase()),
      ),
    ].slice(0, 30);
    const entries: Entry[] = [];
    const matches: string[] = [];
    let checked = 0;
    async function record(id: string, bio: string, display = "") {
      if (!isHandleQuery(full) && displayMatches(display, full, short)) matches.push(id);
      if (bio.trim()) {
        checked++;
        if (!matches.includes(id) && mentionsName(bio, full, short)) matches.push(id);
      }
      const tokens = new Set([
        ...key(display).split(" "),
        ...key(bio).split(" "),
        ...(bio
          .normalize("NFKC")
          .toLowerCase()
          .match(/[a-z0-9_-]+/g) ?? []),
      ]);
      entries.push({
        username: id,
        words: await Promise.all([...tokens].filter(Boolean).slice(0, 120).map(digest)),
      });
    }
    async function request(path: string, body?: string) {
      const res = await fetch("https://lichess.org/api/" + path, {
        method: body ? "POST" : "GET",
        body,
        signal,
        redirect: "error",
        headers: {
          "Content-Type": "text/plain",
          "User-Agent": "Matein4Detective/1.0 (+https://matein4.com/)",
        },
      });
      if (res.status === 429) {
        pausedUntil = Date.now() + 60000;
        throw Error("Rate limited");
      }
      return res;
    }
    type User = {
      username: string;
      disabled?: boolean;
      profile?: { bio?: string; realName?: string; firstName?: string; lastName?: string };
    };
    function display(user: User) {
      if (user.disabled) return "";
      return (
        user.profile?.realName ||
        [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(" ")
      );
    }
    function bio(user: User) {
      return !user.disabled && typeof user.profile?.bio === "string"
        ? user.profile.bio.slice(0, 2000)
        : "";
    }
    // Fetch only public candidates for this search, one request at a time.
    if (ids.length && Date.now() >= singleOnlyUntil) {
      const res = await request("users?profile=true", ids.join(","));
      if (res.status === 401 || res.status === 403) singleOnlyUntil = Date.now() + 3600000;
      else {
        if (!res.ok) throw Error("Bulk lookup failed");
        const users: User[] = await res.json();
        if (!Array.isArray(users)) throw Error("Malformed users");
        for (const user of users) {
          const id = user?.username?.toLowerCase();
          if (ids.includes(id) && !entries.some((e) => e.username === id))
            await record(id, bio(user), display(user));
        }
      }
    }
    if (Date.now() < singleOnlyUntil) {
      for (const id of ids.slice(0, 6)) {
        const res = await request("user/" + id + "?trophies=false&ratingHistory=false");
        if (res.status === 404) {
          await record(id, "");
          continue;
        }
        if (!res.ok) throw Error("Lookup failed");
        const user: User = await res.json();
        if (user.username?.toLowerCase() === id) await record(id, bio(user), display(user));
      }
    }
    if (entries.length) await store.refresh(entries);
    return {
      matches,
      checked,
      profiles: entries.length,
      rediscovered: matches.filter((id) => previous.includes(id)).length,
    };
  };
}
