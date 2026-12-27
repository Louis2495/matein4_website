// Each diagram and its illustrative continuation come from the playable lesson.
import { Chess } from "chess.js";

export const guides = [
  {
    slug: "italian-game",
    name: "Italian Game",
    ply: 6,
    title: "Why play c3 before d4?",
    intro:
      "White’s bishop on c4 looks straight at f7. The quieter question is how to build a center without giving Black an easy target.",
    answer:
      "4.c3 gives the d-pawn a partner. After a later d4 and ...exd4, White can recapture with a pawn and keep two pawns side by side. The price is that the b1-knight loses its usual square.",
    watch:
      "After 4...Nf6 the e4-pawn needs attention. Try 5.d3, then castle. Follow the queen’s knight in the lesson as it finds another route through d2 and f1.",
    compare: "scotch-game",
    contrast: "See what changes when White plays d4 immediately.",
  },
  {
    slug: "scotch-game",
    name: "Scotch Game",
    ply: 6,
    title: "Which piece should take on d4?",
    intro:
      "White opens the center on move three. Black has just taken the d-pawn, leaving a choice between two recaptures that put very different pieces in the firing line.",
    answer:
      "4.Nxd4 brings a knight to the center and leaves the queen at home. Compare 4.Qxd4? Nxd4, when Black’s c6-knight simply takes the queen.",
    watch:
      "After 4...Bc5, count the attackers on d4. Both the bishop and the c6-knight bear down on it. Try 5.Be3 to add a defender and develop at the same time.",
    compare: "italian-game",
    contrast: "Build up to d4 with a pawn on c3 instead.",
  },
  {
    slug: "ruy-lopez",
    name: "Ruy Lopez",
    ply: 6,
    title: "Can White win the e5-pawn?",
    intro:
      "Black has just played ...a6. White’s bishop attacks the knight defending e5, so trading on c6 looks like a way to pick up a pawn.",
    answer:
      "After 4.Bxc6 dxc6 5.Nxe5, Black has 5...Qd4. The queen attacks the knight and e4 together. After 6.Nf3 Qxe4+ the material is level again.",
    watch:
      "Try 4.Ba4 to keep the bishop. After ...Nf6 and castling, notice how a rook on e1 can defend e4. Repeat the capture calculation once the rook is there.",
    compare: "italian-game",
    contrast:
      "Compare the bishop’s pressure from c4 with its pressure from b5.",
  },
  {
    slug: "sicilian-defense",
    name: "Sicilian Defense",
    ply: 9,
    title: "Why does the Najdorf start with a6?",
    intro:
      "In the Open Sicilian, Black has traded a flank pawn for White’s d-pawn. Both white knights can reach b5. A small pawn move changes that calculation.",
    answer:
      "5...a6 takes b5 away from the knights and prepares ...b5. A knight landing on b5 could put extra pressure on d6 or jump to c7 with check.",
    watch:
      "Look at the d5-square before playing ...e5. The e-pawn would stop guarding d5, and the c-pawn is already gone. In the analysis board, try 6.Be3 e5 7.Nb3 and find a route for the c3-knight.",
    compare: "caro-kann-defense",
    contrast: "Compare two very different jobs for Black’s c-pawn.",
  },
  {
    slug: "caro-kann-defense",
    name: "Caro-Kann Defense",
    ply: 7,
    title: "Why bring the bishop out before e6?",
    intro:
      "Black has exchanged the d-pawn for White’s e-pawn. The c8-bishop has an open diagonal all the way to f5, and White’s knight on e4 gives it a target.",
    answer:
      "4...Bf5 develops with an attack on the knight. Once the bishop is outside the pawn chain, Black can play ...e6 without shutting it in.",
    watch:
      "After 5.Ng3 Bg6, check what happens if White pushes h4 and h5. A timely ...h6 vacates h7 so the bishop can step back there. Keep track of its exit squares before moving the other pieces.",
    compare: "french-defense",
    contrast: "See how Black plays when the bishop stays behind the e6-pawn.",
  },
  {
    slug: "french-defense",
    name: "French Defense",
    ply: 9,
    title: "Where should Black hit the pawn chain?",
    intro:
      "White has gained space with e5 and reinforced it with f4. Black’s knight has retreated to d7. Attacking the supporting pawns is often easier than attacking e5 directly.",
    answer:
      "5...c5 attacks d4, the other pawn holding e5. If White takes on c5, the d-pawn leaves the center. If White holds the tension, Black can increase the pressure with ...Nc6.",
    watch:
      "Compare ...c5 with ...f6 on the analysis board. The latter challenges e5 directly but also opens lines near Black’s king. Check which white pawn can recapture in each case.",
    compare: "caro-kann-defense",
    contrast: "Try developing the c8-bishop before committing to ...e6.",
  },
  {
    slug: "london-system",
    name: "London System",
    ply: 8,
    title: "How should White meet the c5 break?",
    intro:
      "Black’s c-pawn has just attacked d4. White already developed the dark-squared bishop to f4, so the center can be reinforced without trapping that bishop.",
    answer:
      "5.c3 supports d4 with a second pawn. After ...cxd4, White can often answer exd4, opening the e-file while keeping a pawn in the center.",
    watch:
      "The bishop that left c1 used to protect b2. Test 5...Qb6, which attacks b2 and supports the c5-pawn. With c2 vacant, 6.Qb3 is one way to offer a queen trade.",
    compare: "queens-gambit-declined",
    contrast: "Try using the c-pawn to attack d5 instead of supporting d4.",
  },
  {
    slug: "queens-gambit-declined",
    id: "queen-s-gambit-declined",
    name: "Queen’s Gambit Declined",
    ply: 7,
    title: "How can Black break the pin on f6?",
    intro:
      "White’s bishop on g5 puts the f6-knight in front of Black’s queen. The knight is allowed to move, but doing so could cost the queen.",
    answer:
      "4...Be7 puts a bishop between the knight and queen. Now a knight move can uncover an attack on g5. Black is also ready to castle.",
    watch:
      "Follow the c8-bishop. The move ...e6 protects d5 but limits this bishop. Look for a later ...c5 followed by exchanges in the center, or ...b6 and ...Bb7 to develop it on the long diagonal.",
    compare: "queens-gambit-accepted",
    contrast: "See what Black gains by taking on c4 instead.",
  },
  {
    slug: "queens-gambit-accepted",
    id: "queen-s-gambit-accepted",
    name: "Queen’s Gambit Accepted",
    ply: 4,
    title: "Does White need the pawn back immediately?",
    intro:
      "Black has taken the c4-pawn and given up a foothold on d5. White can use the time to develop while preparing a natural recapture.",
    answer:
      "3.Nf3 brings out a knight and controls e5. After 3...Nf6 4.e3, the f1-bishop has a clear path to c4. If Black continues 4...e6, White recovers the pawn with 5.Bxc4.",
    watch:
      "Once the bishop reaches c4, try ...c5 for Black. Watch how the pressure shifts to White’s d4-pawn. Ask which piece would recapture if the c-pawn takes there.",
    compare: "queens-gambit-declined",
    contrast: "Keep Black’s pawn on d5 and defend it with ...e6.",
  },
  {
    slug: "kings-indian-defense",
    id: "king-s-indian-defense",
    name: "King’s Indian Defense",
    ply: 7,
    title: "How does Black challenge a big center?",
    intro:
      "White owns c4, d4 and e4. Black has developed a bishop to g7 and a knight to f6. The key decision is which central pawn to prepare to advance.",
    answer:
      "4...d6 supports a future ...e5. After 5.Nf3 O-O, Black’s king is safe enough to start challenging d4. The g7-bishop will exert more pressure once the f6-knight moves.",
    watch:
      "Try 6.Be2 e5 7.d5. The center closes, so look for a way to move the f6-knight and push ...f5. Compare the lines available to the g7-bishop before and after that break.",
    compare: "nimzo-indian-defense",
    contrast: "Try preventing White’s easy e4 with an early bishop pin.",
  },
  {
    slug: "nimzo-indian-defense",
    name: "Nimzo-Indian Defense",
    ply: 6,
    title: "Why put the queen on c2?",
    intro:
      "Black’s bishop pins the c3-knight to the king. If Black exchanges on c3, recapturing with the b-pawn would give White two pawns on the c-file.",
    answer:
      "4.Qc2 prepares to recapture on c3 with the queen. It also points at e4. White invests a tempo in the queen to preserve the pawn structure and potentially keep both bishops.",
    watch:
      "After 4...O-O 5.a3 Bxc3+ 6.Qxc3, compare development. Black has castled, while White’s kingside pieces are still at home. Look for a quick ...d5 to open the center before White catches up.",
    compare: "kings-indian-defense",
    contrast: "Give White the center and attack it later.",
  },
  {
    slug: "scandinavian-defense",
    name: "Scandinavian Defense",
    ply: 5,
    title: "Where can the queen go after Nc3?",
    intro:
      "Black’s queen recaptured on d5 and White developed a knight with tempo. The immediate job is to save the queen while giving it something useful to do.",
    answer:
      "3...Qa5 moves the queen out of danger and lines it up with the white king along a5–e1. After 4.d4 the d2-square is empty and the c3-knight is pinned.",
    watch:
      "Play 4...Nf6 5.Nf3 c6. The c-pawn covers b5 and d5 and clears c7 for the queen. Compare this retreat route with 3...Qd8, which goes straight home.",
    compare: "caro-kann-defense",
    contrast: "Support ...d5 with a pawn so the queen can stay home.",
  },
  {
    slug: "grunfeld-defense", id: "gr-nfeld-defense", name: "Grünfeld Defense", ply: 8,
    title: "Why let White build a pawn center?",
    intro: "Black’s knight on d5 looks exposed. White can gain time by attacking it, but the pawn that chases it will need support.",
    answer: "5.e4 attacks the knight. After 5...Nxc3 6.bxc3, White has pawns on c3, d4 and e4. The c3-pawn protects d4, but it also sits on the long diagonal.",
    watch: "Try 6...Bg7 7.Nf3 c5. Trace the bishop’s path from g7 to d4. What happens to White’s center if the c3-pawn moves?",
    compare: "kings-indian-defense", contrast: "Compare Black’s immediate challenge on d5 with the slower ...d6 setup.",
  },
  {
    slug: "catalan-opening", name: "Catalan Opening", ply: 12,
    title: "How can White recover the c4-pawn?",
    intro: "Black has just taken on c4. White’s bishop on g2 points toward b7, but the knight on f3 blocks its view. Look for a move that attacks c4 without moving the knight.",
    answer: "7.Qc2 attacks the pawn along the c-file. If Black plays 7...a6 to prepare ...b5, White can consider 8.a4 to prevent that support.",
    watch: "Compare 8.Qxc4 b5. The pawn attacks the queen and gives Black time to put the c8-bishop on b7. Count how often the queen moves in each line.",
    compare: "queens-gambit-accepted", contrast: "Try recovering the pawn with the bishop instead.",
  },
  {
    slug: "slav-defense", name: "Slav Defense", ply: 8,
    title: "How does White stop Black from keeping the pawn?",
    intro: "After ...dxc4, Black would like to play ...b5 and support the extra pawn. White can challenge that plan from the edge of the board.",
    answer: "5.a4 controls b5. If Black plays ...b5 anyway, White can open the a-file with axb5. Black usually spends the tempo developing the light-squared bishop instead.",
    watch: "Follow 5...Bf5 6.e3 e6 7.Bxc4. Notice that Black got the bishop outside the pawn chain before closing the diagonal with ...e6.",
    compare: "semi-slav-defense", contrast: "See what changes when Black plays ...e6 with the bishop still on c8.",
  },
  {
    slug: "semi-slav-defense", name: "Semi-Slav Defense", ply: 10,
    title: "Why does Black wait to capture on c4?",
    intro: "The light-squared bishop on f1 can reach d3 in one move. Black can use the timing of that move to gain space on the queenside.",
    answer: "6.Bd3 supports e4. Now 6...dxc4 7.Bxc4 makes the same bishop move a second time, and 7...b5 attacks it again.",
    watch: "Try the capture one move earlier, before Bd3. White gets to develop with Bxc4 in a single move. That saved tempo explains the timing in the Meran Variation.",
    compare: "slav-defense", contrast: "See how White plays against an earlier capture on c4.",
  },
  {
    slug: "english-opening", name: "English Opening", ply: 4,
    title: "Where does White’s light-squared bishop belong?",
    intro: "White’s c4-pawn and c3-knight already control d5. A third piece can join them without committing either central pawn.",
    answer: "3.g3 prepares Bg2. From g2 the bishop looks through f3 and e4 toward d5, so White can delay Nf3 to keep this diagonal open.",
    watch: "After 3...g6 4.Bg2 Bg7 5.d3 d6, try 6.e4. The pawn blocks the bishop, but takes over its job of controlling d5. Look for a route to d5 for the c3-knight.",
    compare: "sicilian-defense", contrast: "Compare the c-pawn’s control of the center with colors reversed.",
  },
  {
    slug: "modern-defense", name: "Modern Defense", ply: 6,
    title: "How should White prepare a kingside attack?",
    intro: "Black has developed the bishop to g7 but left the knight on g8. White has room to build a battery on the c1–h6 diagonal.",
    answer: "4.Be3 develops a piece and clears c1. After 4...a6 5.Qd2 the queen supports Bh6, aiming to trade away Black’s strongest defender on the dark squares.",
    watch: "After 5...b5, check whether ...b4 will drive the c3-knight away from e4. The move 6.f3 gives e4 another defender before White decides where to castle.",
    compare: "kings-indian-defense", contrast: "Try a similar bishop setup against a center with a pawn on c4.",
  },
];

export function position(guide, lessons) {
  const lesson = lessons.find(
    (l) => l.id === "foundation-" + (guide.id ?? guide.slug),
  );
  if (!lesson || lesson.moves.length <= guide.ply)
    throw Error("Missing lesson for " + guide.slug);
  const board = new Chess();
  const san = [];
  let fen;
  for (const [i, move] of lesson.moves.slice(0, guide.ply + 4).entries()) {
    const { san: notation } = board.move(move);
    san.push((i % 2 ? "" : 1 + i / 2 + ".") + notation);
    if (i === guide.ply - 1) fen = board.fen();
    if (i === guide.ply && !(guide.answer + guide.watch).includes(notation))
      throw Error("Check answer for " + guide.slug);
  }
  return {
    board: new Chess(fen),
    moves: san.slice(0, guide.ply).join(" "),
    line: san.join(" "),
    id: lesson.id,
  };
}

export function openingPages(base, lessons) {
  const url = (slug) => base + "openings/" + (slug ? slug + "/" : "");
  const hub = {
    heading: "Chess opening guides",
    title: "Chess Openings Explained with Practice Positions",
    description:
      "Choose an opening, study a board position, and try a move before revealing the plan. Practice each line on a free interactive chessboard.",
    content:
      `<h1>Chess opening guides</h1>
      <p>Choose a position. Find a move, explain it to yourself, then compare your idea with the lesson.</p>` +
      ["1.e4", "1.d4", "1.c4"]
        .map(
          (start) =>
            `<h2>After ${start}</h2><div class="cards">` +
            guides
              .filter((g) => position(g, lessons).moves.startsWith(start))
              .map(
                (g) =>
                  `<a href="${url(g.slug)}"><strong>${g.name}</strong>${g.title}</a>`,
              )
              .join("") +
            "</div>",
        )
        .join("") + `<aside><small>For chess clubs</small><a href="${base}opening-club-sheet.pdf">Four opening decisions · Printable PDF</a>One page, four positions and a QR code for the explanations. Try 60 seconds per board with a partner.</aside>`,
  };
  const pages = { openings: hub };
  for (const g of guides) {
    const { board, moves, line, id } = position(g, lessons);
    const related = guides.find((other) => other.slug === g.compare);
    const side = board.turn() === "w" ? "White" : "Black";
    const cells = board
      .board()
      .flat()
      .map((p, i) => {
        const dark = (Math.floor(i / 8) + i) % 2;
        const piece = p
          ? `<img src="${base}pieces/${p.color}${p.type.toUpperCase()}.svg" alt="">`
          : "";
        return `<span class="${dark ? "dark" : "light"}">${piece}</span>`;
      })
      .join("");
    pages["openings/" + g.slug] = {
      heading: g.name,
      title: g.name + " – " + g.title,
      description:
        g.title +
        " Study the " +
        g.name +
        " after " +
        moves +
        " and play through the lesson on Matein4.",
      content: `<a class="back" href="${url()}">← Opening guides</a>
        <h1>${g.name}</h1>
        <article>
          <figure><div class="board" role="img" aria-label="Position after ${moves}. ${side} to move.">${cells}</div>
            <figcaption>${moves}</figcaption>
          </figure>
          <div><small>${side} to move</small><h2>${g.title}</h2><p>${g.intro}</p>
            <details><summary>Show the idea</summary><p>${g.answer}</p><p>${g.watch}</p>
              <strong>Practice line</strong><p class="line">${line}</p></details>
            <nav><a class="primary" href="${base}learn/lessons/#learn/lessons:${id}">Play the lesson →</a>
              <a href="${base}analysis/#analysis/fen:${encodeURIComponent(board.fen())}">Analyze this position</a></nav>
          </div>
        </article>
        <aside><small>Compare openings</small><a href="${url(related.slug)}">${related.name} →</a>${g.contrast}</aside>`,
    };
  }
  return pages;
}
