import { detective } from "./handler.ts";
Deno.test("only public directory candidates and bios supply results", async () => {
  const saved = globalThis.fetch;
  const visited: string[] = [];
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      visited.push(url.pathname);
      if (url.origin !== "https://www.chess.com") throw Error("unexpected host");
      if (url.pathname === "/robots.txt")
        return new Response("User-agent: *\nDisallow: /member/blocked");
      const html =
        url.pathname === "/members/search"
          ? '<main><a href="/member/JAdams2001">JAdams2001</a><a href="/member/chessplayer">Chessplayer</a><a href="/member/blocked">blocked</a><a href="https://example.org/member/unrelated">External</a></main>'
          : url.pathname === "/member/chessplayer"
            ? '<div class="profile-bio">My name is <b>John Adams</b>.</div>'
            : '<div class="profile-bio">I enjoy chess.</div><div>John Adams</div>';
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    };
    const request = new Request("https://test.example/detective", {
      method: "POST",
      headers: { origin: "https://matein4.com" },
      body: JSON.stringify({ name: "John Adams", handles: ["../../private", "random"] }),
    });
    const response = await detective(request);
    const body = await response.json();
    if (
      body.unavailable ||
      body.candidates.length !== 2 ||
      !body.candidates.find((c: { username: string }) => c.username === "chessplayer")?.bioMatch ||
      body.candidates.find((c: { username: string }) => c.username === "jadams2001")?.bioMatch ||
      visited.includes("/member/blocked") ||
      visited.includes("/member/random")
    )
      throw Error(JSON.stringify({ body, visited }));
  } finally {
    globalThis.fetch = saved;
  }
});

Deno.test("a failed directory request still checks known profiles independently", async () => {
  const saved = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
      if (pathname === "/members/search") return new Response(null, { status: 503 });
      const bio = pathname === "/member/jadams1" ? "John M. Adams" : "Hello, I'm John";
      return new Response(`<div class="member-about-content">${bio}</div>`, {
        headers: { "content-type": "text/html" },
      });
    };
    const result = await detective(
      new Request("https://test.example/detective", {
        method: "POST",
        headers: { origin: "https://matein4.com" },
        body: JSON.stringify({ name: "John Adams", handles: ["JAdams1", "JAdams2"] }),
      }),
    );
    const data = await result.json();
    if (!data.candidates[0].bioMatch || !data.candidates[1].partial || data.checked !== 2)
      throw Error(JSON.stringify(data));
  } finally {
    globalThis.fetch = saved;
  }
});

Deno.test("a long initial list does not crowd out username and public name matches", async () => {
  const saved = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const { pathname, searchParams } = new URL(String(input));
      if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
      const list =
        searchParams.get("keyword") === "John Adams"
          ? Array.from(
              { length: 14 },
              (_, i) => `<li><a href="/member/player${i}">player${i}</a></li>`,
            ).join("") + '<li><a href="/member/BlueKnight">BlueKnight</a> John Adams</li>'
          : '<li><a href="/member/JAdams2001">JAdams2001</a></li>';
      const html =
        pathname === "/members/search"
          ? "<main>" + list + "</main>"
          : pathname === "/member/jadams2001"
            ? '<div class="profile-card-name">John</div>'
            : '<div class="profile-card-name"></div>';
      return new Response(html, { headers: { "content-type": "text/html" } });
    };
    const result = await detective(
      new Request("https://test.example/detective", {
        method: "POST",
        headers: { origin: "https://matein4.com" },
        body: JSON.stringify({ name: "John Adams", handles: [] }),
      }),
    );
    const data = await result.json();
    if (
      !data.candidates.some(
        (c: { username: string; directoryMatch: boolean }) =>
          c.username === "blueknight" && c.directoryMatch,
      ) ||
      !data.candidates.some(
        (c: { username: string; partial: boolean }) => c.username === "jadams2001" && c.partial,
      ) ||
      data.checked !== 0 ||
      data.profiles !== 9
    )
      throw Error(JSON.stringify(data));
  } finally {
    globalThis.fetch = saved;
  }
});

Deno.test("only public Person descriptions can supply structured bio matches", async () => {
  const saved = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
      const html =
        pathname === "/members/search"
          ? '<main><a href="/member/pawn42">pawn42</a><a href="/member/randomname">randomname</a></main>'
          : `<script type="application/ld+json">${JSON.stringify(
              pathname === "/member/pawn42"
                ? {
                    "@type": "ProfilePage",
                    mainEntity: { "@type": "Person", description: "Hi, I am John Adams." },
                  }
                : { "@type": "WebPage", description: "Article by John Adams." },
            )}</script>`;
      return new Response(html, { headers: { "content-type": "text/html" } });
    };
    const result = await detective(
      new Request("https://test.example/detective", {
        method: "POST",
        headers: { origin: "https://matein4.com" },
        body: JSON.stringify({ name: "John Adams", handles: [] }),
      }),
    );
    const data = await result.json();
    if (data.checked !== 1 || data.candidates.length !== 1 || !data.candidates[0].bioMatch)
      throw Error(JSON.stringify(data));
  } finally {
    globalThis.fetch = saved;
  }
});

Deno.test(
  "directory leads survive an empty HTML profile and a full name in a public bio outweighs guesses",
  async () => {
    const saved = globalThis.fetch;
    const handle = "rook" + crypto.randomUUID().slice(0, 8);
    try {
      globalThis.fetch = async (input) => {
        const { pathname, searchParams } = new URL(String(input));
        if (pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
        let html = "<main></main>";
        if (pathname === "/members/search" && searchParams.get("keyword") === "Avery Jordan Harper")
          html = `<main><li><a href="/member/othername">player</a></li><li><a href="/member/${handle}">account</a></li></main>`;
        if (pathname === "/member/" + handle)
          html =
            '<div class="profile-about">My name is <strong>Avery Jordan Harper</strong>. I play blitz.</div>';
        return new Response(html, { headers: { "content-type": "text/html" } });
      };
      const response = await detective(
        new Request("https://test.example/detective", {
          method: "POST",
          headers: { origin: "https://matein4.com" },
          body: JSON.stringify({ name: "Avery Harper", full: "Avery Jordan Harper", handles: [] }),
        }),
      );
      const data = await response.json();
      if (
        data.candidates.length !== 1 ||
        data.candidates[0].username !== handle ||
        !data.candidates[0].bioMatch ||
        data.lookups.join() !== "othername"
      )
        throw Error(JSON.stringify(data));
    } finally {
      globalThis.fetch = saved;
    }
  },
);

Deno.test(
  "name-only web results discover unrelated handles when the member directory is empty",
  async () => {
    const saved = globalThis.fetch;
    const handle = "n" + crypto.randomUUID().slice(0, 9);
    const person = "Jordan Taylor";
    try {
      globalThis.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === "api.mwmbl.org") {
          if (!url.searchParams.get("q")?.includes(person)) throw Error("Expected full name");
          return Response.json({
            results: [
              { url: "https://www.chess.com/member/" + handle, content: "Chess player" },
              { url: "https://lichess.org/@/QuietRook", content: person + " plays here" },
              { url: "https://chess.com.evil.test/member/other", content: person },
              { url: "https://www.chess.com/member/other/blog", content: person },
            ],
          });
        }
        if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
        const html =
          url.pathname === "/member/" + handle
            ? `<div class="profile-about">${person}</div>`
            : "<main></main>";
        return new Response(html, { headers: { "content-type": "text/html" } });
      };
      const res = await detective(
        new Request("https://example.org/detective", {
          method: "POST",
          headers: { origin: "https://matein4.com" },
          body: JSON.stringify({ name: person, handles: [] }),
        }),
      );
      const data = await res.json();
      if (
        data.indexedProfiles !== 2 ||
        data.candidates[0]?.username !== handle ||
        !data.candidates[0]?.bioMatch ||
        !data.lichess[0]?.excerpt ||
        data.lichess[0]?.username !== "quietrook"
      )
        throw Error(JSON.stringify(data));
    } finally {
      globalThis.fetch = saved;
    }
  },
);

Deno.test("single-token handle discovery reads a different account's public bio", async () => {
  const saved = globalThis.fetch;
  const query = "r_" + crypto.randomUUID().slice(0, 6) + "-1";
  const other = "k" + crypto.randomUUID().slice(0, 8);
  const seen = new Set<string>();
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.mwmbl.org") {
        seen.add(url.searchParams.get("q") || "");
        return Response.json({
          results: [{ url: "https://www.chess.com/member/" + other, content: "" }],
        });
      }
      if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /");
      if (url.pathname === "/members/search") seen.add(url.searchParams.get("keyword") || "");
      const html =
        url.pathname === "/member/" + other
          ? `<section class="member-bio">My alt: @${query.toUpperCase()}!</section>`
          : "<main></main>";
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    };
    const response = await detective(
      new Request("https://test.example/detective", {
        method: "POST",
        headers: { origin: "https://matein4.com" },
        body: JSON.stringify({ name: query, handles: [] }),
      }),
    );
    const result = await response.json();
    if (
      !seen.has(query) ||
      !seen.has(query + " chess.com") ||
      !seen.has(query + " lichess.org") ||
      result.checked !== 1 ||
      result.candidates[0]?.username !== other ||
      !result.candidates[0]?.bioMatch
    )
      throw Error(JSON.stringify(result));
  } finally {
    globalThis.fetch = saved;
  }
});

Deno.test("ratings fallback validates handles and returns only played ratings", async () => {
  const saved = globalThis.fetch;
  const request = (username: string) =>
    detective(
      new Request("https://test.example/detective", {
        method: "POST",
        headers: { origin: "https://matein4.com" },
        body: JSON.stringify({ action: "ratings", site: "Lichess", username }),
      }),
    );
  try {
    globalThis.fetch = async (input) => {
      if (new URL(String(input)).pathname !== "/api/user/rook_42") throw Error("Unexpected account");
      return Response.json({
        profile: { bio: "private to this response" },
        perfs: {
          bullet: { games: 0, rating: 1500 },
          blitz: { rating: 1790 },
          rapid: { games: 2, rating: 1770 },
        },
      });
    };
    if ((await request("../bad")).status !== 400) throw Error("Invalid username accepted");
    const response = await request("Rook_42");
    if (
      JSON.stringify(await response.json()) !== JSON.stringify({ ratings: { blitz: 1790, rapid: 1770 } })
    )
      throw Error("Incorrect ratings");
  } finally {
    globalThis.fetch = saved;
  }
});

import { createBioSearch } from "./lichess.ts";

Deno.test(
  "unrelated Lichess handles require a current bio match across independent searches",
  async () => {
    const saved = globalThis.fetch;
    const username = "z" + crypto.randomUUID().slice(0, 9);
    const other = "q_" + crypto.randomUUID().slice(0, 6);
    let bio = "I'm Zoë Rivera. Also @" + other;
    const rows = new Map<string, string[]>();
    const search = createBioSearch(
      {
        async lookup(words) {
          return [...rows]
            .filter(([, stored]) => words.every((word) => stored.includes(word)))
            .map(([id]) => id);
        },
        async refresh(entries) {
          for (const entry of entries) {
            if (entry.words.some((word) => !/^[0-9a-f]{32}$/.test(word)))
              throw Error("Stored unprotected text");
            rows.set(entry.username, entry.words);
          }
        },
      },
      "test-only",
    );
    try {
      globalThis.fetch = async (input, init) => {
        if (String(input) !== "https://lichess.org/api/users?profile=true" || init?.body !== username)
          throw Error("Unexpected lookup");
        return Response.json([
          { username, profile: { bio } },
          { username: "unrequested", profile: { bio } },
        ]);
      };
      const signal = new AbortController().signal;
      const first = await search(username, username, [username, "../unsafe"], signal);
      if (first.checked !== 1 || first.matches.length || rows.size !== 1)
        throw Error("Incorrect initial lookup");
      for (const term of ["Zoe Rivera", other]) {
        const later = await search(term, term, [], signal);
        if (later.rediscovered !== 1 || later.matches[0] !== username) throw Error("Missed live bio");
      }
      bio = "I play blitz";
      const edited = await search(other, other, [], signal);
      if (edited.matches.length || edited.profiles !== 1) throw Error("Returned outdated bio");
      if ((await search(other, other, [], signal)).profiles !== 0)
        throw Error("Failed to refresh stale words");
    } finally {
      globalThis.fetch = saved;
    }
  },
);

import { createChessSearch } from "./chessNames.ts";
Deno.test(
  "both platforms rediscover public display names without bios and reject renamed accounts",
  async () => {
    const original = globalThis.fetch;
    try {
      for (const create of [createChessSearch, createBioSearch]) {
        const id = "z" + crypto.randomUUID().slice(0, 8);
        let name = "Avery Harper",
          stored: string[] = [];
        const search = create(
          {
            async lookup(words) {
              return words.every((w) => stored.includes(w)) ? [id] : [];
            },
            async refresh(entries) {
              stored = entries[0].words;
            },
          },
          "test-only",
        );
        globalThis.fetch = async (url) =>
          String(url).includes("lichess.org")
            ? Response.json([{ username: id, profile: { realName: name } }])
            : Response.json({ username: id, name });
        const signal = new AbortController().signal;
        await search(id, id, [id], signal);
        if ((await search(name, name, [], signal)).matches[0] !== id)
          throw Error("Missing display name");
        name = "Different Player";
        if ((await search("Avery Harper", "Avery Harper", [], signal)).matches.length)
          throw Error("Stale name");
      }
    } finally {
      globalThis.fetch = original;
    }
  },
);
