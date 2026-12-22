import { test } from "node:test";
import assert from "node:assert/strict";
import { pairingNames, linkedAccounts, clubResults, findPlayer } from "../../src/lib/playerFinder.ts";

test("pairing names retain accents, particles and hyphens", () => {
  assert.equal(pairingNames("  12.  WFM de León, Ada-Lou (1980) ").full, "Ada-Lou de León");
  assert.equal(pairingNames("IM Ada Smith 2050").full, "Ada Smith");
});

test("only supported profile links and team-published invites become direct links", () => {
  const links = linkedAccounts(
    [
      "https://www.chess.com/member/Example",
      "https://lichess.org/@/Example",
      "https://lichess.org.evil.example/@/Example",
      "https://chess.com/member/Example/other",
      "https://chess.com/member/example",
    ],
    "test",
    "source",
  );
  assert.deepEqual(
    links.map((l) => l.site),
    ["Chess.com", "Lichess"],
  );
  const teams = clubResults("Test University", [
    {
      name: "Test University Chess",
      id: "test",
      description: "[Discord](https://discord.com/invite/ChessClub)",
    },
    {
      name: "Test University Chess 2",
      id: "test-2",
      description: "https://discord.gg.evil.example/fake",
    },
    { name: "Unrelated University", id: "other", description: "https://discord.gg/other" },
  ]);
  assert.deepEqual(
    teams.map((t) => t.invite),
    ["https://discord.gg/ChessClub", undefined],
  );
});

test("handle guesses need a matching public name and cross-links preserve the source", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("wikidata")) return Response.json({ search: [] });
    if (url.includes("/fide/")) return Response.json([]);
    if (url.includes("api.chess.com"))
      return Response.json({ username: "adaleon", name: "A different person" });
    return Response.json({
      username: "AdaLeon",
      profile: { realName: "León, Ada", links: "https://www.chess.com/member/AnotherHandle" },
    });
  });
  let result;
  await findPlayer("Ada León", new AbortController().signal, (data) => {
    result = data;
  });
  assert.deepEqual(
    result.accounts.map((a) => a.username),
    ["AdaLeon", "AnotherHandle"],
  );
  assert.equal(result.accounts[1].source, "https://lichess.org/@/AdaLeon");
});

test("cancelled searches cannot overwrite later results", async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async () => {
    controller.abort();
    return Response.json([]);
  });
  let published = false;
  await findPlayer("Taylor Morgan", controller.signal, () => {
    published = true;
  });
  assert.equal(published, false);
});

test("common tournament formats preserve middle names and suffixes", () => {
  for (const text of [
    "Smith, John Michael Jr.",
    "John Michael Smith, Jr.",
    "Smith Jr., John Michael",
    "Smith, John, Michael, Jr.",
    "  Bd. 4: IM Smith, John Michael Jr. (USA) 2040  ",
  ]) {
    assert.deepEqual(pairingNames(text), { full: "John Michael Smith Jr.", short: "John Smith" }, text);
  }
  for (const text of [
    "de la Cruz, Ana M. Sofia",
    "Ana M. Sofia de la Cruz",
    "de la Cruz， Ana M. Sofia [1930]",
  ]) {
    assert.deepEqual(pairingNames(text), { full: "Ana M. Sofia de la Cruz", short: "Ana de la Cruz" });
  }
  assert.equal(pairingNames("SMITH John Paul").full, "John Paul SMITH");
  assert.equal(pairingNames("Lee, V").full, "V Lee");
  assert.equal(pairingNames("Im Dong Hyun").full, "Im Dong Hyun");
  assert.equal(pairingNames("李，明").full, "明 李");
  assert.equal(pairingNames("Avery (Ace) Harper").full, "Avery Harper");
});

test("unmatched middle names retry with the whole family name and retain the full-name record", async (t) => {
  const queries = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("wikidata")) return Response.json({ search: [] });
    if (url.includes("/fide/")) {
      queries.push(new URL(url).searchParams.get("q"));
      return Response.json(queries.length === 1 ? [{ id: 123, name: "De La Cruz, Ana Marie" }] : []);
    }
    if (url.endsWith("/anadelacruz"))
      return Response.json({ username: "AnaDeLaCruz", name: "Ana de la Cruz" });
    return new Response(null, { status: 404 });
  });
  let data;
  await findPlayer("de la Cruz, Ana Marie", new AbortController().signal, (value) => {
    data = value;
  });
  assert.deepEqual(queries, ["Ana Marie de la Cruz", "Ana de la Cruz"]);
  assert.equal(data.accounts[0].username, "AnaDeLaCruz");
  assert.equal(data.records[0].id, 123);
});

import { usernameBases, resemblesHandle, mentionsName } from "../../src/lib/detectiveNames.ts";
import { matchesFilter } from "../../src/lib/detectiveFilters.ts";

test("initial and family name accept numbers without treating a substring as a match", () => {
  const bases = usernameBases(pairingNames("Adams, John").short);
  assert.ok(resemblesHandle("JAdams2001", bases));
  assert.ok(resemblesHandle("John_Adams", bases));
  assert.equal(resemblesHandle("JAdamson", bases), false);
  assert.ok(mentionsName("Member: Adams, John. Welcome!", "John Adams", "John Adams"));
  assert.equal(mentionsName("John Adamson", "John Adams", "John Adams"), false);
});

test("range is inclusive for any actual playing rating and country filters include FIDE aliases", () => {
  const options = { countries: ["US", "DE"], min: "1700", max: "1800" };
  assert.ok(matchesFilter(options, "GER", { rapid: 1800, blitz: 1230 }));
  assert.ok(matchesFilter(options, "USA", { standard: 1700 }));
  assert.equal(matchesFilter(options, "CA", { rapid: 1800 }), false);
  assert.equal(matchesFilter(options, "US", {}), false);
  assert.equal(matchesFilter(options, undefined, { rapid: 1790 }), false);
});

test("Chess.com directory and candidate bio matches are marked possible", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("wikidata")) return Response.json({ search: [] });
    if (url.includes("lichess.org")) return Response.json([]);
    if (url.endsWith("/US/players")) return Response.json({ players: ["JAdams2001", "Unrelated"] });
    if (url.endsWith("/jadams2001"))
      return Response.json({ username: "JAdams2001", country: "https://api.chess.com/pub/country/US" });
    if (url.endsWith("/stats")) return Response.json({ chess_rapid: { last: { rating: 1777 } } });
    if (url.endsWith("/detective")) {
      assert.ok(JSON.parse(options.body).handles.includes("JAdams2001"));
      return Response.json({ candidates: [{ username: "SomeChessFan", bioMatch: true }] });
    }
    if (url.endsWith("/somechessfan")) return Response.json({ username: "SomeChessFan" });
    return new Response(null, { status: 404 });
  });
  let data;
  await findPlayer(
    "Adams, John",
    new AbortController().signal,
    (v) => (data = v),
    ["US"],
    "https://example.org/detective",
  );
  assert.deepEqual(
    data.accounts.map((a) => a.evidence),
    ["Similar username", "Name mentioned in public bio"],
  );
  assert.equal(data.accounts[0].ratings.rapid, 1777);
  assert.ok(data.accounts.every((a) => a.possible));
});

test("Last, First retains public bio evidence when a country list and profile API fail", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/detective")) {
      assert.equal(JSON.parse(options.body).name, "John Adams");
      return Response.json({ searches: 1, candidates: [{ username: "42Knight", bioMatch: true }] });
    }
    if (url.endsWith("/CA/players")) return Response.json({ players: ["JAdams2001"] });
    if (url.endsWith("/jadams2001")) return Response.json({ username: "JAdams2001", name: "John" });
    return new Response(null, { status: 404 });
  });
  let data;
  await findPlayer(
    "Adams, John",
    new AbortController().signal,
    (v) => (data = v),
    ["US", "CA"],
    "https://example.org/detective",
  );
  assert.ok(data.directoryFallback);
  assert.equal(
    data.accounts.find((a) => a.username === "42Knight").evidence,
    "Name mentioned in public bio",
  );
  assert.equal(
    data.accounts.find((a) => a.username === "JAdams2001").evidence,
    "Name clues in username and profile",
  );
});

test("a name in a member listing is a lead even if the username is unrelated", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.endsWith("/detective")
      ? Response.json({
          searches: 1,
          candidates: [{ username: "RookFan", directoryMatch: true, bioMatch: false }],
        })
      : new Response(null, { status: 404 }),
  );
  let data;
  await findPlayer(
    "Adams, John",
    new AbortController().signal,
    (v) => (data = v),
    [],
    "https://example.org/detective",
  );
  assert.equal(data.accounts[0].evidence, "Name in Chess.com member listing");
  assert.equal(data.accounts[0].possible, true);
});

test("a real-name search can find bio-only accounts without a handle hint, country or preset list", async (t) => {
  const chess = "Knight" + Math.floor(Math.random() * 1000000);
  const lichess = "Rook" + Math.floor(Math.random() * 1000000);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/detective")) {
      const { name, full, handles } = JSON.parse(options.body);
      assert.equal(name, "Avery Harper");
      assert.equal(full, "Avery Jordan Harper");
      assert.deepEqual(handles, []);
      return Response.json({
        candidates: [],
        lookups: ["NoMatch", chess],
        profiles: 2,
        checked: 0,
        unavailable: false,
      });
    }
    if (url.endsWith("/" + chess.toLowerCase()))
      return Response.json({ username: chess, about: "Hi! I'm Avery Jordan Harper, a club player." });
    if (url.endsWith("/nomatch")) return Response.json({ username: "NoMatch", bio: "Avery Harperson" });
    if (url.includes("/autocomplete?")) return Response.json([lichess]);
    if (url.includes("/api/user/" + lichess.toLowerCase() + "?"))
      return Response.json({ username: lichess, profile: { bio: "Team member: Harper, Avery." } });
    if (url.includes("/fide/")) return Response.json([]);
    if (url.includes("wikidata")) return Response.json({ search: [] });
    return new Response(null, { status: 404 });
  });
  let result;
  await findPlayer(
    "Harper, Avery Jordan",
    new AbortController().signal,
    (value) => (result = value),
    [],
    "https://example.org/detective",
  );
  assert.deepEqual(result.accounts.map((a) => a.username).sort(), [chess, lichess].sort());
  assert.ok(result.accounts.every((a) => a.possible && a.evidence === "Name mentioned in public bio"));
  assert.deepEqual(result.apiBios, { chess: 2, lichess: 1 });
});

test("single handles preserve separators and require complete tokens in bios", () => {
  for (const handle of ["Rook", "Rook_42", "blitz-queen", "8x8"]) {
    assert.deepEqual(pairingNames(" @" + handle + " "), { full: handle, short: handle });
    assert.ok(mentionsName("Also @" + handle.toUpperCase() + ".", handle, handle));
    assert.ok(mentionsName("https://lichess.org/@/" + handle, handle, handle));
    for (const near of ["x" + handle, handle + "0", handle + "_alt", handle + "-2"]) {
      assert.equal(mentionsName(near, handle, handle), false);
    }
  }
  assert.equal(mentionsName("rook-42", "Rook_42", "Rook_42"), false);
});

test("a handle query can find two previously unknown accounts by bio without crediting a name guess", async (t) => {
  const term = "h_" + crypto.randomUUID().slice(0, 7);
  const chess = "z" + crypto.randomUUID().slice(0, 8);
  const lichess = "y" + crypto.randomUUID().slice(0, 8);
  let sent;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/detective")) {
      if (JSON.parse(options.body).action === "ratings") return Response.json({ ratings: {} });
      sent = JSON.parse(options.body);
      return Response.json({
        candidates: [{ username: chess, bioMatch: true }],
        lichess: [{ username: lichess, excerpt: false }],
      });
    }
    if (url.includes("/api/user/" + lichess + "?"))
      return Response.json({
        username: lichess,
        profile: { bio: "My other handle: @" + term.toUpperCase() },
      });
    if (url.includes("/autocomplete?")) return Response.json([]);
    if (url.endsWith("/" + term)) return Response.json({ username: term });
    return new Response(null, { status: 404 });
  });
  let result;
  await findPlayer(
    "@" + term,
    new AbortController().signal,
    (v) => (result = v),
    [],
    "https://example.org/detective",
  );
  assert.deepEqual(sent, { name: term, full: term, handles: [] });
  assert.deepEqual(
    result.accounts
      .filter((a) => a.evidence === "Username mentioned in public bio")
      .map((a) => a.username)
      .sort(),
    [chess, lichess].sort(),
  );
  assert.equal(result.accounts.find((a) => a.username === term).evidence, "Exact username");
});

test("one failed stats request uses the fallback and later profiles still get ratings", async (t) => {
  let calls = 0,
    result;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/detective")) {
      const req = JSON.parse(options.body);
      if (req.action === "ratings") return Response.json({ ratings: { bullet: 1551 } });
      return Response.json({
        candidates: ["firstuser", "seconduser"].map((username) => ({ username, bioMatch: true })),
      });
    }
    if (url.endsWith("/stats")) {
      if (++calls === 1) return new Response(null, { status: 503 });
      return Response.json({ chess_blitz: { last: { rating: "1642" } } });
    }
    return new Response(null, { status: 404 });
  });
  await findPlayer(
    "hidden_handle",
    new AbortController().signal,
    (v) => (result = v),
    [],
    "https://example.org/detective",
  );
  assert.equal(calls, 2);
  assert.deepEqual(
    result.accounts.map((a) => a.ratings),
    [{ bullet: 1551 }, { blitz: 1642 }],
  );
});

import { rankedAccounts } from "../../src/lib/playerFinder.ts";

test("an unrelated Chess.com handle leads to the same public handle on Lichess", async (t) => {
  const id = "z" + crypto.randomUUID().slice(0, 8);
  let result;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/detective")) return Response.json({ candidates: [], lookups: [id] });
    if (url.endsWith("/" + id)) return Response.json({ username: id, name: "Jordan Blake" });
    if (url.includes("/api/user/" + id + "?"))
      return Response.json({
        username: id,
        profile: {},
        perfs: { bullet: { games: 50, rating: 1630 } },
      });
    return new Response(null, { status: 404 });
  });
  await findPlayer(
    "Blake, Jordan",
    new AbortController().signal,
    (v) => (result = v),
    [],
    "https://example.org/detective",
  );
  assert.deepEqual(
    result.accounts.map((a) => a.username),
    [id, id],
  );
  assert.equal(result.accounts[1].ratings.bullet, 1630);
  assert.equal(result.accounts[1].possible, true);
});

test("rank public names above guesses and follow links inside markdown from late autocomplete hits", async (t) => {
  const linked = "rook" + crypto.randomUUID().slice(0, 6);
  const late = "m_rivera734";
  let result;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("autocomplete?") && new URL(url).searchParams.get("term") === "mrivera")
      return Response.json([
        "MRivera1",
        "MRivera2",
        "MRivera3",
        "MRivera4",
        "MRivera5",
        "MRivera6",
        late,
      ]);
    if (url.includes("/api/users?") && options.body.includes(late))
      return Response.json([
        { username: "MRivera1" },
        {
          username: late,
          profile: {
            firstName: "Maya",
            lastName: "Rivera",
            links: "[chess](https://chess.com/member/" + linked + ")",
          },
        },
      ]);
    return new Response(null, { status: 404 });
  });
  await findPlayer("Rivera, Maya", new AbortController().signal, (v) => (result = v));
  assert.deepEqual(
    rankedAccounts(result.accounts).map((a) => a.username),
    [late, linked, "MRivera1"],
  );
});

test("rating coverage breaks ties without outranking sourced identities", () => {
  const exact = { site: "Lichess", evidence: "Matching public name" };
  const result = rankedAccounts([
    { ...exact, username: "unrated" },
    { ...exact, username: "active", ratings: { rapid: 1700 } },
    { ...exact, username: "source", evidence: "Listed on Wikidata" },
    {
      ...exact,
      username: "guess",
      evidence: "Similar username",
      ratings: { rapid: 2200, bullet: 2200 },
    },
  ]);
  assert.deepEqual(
    result.map((a) => a.username),
    ["source", "active", "unrated", "guess"],
  );
});
