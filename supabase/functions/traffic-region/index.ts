import ipaddr from "npm:ipaddr.js@2.2.0";
import regions from "./regions.json" with { type: "json" };
import { lookup } from "./lookup.ts";

// Reduced DB-IP City Lite data, CC BY 4.0. See scripts/build-traffic-regions.py.
const tables = new Map<number, Promise<Uint8Array>>();
async function load(version: number) {
  const file = await Deno.readFile(new URL(`./v${version}.gz`, import.meta.url));
  const decoded = new Response(file).body!.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(decoded).arrayBuffer());
}

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "private, no-store",
};
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  const ip = request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  let region = "";
  if (ip && ipaddr.isValid(ip)) {
    const bytes = ipaddr.process(ip).toByteArray();
    const version = bytes.length === 4 ? 4 : 6;
    if (!tables.has(version)) tables.set(version, load(version));
    region = lookup(bytes, await tables.get(version)!, regions);
  }
  return Response.json({ region }, { headers });
});
