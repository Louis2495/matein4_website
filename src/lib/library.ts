import type { SavedGame } from "./types";
export function isStudy(g: SavedGame) {
  return g.kind
    ? g.kind === "study"
    : !g.id.startsWith("famous-") &&
        (g.folder === "Studies" || !!g.branches?.length);
}
export function isMatein4Game(g: SavedGame) {
  return g.origin
    ? g.origin === "novachess"
    : !isStudy(g) &&
        !!(
          g.id.startsWith("online-") ||
          g.special ||
          g.opponent === "Computer" ||
          g.opponentChoice ||
          g.botRating
        );
}
export function libraryKind(g: SavedGame) {
  return isMatein4Game(g) && !isStudy(g) ? "Games" : "Studies";
}

// SAN numbering starts at the initial FEN, including studies starting on Black's turn.
export function variationMoves(initial: string, notation: string[], from: number) {
  const fields = initial.split(" ");
  const offset = fields[1] === "b" ? 1 : 0;
  const first = Number(fields[5] || 1);
  return notation.slice(from).map((san, i) => {
    const ply = from + i + offset;
    const number = first + Math.floor(ply / 2);
    if (ply % 2 === 0) return `${number}. ${san}`;
    return i === 0 ? `${number}... ${san}` : san;
  });
}

export function variationStart(main: string[], line: string[]) {
  let ply = 0;
  while (ply < line.length && main[ply] === line[ply]) ply++;
  return Math.min(ply, Math.max(0, line.length - 1));
}
