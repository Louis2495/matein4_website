// Preserve punctuation for account lookups. A handle can itself be the
// search term in somebody else's bio, even when it contains no digits.
export function isHandleQuery(value: string) {
  return /^(?=[a-z0-9_-]*[a-z])[a-z0-9_-]{2,30}$/i.test(value);
}

export function key(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function usernameBases(name: string) {
  if (isHandleQuery(name)) return [];
  const [first, ...rest] = key(name).split(" ");
  const family = rest.join("");
  if (!first || !family || !/^[a-z]+$/.test(first + family)) return [];
  return [
    ...new Set([
      first[0] + family,
      first + family,
      family + first[0],
      family + first,
      first + family[0],
    ]),
  ].filter((v) => v.length >= 4 && v.length <= 25);
}
export function resemblesHandle(handle: string, bases: string[]) {
  if (!/^[a-z][a-z0-9_-]{2,29}$/i.test(handle)) return false;
  const compact = handle
    .toLowerCase()
    .replace(/[-_]/g, "")
    .replace(/\d{1,6}$/, "");
  const withoutTitle = compact.replace(/^(?:w?gm|w?im|w?fm|nm|chess)/, "");
  return bases.some(
    (base) =>
      compact === base ||
      withoutTitle === base ||
      compact === base + "chess" ||
      withoutTitle === base + "chess",
  );
}
export function mentionsName(text: string, full: string, short: string) {
  if (isHandleQuery(full)) {
    const tokens = text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}_-]+/gu);
    return tokens?.includes(full.toLowerCase()) ?? false;
  }
  const bio = " " + key(text) + " ";
  return [full, short].some((name) => {
    const [first, ...family] = key(name).split(" ");
    return (
      family.length > 0 &&
      (bio.includes(" " + key(name) + " ") ||
        bio.includes(" " + family.join(" ") + " " + first + " ") ||
        new RegExp(" " + first + " [\\p{L}] " + family.join(" ") + " ", "u").test(bio))
    );
  });
}

// Require two complementary signals. A first name alone is too common.
export function partialClue(handle: string, text: string, short: string) {
  if (isHandleQuery(short)) return false;
  const [first, ...rest] = key(short).split(" ");
  const family = rest.join(" ");
  if (first.length < 3 || family.length < 3) return false;
  const words = " " + key(text) + " ";
  const id = key(handle).replace(/\d+/g, " ").split(" ");
  return (
    (id.includes(family.replaceAll(" ", "")) && words.includes(" " + first + " ")) ||
    (id.includes(first) && words.includes(" " + family + " ")) ||
    (resemblesHandle(handle, usernameBases(short)) &&
      (words.includes(" " + first + " ") || words.includes(" " + family + " ")))
  );
}
