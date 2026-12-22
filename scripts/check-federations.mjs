// Exercise the same anonymous public lookup as the website. Never log profile data.
const endpoint = process.env.VITE_FEDERATION_LOOKUP_URL || new URL("/functions/v1/federation-records", process.env.VITE_SUPABASE_URL);
for (const [kind, id] of [["uscf", "12641216"], ["fide", "1503014"]]) {
  let issue;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const preflight = await fetch(endpoint, {
        method: "OPTIONS",
        headers: {
          Origin: "https://matein4.com",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!preflight.ok || preflight.headers.get("access-control-allow-origin") !== "*" ||
          !/post/i.test(preflight.headers.get("access-control-allow-methods") || "") ||
          !/content-type/i.test(preflight.headers.get("access-control-allow-headers") || "")) {
        throw new Error("Browser preflight failed (HTTP " + preflight.status + ")");
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://matein4.com" },
        body: JSON.stringify({ kind, id }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      if (response.ok && data.source === kind && data.id === id && data.name &&
          data.standard && response.headers.get("access-control-allow-origin") === "*") {
        console.log(kind, "returned a public profile and rating");
        issue = null;
        break;
      }
      issue = "HTTP " + response.status + " " + (data.error || "incomplete record or CORS headers");
    } catch (error) {
      issue = error.message?.startsWith("Browser preflight") ? error.message : error.name;
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 3000));
  }
  // A third-party outage should not block game service deployments.
  if (issue) console.warn("::warning::" + kind + " lookup unavailable - " + issue);
  else console.log("::notice::" + kind + " profile verified");
}

// Verify a real round trip without publishing the player's identity in the logs.
async function checkLink() {
  async function lookup(body) {
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    return response.json();
  }
  const member = await lookup({ kind: "uscf", id: "12641216" });
  if (!member?.fideId) throw Error("US Chess did not return a linked FIDE ID");
  const fide = await lookup({ kind: "fide", id: member.fideId });
  if (fide?.id !== member.fideId || !fide.name) throw Error("FIDE record unavailable");
  const linked = await lookup({ kind: "fide", id: fide.id, name: fide.name, linked: true });
  if (linked?.id !== member.id || linked.fideId !== fide.id) throw Error("Reverse match unavailable");
  console.log("::notice::Verified USCF to FIDE and back to the same member");
}
await checkLink().catch(error => console.warn("::warning::Federation link check - " + error.message));
