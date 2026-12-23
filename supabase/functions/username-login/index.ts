import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reject = (status = 401) => Response.json({ error: "Sign-in failed" }, { status, headers });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reject(405);
  if (!request.headers.get("content-type")?.includes("application/json") ||
      Number(request.headers.get("content-length")) > 16384) return reject(400);
  const body = await request.json().catch(() => null);
  if (typeof body?.username !== "string" || typeof body.password !== "string" ||
      !body.password || body.username.length > 64) return reject(400);

  try {
    const { data: account, error } = await db.rpc("resolve_login_name", { p_name: body.username.trim() });
    if (error) return reject(503);
    if (!account?.email) return reject();

    // Use an isolated, unprivileged Auth client per request. Only Supabase Auth
    // checks passwords. Never return lookup data or share a session across users.
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, options);
    const result = await client.auth.signInWithPassword({ email: account.email, password: body.password });
    if (result.error) return reject(result.error.status === 429 ? 429 : 401);
    const session = result.data.session;
    if (!session || session.user.id !== account.id) return reject();
    return Response.json({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    }, { headers });
  } catch {
    return reject(503);
  }
});
