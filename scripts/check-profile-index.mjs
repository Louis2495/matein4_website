// Run a known search against the fresh public index. Isolate it from all
// other sources so a username guess cannot make this regression check pass.
import { readFile } from "node:fs/promises";
import { findPlayer } from "../src/lib/playerFinder.ts";

const index = await readFile("dist/detective-profiles.json", "utf8");
globalThis.fetch = async (url) =>
  url === "/detective-profiles.json" ? new Response(index) : new Response(null, { status: 404 });
let result;
await findPlayer(
  "Panda, Asish",
  new AbortController().signal,
  (value) => (result = value),
  [],
  "",
  "/detective-profiles.json",
);
const account = result.accounts.find(
  (a) => a.site === "Chess.com" && a.username.toLowerCase() === "subham777",
);
console.log(
  `::${account ? "notice" : "warning"} title=Detective search check::${account?.evidence || "No matching public name or self-introduction in the latest index."}`,
);
