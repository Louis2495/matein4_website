// Each entry is a big-endian start address followed by a two-byte region index.
// Explicit empty entries cover gaps between allocated networks.
export function lookup(bytes: number[], table: Uint8Array, regions: string[]) {
  const stride = bytes.length + 2;
  let lo = 0, hi = table.length / stride;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    let diff = 0;
    for (let i = 0; i < bytes.length && !diff; i++) diff = table[mid * stride + i] - bytes[i];
    if (diff <= 0) lo = mid + 1;
    else hi = mid;
  }
  if (!lo) return "";
  const end = lo * stride;
  return regions[table[end - 2] * 256 + table[end - 1]] ?? "";
}
