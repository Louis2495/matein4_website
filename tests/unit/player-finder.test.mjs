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
