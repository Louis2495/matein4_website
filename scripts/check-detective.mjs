// Report coverage separately from endpoint health. An upstream outage should
// not prevent deployment of multiplayer or the website.
const response = await fetch(new URL("/functions/v1/detective", process.env.VITE_SUPABASE_URL), {
  method: "POST",
  headers: { Origin: "https://matein4.com", "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Hikaru Nakamura", handles: [] }),
  signal: AbortSignal.timeout(25000),
});
if (!response.ok) throw Error(`Detective returned HTTP ${response.status}`);
const { searches, checked, issues, candidates } = await response.json();
if (!Array.isArray(candidates)) throw Error("Invalid Detective response");
console.log(`::notice title=Detective coverage::${JSON.stringify({ searches, checked, issues, results: candidates.length })}`);
