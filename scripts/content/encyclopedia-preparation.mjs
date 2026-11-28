export const preparationEntries = [
  {
    id: "preparation-transposition", title: "Opening transposition", category: "Openings",
    aliases: ["move order", "position search", "FEN"], source: "https://en.wikipedia.org/wiki/Transposition_(chess)",
    body: "A transposition occurs when different move orders reach the same position. For preparation, match piece placement, the side to move, castling rights, and any legal en passant capture. Move numbers alone do not tell you whether positions are equivalent.",
    sections: [
      { title: "Two routes to the same position", body: "1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 and 1.c4 Nf6 2.Nc3 e6 3.d4 Bb4 both reach the same Nimzo-Indian position with White to move." },
      { title: "What to prepare separately", body: "The second move order allows Black to choose 1...e5. A match at move three does not replace coverage of independent options at moves one and two." },
    ],
  },
  {
    id: "preparation-anti-marshall", title: "Anti-Marshall move orders", category: "Openings",
    aliases: ["Marshall Attack", "8.a4", "8.h3", "C88"], source: "https://en.wikipedia.org/wiki/Ruy_Lopez#Marshall_Attack",
    body: "The Anti-Marshall is a family of Ruy Lopez choices that avoid the immediate Marshall after 7...O-O 8.c3 d5. White can play 8.a4, 8.h3, or another move before committing the c-pawn.",
    sections: [
      { title: "8.a4 and the b5 pawn", body: "a4 questions Black’s queenside space. After ...Bb7, the b5 pawn is still a target, but Black develops an active bishop. Recalculate any ...d5 break from the actual position." },
      { title: "8.h3 and move-order costs", body: "h3 controls g4 at the cost of a tempo. Check both immediate central breaks and quieter Spanish positions. Avoid relying on a continuation memorized from 8.c3." },
    ],
  },
  {
    id: "preparation-berlin-majorities", title: "Berlin endgame majorities", lesson: "prep-berlin-endgame", category: "Openings",
    aliases: ["Berlin wall", "bishop pair", "doubled c-pawns"], source: "https://en.wikipedia.org/wiki/Ruy_Lopez#Berlin_Defence",
    body: "The queen exchange after 8.Qxd8+ Kxd8 leaves White a kingside pawn majority and Black the bishop pair. Black’s doubled c-pawns affect queenside mobility, while the king can eventually help defend or attack central squares.",
    sections: [
      { title: "White’s choices", body: "Compare improving the rooks and king with pushing f4 or g4. The e5 pawn can restrict Black, but it may also become overextended if its supporting pieces are exchanged." },
      { title: "Black’s choices", body: "Look for useful bishop diagonals and compare ...h5 with quieter development. A timely ...c5 can gain space, but check whether the advance leaves a vulnerable pawn or square behind." },
    ],
  },
  {
    id: "preparation-open-catalan", title: "Open Catalan pawn recovery", lesson: "prep-catalan-open", category: "Openings",
    aliases: ["Catalan", "dxc4", "long diagonal"], source: "https://en.wikipedia.org/wiki/Catalan_Opening",
    body: "In Open Catalan structures Black captures on c4. White often chooses between recovering the pawn immediately and using the g2 bishop’s diagonal to make Black’s pawn-holding setup difficult.",
    sections: [
      { title: "Compare 7.Qc2 with 7.Ne5", body: "Qc2 attacks c4 directly. Ne5 centralizes with the possibility of Nxc4 and can make Black account for threats against the queenside before choosing a defense." },
      { title: "The price of a4", body: "a4 discourages ...b5. It also gives up the option of controlling b4 with the a-pawn, so check whether a black knight can settle there and attack d5 or c2." },
    ],
  },
  {
    id: "preparation-grunfeld-center", title: "Exchange Grünfeld pawn center", lesson: "prep-grunfeld-exchange", category: "Pawn structures",
    aliases: ["Grunfeld", "mobile center", "Rb1", "d4 e4"], source: "https://en.wikipedia.org/wiki/Gr%C3%BCnfeld_Defence",
    body: "In the Exchange Grünfeld, White builds a broad center with pawns on d4 and e4. Black uses piece pressure and the ...c5 break to provoke a decision about how that center will advance or be exchanged.",
    sections: [
      { title: "Before pushing d5", body: "Check whether the advance opens the g7 bishop toward c3 or b2, and whether the remaining e4 pawn can be attacked by pieces. A protected passed pawn can justify the advance; gaining one tempo may not." },
      { title: "Before exchanging on d4", body: "Consider which white pawn will recapture. A recapture from c3 can keep two adjacent central pawns, but c3 no longer shields the diagonal and the b-file may already be open." },
    ],
  },
  {
    id: "preparation-bayonet-clock", title: "Bayonet Attack timing", lesson: "prep-kings-indian-bayonet", category: "Openings",
    aliases: ["Mar del Plata", "King’s Indian", "9.b4"], source: "https://en.wikipedia.org/wiki/King%27s_Indian_Defence",
    body: "After the center closes with d5, the Bayonet Attack uses b4 to accelerate queenside play. Black may challenge the center with ...c6 or launch kingside play with ...f5 and related pawn advances.",
    sections: [
      { title: "Count useful moves, not just pawn moves", body: "Before c5, locate the file that will actually open and the rook that can use it. Before ...f4, calculate how Black will bring a knight, bishop, or queen into the attack." },
      { title: "A concrete preparation checkpoint", body: "In the 9...Nh5 10.Re1 f5 branch, calculate 11.Ng5 and Black’s replies before assuming either side can continue its flank plan undisturbed." },
    ],
  },
  {
    id: "preparation-meran-break", title: "Meran central counterstrike", lesson: "prep-semi-slav-meran", category: "Openings",
    aliases: ["Semi-Slav", "Meran Variation", "...c5"], source: "https://en.wikipedia.org/wiki/Semi-Slav_Defense",
    body: "In the Meran, ...dxc4 and ...b5 gain queenside space while White builds a center. Black’s ...c5 counterstrike aims to open lines before White can consolidate e4 and d4.",
    sections: [
      { title: "Evaluate 9.e4 c5 10.e5", body: "The attacked knight is only one part of the calculation. Examine ...cxd4, the availability of Nxb5, and any checks or captures on e5 before deciding whether a retreat is necessary." },
      { title: "Return to the position after the exchanges", body: "Recount material and inspect both kings. The original c- and d-files can open quickly, and an uncastled king may be the decisive target even in a materially balanced line." },
    ],
  },
  {
    id: "preparation-uci-scores", title: "Reading engine candidate lines", category: "Chess technology",
    aliases: ["MultiPV", "centipawn", "search depth", "Stockfish"], source: "https://official-stockfish.github.io/docs/stockfish-wiki/UCI-%26-Commands.html",
    body: "An engine line shows a plausible best-play continuation at a particular search depth. MultiPV searches several candidates, which helps compare decisions, but each candidate can receive less attention than in a single-line search.",
    sections: [
      { title: "Repeat the search at the decision", body: "Compare candidates at the same root position and similar depth. Then analyze the most critical child positions separately to see whether a tactical resource survives deeper search." },
      { title: "Check the score convention", body: "Know whether the interface reports White’s perspective or the side to move. A centipawn score and a mate distance are different quantities. Neither gives a move’s practical difficulty for a human." },
    ],
  },
  {
    id: "preparation-repetition-rights", title: "Position identity in repetition", category: "Rules & competition",
    aliases: ["threefold repetition", "fivefold repetition", "castling rights", "en passant"], source: "https://handbook.fide.com/chapter/E012023",
    body: "For repetition, the same side must be to move, the same kinds and colors of pieces must occupy the same squares, and the possible moves must be the same. Moving a king and returning it can therefore change the position even if the board looks identical.",
    sections: [
      { title: "Claim and automatic draw", body: "Under FIDE rules a valid threefold repetition can be claimed. Five occurrences draw automatically. The occurrences need not be consecutive." },
      { title: "Check hidden rights", body: "An available legal en passant capture or changed castling rights can distinguish two diagrams. The halfmove clock and fullmove number are not part of this comparison." },
    ],
  },
  {
    id: "preparation-rook-checking-distance", title: "Checking distance in rook endings", category: "Endgame Lessons",
    aliases: ["side checks", "rook and pawn", "short side", "long side"], source: "https://en.wikipedia.org/wiki/Rook_and_pawn_versus_rook_endgame",
    body: "A defending rook can often give safer side checks from farther away. If it checks from too close, the advancing king may approach and drive the rook away while staying near its pawn.",
    sections: [
      { title: "Short side and long side", body: "An off-center pawn divides the board into unequal widths. When the defensive setup permits it, the king can keep to the short side and leave the long side available for rook checks." },
      { title: "Calculate the shelter", body: "Checking distance is a guide. Always check whether the opposing king can hide behind its own pawn, interpose a rook, or reach the checking rook before the next forcing move." },
    ],
  },
  {
    id: "preparation-reserve-tempi", title: "Reserve tempi in pawn endings", category: "Endgame Lessons",
    aliases: ["spare tempo", "opposition", "zugzwang"], source: "https://en.wikipedia.org/wiki/Opposition_(chess)",
    body: "A reserve tempo is a safe move kept in reserve, often a pawn advance. It can pass the move to the opponent without moving a king away from its key squares.",
    sections: [
      { title: "Compare one square with two", body: "A pawn on its starting rank can sometimes advance one square now and one later. The immediate double push reaches the same destination in one turn, which can be the wrong parity in an opposition fight." },
      { title: "Test whether the tempo is safe", body: "Check captures, en passant, pawn races, and whether the advance opens an entry square for the opponent. A move that changes the evaluation for another reason is not a free waiting move." },
    ],
  },
  {
    id: "preparation-underpromotion", title: "Underpromotion and stalemate", category: "Endgame Lessons",
    aliases: ["Saavedra", "rook promotion", "knight promotion"], source: "https://en.wikipedia.org/wiki/Saavedra_position",
    body: "Promotion to a piece other than a queen can change the available checks and escape squares. A rook or bishop may avoid stalemate, and a knight can deliver a check that none of the other promotion choices gives.",
    sections: [
      { title: "Calculate the opponent’s first reply", body: "Before promoting, check whether the opponent has a legal move if the promotion gives no check. Also look for a sacrifice that forces a recapture and then stalemate, as in the Saavedra study." },
      { title: "Do not stop at the promotion", body: "Look one move further for forks, counterpromotion, and immediate checks. The right piece is the one that wins or draws the concrete position, regardless of its usual material value." },
    ],
  },
];
