import { Chess } from "chess.js";

// Stable topic URLs with examples from the site's Lichess puzzle collection.
export const themes = [
  ["mate-in-one","mateIn1","Mate in One","Find the check that leaves no escape.","List every check, including pawn moves. For each one, ask whether the king can move, the checking piece can be taken, or the check can be blocked."],
  ["mate-in-two","mateIn2","Mate in Two","Force checkmate on your second move.","Start with the enemy king’s escape squares. Look for a first move that takes one away or forces the king onto a square your other pieces already surround."],
  ["mate-in-three","mateIn3","Mate in Three","Calculate a five-ply mating sequence.","Picture the last check first. Which defender stops it? Try forcing that piece away, then check the strongest defensive reply before committing."],
  ["back-rank-mate","backRankMate","Back Rank Mate","Trap a king behind its own pawns.","Trace the rook or queen’s entry file. Count defenders on the back rank and check whether you can draw one away with a capture."],
  ["smothered-mate","smotheredMate","Smothered Mate","Use a knight against a boxed-in king.","A knight check cannot be blocked. See whether you can force an enemy piece to occupy the king’s last exit, then check whether anyone can take the knight."],
  ["forks","fork","Fork","Attack two targets with one move.","Pick two loose or valuable targets. Work backward from each to the squares where the same piece could attack both. A check usually forces the king to respond first."],
  ["pins","pin","Pin","Exploit a defender that cannot safely move.","Look beyond the first piece on a file, rank or diagonal. If moving it would expose its king, it cannot legally recapture. If a queen sits behind it, compare the material after the trade."],
  ["skewers","skewer","Skewer","Force a valuable piece off a line.","Find a king or queen in front of a second target. Attack the front piece with a bishop, rook or queen, then verify that the rear target is still vulnerable after the reply."],
  ["discovered-attacks","discoveredAttack","Discovered Attack","Move one piece to uncover another attack.","Trace the lines behind your own pieces. Can the piece in front move with check or attack a queen while uncovering a second threat?"],
  ["double-check","doubleCheck","Double Check","Make two pieces give check at once.","Look for a piece that can give check as it uncovers a rook, bishop or queen. Only a king move answers double check, so calculate the destinations before anything else."],
  ["deflection","deflection","Deflection","Lure a defender away from its job.","Choose the target you want to take. Identify its last defender, then look for a check or capture that forces that defender to leave."],
  ["removing-the-defender","capturingDefender","Removing the Defender","Eliminate the piece guarding a key square.","Count attackers and defenders before exchanging. If taking a defender costs material, include the follow-up capture or mating threat in your calculation."],
  ["zwischenzug","intermezzo","Zwischenzug","Find a stronger move before recapturing.","Pause before the natural recapture. Look for a check or a threat that needs an immediate answer, then see whether the original capture is still available."],
  ["promotion","promotion","Pawn Promotion","Turn a passed pawn into a decisive threat.","Count the pawn’s remaining steps and check who controls its promotion square. Test whether promoting with check wins a tempo or a knight promotion creates a fork."],
  ["pawn-endgames","pawnEndgame","Pawn Endgame","Calculate a pawn race or a king breakthrough.","Count moves to promotion for both sides. Before pushing, check whether either king can enter the square of the opposing pawn, and who promotes with check."],
  ["rook-endgames","rookEndgame","Rook Endgame","Use rook activity to control a pawn race.","Check for a rook behind a passed pawn and a chance to cut the opposing king off. When considering a rook trade, calculate the resulting pawn ending first."],
  ["quiet-moves","quietMove","Quiet Move","Create a threat without an immediate check or capture.","If every check lets the king escape, try covering the flight square first. Test the opponent’s strongest forcing reply to see whether you have time."],
  ["sacrifices","sacrifice","Sacrifice","Give up material to force a stronger continuation.","Identify what the sacrifice opens or removes. Calculate both acceptance and refusal, and keep counting material until the checks and captures run out."],
];

function exercise(base, puzzle, number) {
  const board = new Chess(puzzle.fen);
  const last = board.move(puzzle.moves[0]).san;
  const position = board.fen();
  const side = board.turn() === "w" ? "White" : "Black";
  const cells = board.board().flat().map((p,i) => {
    const dark = (Math.floor(i/8)+i)%2;
    const piece = p ? `<img src="${base}pieces/${p.color}${p.type.toUpperCase()}.svg" alt="">` : "";
    return `<span class="${dark ? "dark" : "light"}">${piece}</span>`;
  }).join("");
  const solution = puzzle.moves.slice(1).map((move,i) => {
    const prefix = board.turn() === "w" ? board.moveNumber()+". " : i === 0 ? board.moveNumber()+"… " : "";
    return prefix + board.move(move).san;
  }).join(" ");
  return `<article class="exercise">
    <figure><div class="board" role="img" aria-label="${side} to move after ${last}">${cells}</div>
    <figcaption>Last move ${last} · <a href="https://lichess.org/training/${puzzle.id}">Lichess puzzle ${puzzle.id}</a></figcaption></figure>
    <div><small>Puzzle ${number} of 3 · Rating ${puzzle.sourceRating}</small><h2>${side} to move</h2>
    <details><summary>Show solution</summary><p class="line">${solution}</p></details>
    <nav><a class="primary" href="${base}analysis/#analysis/fen:${encodeURIComponent(position)}">Analyze this position →</a></nav></div>
  </article>`;
}

export function tacticPages(base, puzzles) {
  const url = slug => base + "tactics/" + (slug ? slug+"/" : "");
  const pages = { tactics: {
    title: "Chess Puzzles by Theme with Solutions", heading: "Chess puzzles by theme",
    description: "Practice checkmates, forks, pins and endgames with free chess puzzles. Compare your moves with the solutions and explore variations in Stockfish.",
    content: `<h1>Chess puzzles by theme</h1><p>Pick a pattern. Each set has three positions in increasing rating order. Calculate your line before revealing the solution.</p>
      <div class="cards">${themes.map(([slug,,name,question]) => `<a href="${url(slug)}"><strong>${name}</strong>${question}</a>`).join("")}</div>`,
  }};
  const seen = new Set();
  for (const [i,[slug,theme,name,question,tip]] of themes.entries()) {
    const choices = puzzles.filter(p => p.themes.includes(theme) && !seen.has(p.id))
      .sort((a,b) => a.sourceRating - b.sourceRating || a.id.localeCompare(b.id));
    if (choices.length < 3) throw Error("Missing examples for "+theme);
    const examples = [.15,.5,.85].map(f => choices[Math.floor(f*choices.length)]);
    for (const p of examples) seen.add(p.id);
    const next = themes[(i+1)%themes.length];
    pages["tactics/"+slug] = {
      title: name+" Chess Puzzles with Solutions", heading: name+" puzzles",
      description: question+" Solve three "+name.toLowerCase()+" chess puzzles, reveal the moves and try your own line with Stockfish.",
      content: `<a class="back" href="${url()}">← All puzzle themes</a>
      <h1>${name} puzzles</h1><p>${tip}</p>
      ${examples.map((p,n) => exercise(base,p,n+1)).join("")}
      <aside><small>Next set</small><a href="${url(next[0])}">${next[2]} →</a>${next[3]}</aside>`,
    };
  }
  return pages;
}
