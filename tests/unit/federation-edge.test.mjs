import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
let handler,
  temp,
  calls = 0;
const originalFetch = globalThis.fetch;
before(async () => {
  globalThis.Deno = {
    serve(fn) {
      handler = fn;
    },
  };
  globalThis.fetch = async (url) => {
    calls++;
    if (String(url).startsWith("https://ratings-api.uschess.org/api/v1/members?")) {
      return Response.json({ items: [
        { id: "12345678", firstName: "Test", lastName: "Member", fideId: 98765 },
        { id: "12641216", firstName: "Test", lastName: "Member", fideId: 1503014 },
      ] });
    }
    assert.match(
      String(url),
      /^https:\/\/(lichess.org\/api\/fide\/player\/\d+|ratings-api\.uschess\.org\/api\/v1\/members\/\d{8})$/,
    );
    return String(url).includes("lichess.org")
      ? Response.json({ id: 1503014, name: "Example", standard: 2800 })
      : Response.json({
          id: "12641216", firstName: "Test", lastName: "Member", fideId: 1503014,
          ratings: [
            { ratingSystem: "OR", rating: 1000 },
            { ratingSystem: "R", rating: 2400 },
            { ratingSystem: "Q", rating: 2200 },
            { ratingSystem: "B", rating: 2000 },
          ],
        });
  };
  const source = readFileSync(
    "supabase/federation-records-dashboard.ts",
    "utf8",
  );
  assert.ok(source.includes(readFileSync("src/lib/federations.ts", "utf8")));
  assert.ok(
    source.includes(
      readFileSync(
        "supabase/functions/federation-records/index.ts",
        "utf8",
      ).replace(/^import\s*\{[\s\S]*?\}\s*from\s*["'][^"']+["'];\s*/, ""),
    ),
  );
  assert.doesNotMatch(source, /^import /m);
  temp = mkdtempSync(join(tmpdir(), "nova-federation-"));
  const file = join(temp, "handler.mjs");
  writeFileSync(
    file,
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  );
  await import(pathToFileURL(file).href);
});
after(() => {
  globalThis.fetch = originalFetch;
  rmSync(temp, { recursive: true, force: true });
});
const request = (body) =>
  handler(
    new Request("http://local/federation-records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
test("the deployed handler reads only supported public federation records and caches them", async () => {
  const first = await request({ kind: "uscf", id: "12641216" });
  assert.equal(first.status, 200);
  const member = await first.json();
  assert.equal(member.fideId, "1503014");
  assert.deepEqual([member.name, member.standard, member.rapid, member.blitz], ["Test Member",2400,2200,2000]);
  const count = calls;
  await request({ kind: "uscf", id: "12641216" });
  assert.equal(calls, count);
  const fide = await request({ kind: "fide", id: "1503014" });
  assert.equal(fide.status, 200);
  assert.equal((await fide.json()).standard, 2800);
});
test("unsupported federations and arbitrary/private URLs never reach fetch", async () => {
  const count = calls;
  for (const body of [
    { kind: "other", id: "12345678" },
    { kind: "uscf", id: "http://127.0.0.1/admin" },
    { kind: "fide", id: "https://example.com/1503014" },
    { kind: "fide", id: "" },
  ])
    assert.equal((await request(body)).status, 400);
  assert.equal(calls, count);
  assert.equal(
    (await handler(new Request("http://local", { method: "GET" }))).status,
    405,
  );
});
test("reverse lookup requires a matching FIDE ID even for identical names", async () => {
  const input = { kind: "fide", name: "Member, Test", linked: true };
  const found = await request({ ...input, id: "1503014" });
  assert.equal((await found.json()).id, "12641216");
  const missing = await request({ ...input, id: "1503015" });
  assert.equal(await missing.json(), null);
});
