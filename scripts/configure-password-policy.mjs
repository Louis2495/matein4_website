// Supabase Auth requires one character from each colon-separated group.
const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const digits = "0123456789";
const { SUPABASE_PROJECT_REF: ref, SUPABASE_ACCESS_TOKEN: token } = process.env;
if (!/^[a-z0-9]{20}$/.test(ref || "") || !token)
  throw Error("Missing Supabase deployment configuration.");

async function config(update) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    method: update ? "PATCH" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: update && JSON.stringify(update),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error(`Auth configuration failed (HTTP ${response.status}).`);
  if (!update) return response.json();
}

function requiredChanges(current) {
  const changes = {};
  if (!(current.password_min_length >= 10)) changes.password_min_length = 10;
  const groups = (current.password_required_characters || "").split(":").filter(Boolean);
  const missing = [letters, digits].filter(group =>
    !groups.some(existing => [...existing].every(c => group.includes(c)))
  );
  if (missing.length)
    changes.password_required_characters = [...groups, ...missing].join(":");
  return changes;
}

const changes = requiredChanges(await config());
if (Object.keys(changes).length) {
  await config(changes);
  if (Object.keys(requiredChanges(await config())).length)
    throw Error("Password settings did not persist.");
}
console.log("Verified Supabase requires at least 10 characters, a letter and a digit.");
