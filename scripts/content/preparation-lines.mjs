// Authored theory checkpoints. The generator extends these seeds with illustrative Stockfish play.
export const preparationLines = [
  {
    id: "najdorf-english-attack", family: "Sicilian Defense", eco: "B90", name: "Najdorf, English Attack with ...e5",
    san: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4 Ne2 Nh5",
    summary: "Compare the kingside pawn advance with Black’s queenside counterplay. The d5 square and the timing of ...b4 matter as much as the apparent race to the kings.",
    notes: [[12, "...e5 makes d5 a potential outpost but gains time against the d4 knight. Compare the structure with ...e6 before committing to one plan."], [19, "The king on c1 makes ...b5 and ...b4 moves with threats. Before pushing g4, calculate whether the c3 knight has a useful retreat after ...b4."], [26, "The knight on h5 blocks the h-pawn’s immediate advance and attacks g3 and f4. White can change the center or reroute a minor piece before resuming the attack."]],
  },
  {
    id: "sveshnikov", family: "Sicilian Defense", eco: "B33", name: "Sveshnikov, positional 9.Nd5",
    san: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Nd5 Be7 Bxf6 Bxf6 c3 O-O Nc2 Bg5 a4 bxa4 Rxa4 a5",
    summary: "White establishes a knight on d5 while Black accepts the d5 weakness in exchange for active pieces and a central majority.",
    notes: [[17, "9.Nd5 uses the weak square immediately. Contrast this with taking on f6 first, which can give Black doubled f-pawns after ...gxf6."], [21, "c3 restrains ...Nd4 and prepares Nc2, giving the a3 knight a route back. The move also changes the available queenside pawn breaks."], [28, "...a5 stops the rook from attacking an untouched a6 pawn. Black still needs to decide how to challenge d5, often by exchanging a piece rather than trying to chase the knight with a pawn."]],
  },
  {
    id: "berlin-endgame", family: "Ruy Lopez", eco: "C67", name: "Berlin endgame, 9.Nc3",
    san: "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3 Ke8 h3 h5 Bf4 Be7 Rad1 Be6",
    summary: "Study White’s kingside majority against Black’s bishop pair. The queens come off early, but coordination and king routes remain concrete problems.",
    notes: [[16, "Black loses castling rights but retains both bishops. The doubled c-pawns make Black’s queenside majority less mobile than White’s kingside majority."], [20, "...h5 controls g4 and makes a direct g-pawn advance more costly. White can develop and improve the rooks before trying to create a passer."], [24, "The bishops support central coordination while the king stays flexible. Look at which minor-piece exchanges improve the e5 pawn or expose it."]],
  },
  {
    id: "marshall-main", family: "Ruy Lopez", eco: "C89", name: "Marshall Attack, 12.d4",
    san: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 c6 d4 Bd6 Re1 Qh4 g3 Qh3 Be3 Bg4 Qd3",
    summary: "Follow the classical Marshall compensation. Black’s queen and bishops target the light squares around the king while White tries to finish development without conceding a decisive attack.",
    notes: [[16, "...d5 sacrifices a central pawn while White’s queenside pieces are still undeveloped. In preparation, compare Anti-Marshall move orders separately because the same pawn sacrifice may not arise."], [26, "The queen heads to h4 with real threats rather than merely recovering the pawn. White must calculate the weakening effect of g3 and Black’s follow-up ...Qh3."], [31, "Qd3 connects the queen to the kingside defense and supports e3. Check Black’s attacking moves before evaluating White’s extra pawn."]],
  },
  {
    id: "catalan-open", family: "Catalan Opening", eco: "E04", name: "Open Catalan, 7.Qc2",
    san: "d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 a4 Bd7 Qxc4 Bc6 Bg5 a5 Nc3 Na6 Rfd1 Nb4",
    summary: "Use the open Catalan to study how the long diagonal competes with Black’s queenside blockade and active development.",
    notes: [[15, "a4 discourages ...b5, but it also leaves b4 available as a potential knight square. Count both effects before treating a4 as a free gain."], [18, "The bishop moves to c6 after White recovers the pawn. It can contest the long diagonal before White’s e- and d-pawns become mobile."], [24, "The knight reaches b4, where it attacks d5 from the flank. White should compare central expansion with exchanges that remove the blockader."]],
  },
  {
    id: "grunfeld-exchange", family: "Grünfeld Defense", eco: "D85", name: "Exchange Grünfeld, 8.Rb1",
    san: "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Rb1 O-O Be2 Nc6 O-O b6 Be3 cxd4 cxd4 Bb7",
    summary: "White’s mobile center gives space, but it also gives Black concrete targets. Rb1 adds pressure on the b-file and keeps Black’s queenside development honest.",
    notes: [[15, "Rb1 puts a rook opposite b7 before the black bishop develops. The point is move-order pressure, not a direct threat to win the pawn on every reply."], [22, "...cxd4 changes White’s potential pawn center from d4/c3/e4 to d4/e4. Before pushing either central pawn, calculate the g7 bishop’s line and pressure from ...Bb7."], [24, "Both bishops point toward White’s central pawns. Compare protecting the center with advancing a pawn under favorable tactical conditions."]],
  },
  {
    id: "nimzo-rubinstein", family: "Nimzo-Indian Defense", eco: "E54", name: "Rubinstein, 4.e3 with Bd3",
    san: "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O dxc4 Bxc4 Nc6 a3 Bxc3 bxc3 Qc7 Bd3 e5 Qc2 Re8",
    summary: "Compare the bishop pair and potential central expansion with Black’s immediate pressure against c3, d4 and e3.",
    notes: [[19, "The b-pawn recaptures on c3 and supports d4. With the original c-pawn gone, White has no doubled c-pawns in this particular branch."], [22, "...e5 challenges d4 before White consolidates. The sequence of captures can matter more than the long-term bishop pair."], [24, "The rook supports e5 and prepares play on the e-file. White should calculate what happens after either pawn capture before choosing a quiet developing move."]],
  },
  {
    id: "kings-indian-bayonet", family: "King's Indian Defense", eco: "E97", name: "Mar del Plata, Bayonet Attack",
    san: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 b4 Nh5 Re1 f5 Ng5 Nf6 f3 c6 Be3 Bh6",
    summary: "The Bayonet Attack is a test of timing in a closed center. White expands on the queenside while Black can attack the king or change the center with ...c6.",
    notes: [[17, "b4 gains queenside space before Black’s knight and f-pawn build kingside pressure. Compare the moment to play c5 with the time required for ...f4."], [21, "Ng5 places the knight near e6 and h7. Blocking the center does not remove the need to calculate forcing piece moves."], [24, "...c6 challenges d5 and offers a different race from an immediate kingside pawn advance. Recalculate which files can open near each king."]],
  },
  {
    id: "semi-slav-meran", family: "Semi-Slav Defense", eco: "D47", name: "Meran, 8...a6",
    san: "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 a6 e4 c5 e5 cxd4 Nxb5 Nxe5 Nxe5 axb5",
    summary: "The Meran can turn into concrete calculation rather than slow development. Track the e-pawn, the queenside captures, and the exposed central files after each exchange.",
    notes: [[16, "...a6 backs up b5 and supports queenside expansion. White’s e4 gains space but also invites Black to strike at the center with ...c5."], [20, "...cxd4 removes White’s d-pawn instead of retreating the attacked knight immediately. Both sides need to calculate intermediate captures."], [24, "After the exchanges White’s knight remains on e5, and Black has an uncastled king. Material and threats must be counted anew rather than inferred from the opening name."]],
  },
  {
    id: "caro-advance", family: "Caro-Kann Defense", eco: "B12", name: "Advance, Short Variation",
    san: "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 O-O Nbc6 c4 dxc4 Qa4 Qc8 Nc3 a6 Rfd1",
    summary: "Compare the Short Variation’s quick development with the concrete ...c5 break. The e5 pawn grants space only while it remains tactically secure.",
    notes: [[10, "...c5 undermines d4 while the light-squared bishop is already outside the pawn chain. White can respond with development instead of automatically defending d4 with c3."], [17, "c4 attacks the d5 base directly. Before resolving tension, calculate the exposed diagonal to a4 and the possibility of pressure down the d-file."], [23, "The rook uses the open d-file while the black king is still in the center. Both sides should count development tempi and possible queen exchanges."]],
  },
  {
    id: "ragozin-pin", family: "Queen's Gambit Declined", eco: "D38", name: "Ragozin, 5.Bg5 with ...h6",
    san: "d4 Nf6 c4 e6 Nf3 d5 Nc3 Bb4 Bg5 h6 Bh4 dxc4 e3 b5 a4 c6 axb5 cxb5 Nd2 Bxc3 bxc3 Bb7",
    summary: "Black uses the pin on c3 to gain time for queenside expansion. White must decide whether to recover c4 immediately or challenge the pawns first.",
    notes: [[12, "Taking on c4 forces White to decide how to recover the pawn while the c3 knight is pinned."], [17, "axb5 challenges the support for c4. The recapture opens the c-file and leaves Black’s b5 pawn as a potential target."], [22, "The bishop on b7 sits behind Black’s d5 pawn. If the center opens, it can gain scope toward e4 and g2. Calculate that change before committing to e4."]],
  },
  {
    id: "winawer-poisoned-pawn", family: "French Defense", eco: "C18", name: "Winawer, Poisoned Pawn",
    san: "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6 f4 Bd7 Qd3 dxc3",
    summary: "White takes kingside pawns while Black attacks the center. Compare open files, king safety and forcing moves before judging the material balance.",
    notes: [[11, "The b-pawn recaptures on c3 and reinforces d4. Black’s c5 pawn can still undermine the center."], [16, "...Rg8 develops with tempo against the queen. White must account for the rook’s future pressure down the g-file."], [24, "...dxc3 puts a pawn on c3 and opens the d-file. White’s queen must balance central defense with the possibility of kingside play."]],
  },
  {
    id: "petrov-main", family: "Petrov's Defense", eco: "C42", name: "Classical Petrov, 5.d4",
    san: "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Bd6 O-O O-O c4 c6 Re1 Bf5 Qb3 Qd7 Nc3 Nxc3 Bxf5 Qxf5 bxc3",
    summary: "Resolve the tension around e4 and d5 before assuming the symmetrical opening will stay quiet. Watch how the two recaptures on c3 change the center.",
    notes: [[10, "...d5 gives the e4 knight a pawn anchor. White can contest the center by c4 and development before trying to dislodge it."], [19, "Qb3 eyes b7 and adds pressure to d5 after a possible cxd5. The queen’s position also makes queenside tactics more concrete."], [25, "bxc3 reinforces d4. White now has adjacent pawns on c3 and c4, so calculate the timing of cxd5 rather than evaluating those pawns in isolation."]],
  },
  {
    id: "taimanov-english-attack", family: "Sicilian Defense", eco: "B48", name: "Taimanov, 7.Qd2",
    san: "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Bb4 f3 Ne5 Qe1 b5 Qg3 O-O",
    summary: "Compare the pressure on the c3 knight with White’s ability to attack after opposite-side castling. Decide whether moving the queen gains a useful threat or simply costs time.",
    notes: [[13, "Qd2 prepares queenside castling and keeps the queen available for a kingside transfer."], [16, "...Bb4 pins the c3 knight to the queen on d2. Before moving the knight, check whether the queen can leave the diagonal with a threat."], [21, "Qg3 pressures g7. Black’s queenside pawns are also advancing, so White should compare immediate tactical threats before starting a slower pawn storm."]],
  },
  {
    id: "english-four-knights", family: "English Opening", eco: "A29", name: "Four Knights, kingside fianchetto",
    san: "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 Bb4 Bg2 O-O O-O e4 Ng5 Bxc3 bxc3 Re8 d3 exd3 exd3 d5 cxd5 Nxd5",
    summary: "This reversed Sicilian structure can open quickly. Compare Black’s early e-pawn advance with White’s control of the long diagonal and central exchanges.",
    notes: [[12, "...e4 gains space with tempo against the f3 knight. White must choose the retreat with the coming ...Bxc3 in mind."], [15, "The b-pawn recapture opens the b-file and leaves two c-pawns. White’s g2 bishop remains active if the center opens."], [22, "The central exchanges remove Black’s e- and d-pawns. Reassess the exposed files and the activity of Black’s centralized knight."]],
  },
];
