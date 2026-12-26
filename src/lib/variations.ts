export type MoveLine = {
  moves: string[];
  positions: string[];
  notation: string[];
};
export type VariationAction = "promote" | "main" | "delete" | "clear";

export function sharedPlies(a: string[], b: string[]) {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

// Lines are ordered root-to-leaf paths. The first path through a position
// determines its preferred continuation, including inside a side variation.
export function editVariation(
  paths: string[][],
  target: string[],
  action: VariationAction,
) {
  if (action === "clear") return paths.slice(0, 1);
  const includes = (path: string[]) =>
    sharedPlies(path, target) === target.length;
  const index = paths.findIndex(includes);
  if (!target.length || index < 0) return paths;
  if (action === "delete") {
    const parent = target.slice(0, -1);
    const rest = paths.filter((p) => !includes(p));
    if (!rest.some((p) => sharedPlies(p, parent) === parent.length))
      rest.splice(index, 0, parent);
    return rest;
  }
  if (index === 0) return paths;
  const result = paths.slice();
  const [preferred] = result.splice(index, 1);
  let insert = 0;
  if (action === "promote") {
    // Find the deepest fork and put this continuation first at that fork.
    let depth = -1;
    for (let i = 0; i < index; i++) {
      const common = sharedPlies(paths[i], preferred);
      if (common > depth) {
        depth = common;
        insert = i;
      }
    }
  }
  result.splice(insert, 0, preferred);
  return result;
}

export function editLines(
  lines: MoveLine[],
  target: string[],
  action: VariationAction,
) {
  const paths = lines.map((l) => l.moves);
  return editVariation(paths, target, action).map((moves) => {
    const index = paths.indexOf(moves);
    if (index >= 0) return lines[index];
    const source = lines.find(
      (l) => sharedPlies(l.moves, moves) === moves.length,
    )!;
    return {
      moves,
      positions: source.positions.slice(0, moves.length + 1),
      notation: source.notation.slice(0, moves.length),
    };
  });
}

// If the current move disappeared, stay at its closest surviving ancestor.
export function locate(paths: string[][], position: string[]) {
  let index = 0,
    ply = sharedPlies(paths[0], position);
  for (let i = 1; i < paths.length && ply < position.length; i++) {
    const n = sharedPlies(paths[i], position);
    if (n > ply) {
      index = i;
      ply = n;
    }
  }
  return { index, ply };
}

// A path can extend a leaf, revisit an existing position, or add a new fork.
// Only extend the leaf when its entire sequence is preserved.
export function followPath(
  paths: string[][],
  moves: string[],
  selected: number,
) {
  const ply = moves.length;
  const matches = (path: string[]) => sharedPlies(path, moves) === ply;
  const known = matches(paths[selected]) ? selected : paths.findIndex(matches);
  if (known >= 0) return { paths, index: known, ply };
  const leaf = paths.findIndex(
    (path) => sharedPlies(path, moves) === path.length,
  );
  if (leaf < 0) return { paths: [...paths, moves], index: paths.length, ply };
  return {
    paths: paths.map((path, i) => (i === leaf ? moves : path)),
    index: leaf,
    ply,
  };
}

export function forkStart(paths: string[][], index: number) {
  let start = 0;
  for (let i = 0; i < index; i++)
    start = Math.max(start, sharedPlies(paths[i], paths[index]));
  return start;
}
