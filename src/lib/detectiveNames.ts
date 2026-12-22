export function key(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function usernameBases(name: string) {
  const [first, ...rest] = key(name).split(" ");
  const family = rest.join("");
  if (!first || !family || !/^[a-z]+$/.test(first + family)) return [];
  return [...new Set([first[0] + family, first + family, family + first[0], family + first])].filter(
    (v) => v.length >= 4 && v.length <= 25,
  );
}
export function resemblesHandle(handle: string, bases: string[]) {
  const compact = handle.toLowerCase().replace(/[-_]/g, "");
  return (
    /^[a-z][a-z0-9_-]{2,29}$/i.test(handle) &&
    bases.some((b) => compact.startsWith(b) && /^\d{0,6}$/.test(compact.slice(b.length)))
  );
}
export function mentionsName(text: string, full: string, short: string) {
  const bio = " " + key(text) + " ";
  return [full, short].some((name) => {
    const [first, ...family] = key(name).split(" ");
    return (
      family.length > 0 &&
      (bio.includes(" " + key(name) + " ") || bio.includes(" " + family.join(" ") + " " + first + " "))
    );
  });
}
