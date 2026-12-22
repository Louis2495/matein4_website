import { detective } from "./handler.ts";
import { createChessSearch } from "./chessNames.ts";
import { createBioSearch, type BioStore } from "./lichess.ts";

const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const rest = Deno.env.get("SUPABASE_URL") + "/rest/v1/";
async function db(path: string, body?: string) {
  const response = await fetch(rest + path, {
    method: body ? "POST" : "GET",
    body,
    signal: AbortSignal.timeout(2000),
    headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
  });
  if (!response.ok) throw Error("Index unavailable");
  return response;
}
function store(table: string): BioStore {
  return {
    async lookup(words) {
      const params = new URLSearchParams({
        select: "username",
        words: "cs.{" + words.join(",") + "}",
        order: "checked_at.desc",
        limit: "8",
        checked_at: "gte." + new Date(Date.now() - 30 * 86400000).toISOString(),
      });
      const rows: { username: string }[] = await (await db(table + "?" + params)).json();
      return rows.map((row) => row.username);
    },
    async refresh(entries) {
      await db("rpc/refresh_" + table, JSON.stringify({ entries }));
    },
  };
}
const search = createBioSearch(store("detective_lichess"), secret);
const chessSearch = createChessSearch(store("detective_chess"), secret);

Deno.serve((req: Request) => detective(req, search, chessSearch));
