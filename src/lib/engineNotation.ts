import { Chess, type Move } from "chess.js";
export const visiblePlies = 12;

export function enginePlies(fen: string, moves: string[], limit = visiblePlies) {
  const board = new Chess(fen),
    plies: {number: number; move: Move}[] = [];
  for (const uci of moves.slice(0, limit)) {
    try {
      const number = board.moveNumber();
      // UCI already gives both squares. Avoid matching every legal SAN string.
      const move = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)
        ? board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
        : board.move(uci);
      plies.push({number, move});
    } catch {
      break;
    }
  }
  return plies;
}

export function engineMoveRows(fen: string, moves: string[], limit = visiblePlies) {
  const rows: { number: number; white?: string; black?: string }[] = [];
  for (const {number, move} of enginePlies(fen, moves, limit)) {
    let row = rows.at(-1);
    if (!row || row.number !== number) {
      row = { number };
      rows.push(row);
    }
    row[move.color === "w" ? "white" : "black"] = move.san;
  }
  return rows;
}

export function numberedEngineMoves(fen: string, moves: string[], limit: number) {
  return engineMoveRows(fen, moves, limit).flatMap(({ number, white, black }) => {
    const tokens = white ? [number + ".", white] : [number + "..."];
    if (black) tokens.push(black);
    return tokens;
  });
}
