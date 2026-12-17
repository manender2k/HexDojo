# Hex: whole-board strategy, opening theory and expert mindset

**Read this first (reliability notes for the report writer)**

- Coordinates are HexWiki-style: column letter then row number (c2 = column c, row 2). In HexWiki diagrams **Red (Vertical) connects top (row 1) to bottom (row n); Blue (Horizontal) connects left (column a) to right** — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)). Red moves first on HexWiki pages.
- Seymour's book uses Black/White on 13x13. From his text (a-file openings "break up White's edge"; c12 is "on Black's second row") Black = rows 1 to 13 (same as HexWiki Red), White = columns a to m (same as HexWiki Blue). This mapping is my inference, not stated on the page.
- Pages were read through a text extractor. **Diagram content (shaded swap maps, stone positions, numbered joseki) did not survive.** Only coordinates stated in prose are reported. Every place where a diagram is needed to finish an illustration is listed under Gaps. Nothing below was run or checked on a board or engine by me.
- I made 21 tool calls (over the 15 guideline). Sources not reached: Browne's book, Hayward's "Hex: The Full Story", LittleGolem/HexWorld forums, Reddit, YouTube, HexHex/MoHex project pages, HexWiki "Basic_strategy_guide"/"Tempo" (both 404 under those names).

---

## 1. Opening theory, swap rule, swap maps, joseki

### Takeaway
With swap, the first player deliberately plays a "fair" move, usually on the a-file, the second row near the acute corner (a2/b2/c2, a3) or the obtuse-corner region; central moves get swapped. Without swap the centre is strongest. Modern (KataHex-era) opening play is about corners: 4-4 / 5-5 in obtuse corners, 5-4 in acute corners, and staying off your own edge.

### Cited Findings

**How the swap rule shapes the first move**
- After the first move only, the second player may take over that move and switch sides. A very strong opening gets swapped; a very weak one is declined, so the opener aims for roughly equal chances — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [HexWiki Openings](https://www.hexwiki.net/index.php/Openings)
- Rule of thumb: swap any opening except one on the first row adjacent to the opener's own edge and not in the obtuse corner — [HexWiki Openings](https://www.hexwiki.net/index.php/Openings)
- Central moves are generally too strong and should be swapped; moves on the first player's own edge (except the obtuse corner) are generally too weak — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- "When in doubt, swap" is a common lazy heuristic because an extra stone often helps; the opener can exploit it by choosing a move that is probably slightly losing. Varying openings can confuse opponents — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Moves the wiki calls fair and commonly played: a2, a3, b2, c2; others that may be tried on 11x11: a4 to a8, a11, c10 (presented as suggestions, not verified) — [HexWiki Openings](https://www.hexwiki.net/index.php/Openings)

**Without swap**
- The centre is the strongest opening without swap — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- On 11x11 without swap: centre is a good choice against stronger players; corner moves such as c4 or d8 "may give an easier game"; f6 connects the two sides but blocks little, while d5 both connects and attacks the opponent's edge — [HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)
- Acute corner a1 and neighbouring b1 are proven losing first moves (so never swap them) — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Engine scale of the first-move advantage: on 15x15 the strongest no-swap move is d12 at 99.4% win rate (888 Elo); on 19x19 the strongest is 95.7% (539 Elo), per the KataHex swap map — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

**Small boards (5x5 to 9x9)**
- All opening outcomes are known up to 9x9: 2x2 to 5x5 solvable by hand, 6x6 by Queenbee, 7x7 by Hayward (domination), 8x8 by Javerberg and independently Hayward et al. (IJCAI 2009), 9x9 by Pawlewicz and Hayward. 10x10 is unsolved; the wiki's 10x10 map is a KataHex guess (winning cells at least 94.4% self-play win rate, losing cells at most 2.6%) — [HexWiki Small boards](https://www.hexwiki.net/index.php/Small_boards)
- These solved maps are exact swap maps: swap a winning cell, decline a losing one — [HexWiki Small boards](https://www.hexwiki.net/index.php/Small_boards); [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Enderton solved all 6x6 openings in 1995; many 7x7 openings were solved by 2003 — [arXiv 2008.06359](https://arxiv.org/pdf/2008.06359)

**10x10 (Basic guide's swap rules; Red = Vertical)**
- (1) Don't swap Vertical's border-row moves except the obtuse corner; (2) don't swap a2 or b2 (or symmetric i9, j9); (3) swap everything else. a2, b2, c2, a3 are "too close to call" — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- Against strong players: border hexes (except a1), b2, c2; b2 to d2 are the only good non-border moves against experts. Against weaker players try one-out-from-the-obtuse-corner (b9 / i2), which they underrate — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- Example opening sequence: 1. a2, swap, f5, c6. Common reply to a border opening is the central e6/f5; the third move should block on the side farthest from the edge — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- The guide's author considers the central reply overrated, and a later update says top 13x13 players prefer a reply on the fifth row from one of their own edges over the centre (g7) — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))

**11x11 (Red opens; evaluations from strong players plus leela_bot / neurobenzene)**
- 11x11 is "a tactical board size and games can be over very quickly." Popular on Little Golem: c2, i2, a3, a11 — [HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)
- Never swap a1, b1; a9 probably should not be swapped; relatively balanced (taste decides): a3 to a8, a10, a11, c2, c10. The 11x11 map is explicitly "somebody's subjective guess" — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Per-opening verdicts — [HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11):

| Opening | Verdict | Why / standard reply |
|---|---|---|
| a2, b2, c2 | c2 >= b2 >= a2. c2 most popular; many strong players think it slightly losing and do not swap | 2nd/3rd-row ladder escapes. Typical: Red takes acute corners, Blue plays 4-4 in both obtuse corners (or 4-4 and 5-5). Red's key threat is b5 plus b8 cutting Blue's edge |
| a3 | Weak, about a2; usually not swapped | Escapes 2nd-row ladders, not 3rd |
| d2 / f2 / d1 | Weaker than c2 / weaker still / weaker than a1 to c1 | Blocks Blue's edge less |
| a4 | Strong; swap | Switchbacks; with b5 escapes ladders up to the 6th row |
| b4 | Probably winning but weaker than it looks; neurobenzene rates it among the fairest | Blue replies c2 |
| a5 | Likely stronger than a4; swap | Combines with b3 / b6 |
| a6 | Fairly strong | Splits Blue's edge; combines with b7 |
| a7 | Stronger than a6 | Combines with b8; Blue answers 3-3 in the obtuse corner then minimaxes |
| a8 | Fairly strong, playable | Blue: b10 or d3 |
| a9 | Fairish, losing side | Blue's b10 nearly neutralises it; if Blue omits b10, Red plays b10 himself |
| a10 | Too strong | Combines with b8 |
| a11 | Somewhat strong; strong players swap | Escapes 2nd-row ladders |
| i2 | Fair; top players think likely losing, rarely swap | Stops Blue's 4-4 in that corner (undermining j3); combines with h4 |
| f3 / h3 | Probably strong / strong but playable | Blue's j2 minimax blunts h3 |

- Conflict to note: the Swap-rule page lists a4 and a5 among "relatively balanced" moves, while the Openings-on-11x11 page says swap them. Both pages admit subjectivity — [Swap rule](https://www.hexwiki.net/index.php/Swap_rule); [Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)

**13x13 (Seymour; Black opens, see convention note)**
- Fair: a13 ("very fair"), c12 (fair), c2 (somewhat fair). Weak, usually not swapped: a2, b2, a3, a11. Strong, swap: a4 ("I'm always happy to see my opponent open at a4"), a5, a6, a10; a7 somewhat strong. b12 would be much too strong — [Seymour ch. 8](http://www.mseymour.ca/hex_book/hexstrat7.html)
- Opening principle: claim at least one corner on each of your edges early; avoid taking both corners on one edge while a corner on the other is open — [Seymour ch. 8](http://www.mseymour.ca/hex_book/hexstrat7.html)
- Illustration-ready move lists (Black, White, Black, ...) — [Seymour ch. 8](http://www.mseymour.ca/hex_book/hexstrat7.html):
  - c2, e9, j9 (White takes one obtuse-side corner, Black the acute; White aims for opposing obtuse-corner stones)
  - c2, i10, e9
  - a3, e9, then Black j9 or k10, White i5 (strong for White: opposing obtuse-corner stones)
  - a4, e9, j9, i5 and a4, i10, e9
  - a7, d3 (Black options: c3, b5, j9, i5)
  - a9, d10, j9
  - c12, e4, i5, i10 and c12, e9, j9, i5 (then Black d5)
  - a13, e4, i5, i10 (balanced) and a13, e4, j9, i5; a13, i10, d5
  - Recurring 13x13 corner points across all lines: e4, e9, i5, i10, j9, d5, d10, d3
- HexWiki's 13x13 swap maps come from Seymour and from leela_bot ("close" = 40 to 60% win odds). 13x13 bot win probabilities quoted on the 11x11 page: a1 to c1 24%, d1 15%, c3 76%, f3 55% — [Swap rule](https://www.hexwiki.net/index.php/Swap_rule); [Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)

**14x14 and 15x15**
- 14x14 map: Mason Mackaman's exploration with KataHex 20240812 and later; graded by win-rate bands (1/6 to 1/4, 1/4 to 1/3, 1/3 to 1/2). 15x15 map: KataHex; "close" = 26.5 to 73.5% — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

**19x19 (page "heavily influenced by" KataHex; last modified 25 June 2026)**
- Fairest openings: e3 (KataHex about 47% for Red if not swapped; Blue's good local reply f6) and n3. a10 and a13 to a15 relatively balanced; a11, a12 too strong; b17 should be swapped but is "weaker than it looks"; f3, g3 are weaker choices if Red wants not to be swapped — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Replies: to a-file openings Blue usually plays 4-4 in the obtuse corner; to a16 the 2-2 obtuse corner; against q2 Blue should avoid 4-4; against b4, c2 works but KataHex prefers e5 or f6; after c2, Red's b5/c6 follow-ups are too close on 19x19 — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Where to put early stones with nothing nearby: acute-corner attacking points, the short diagonal (especially near the 4-4 / 5-5 obtuse points), and the middle of the opponent's 4th to 6th rows. Weak: the b4-c5-d6 diagonal. Avoid moves close to your own edge unless answering a joseki — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Swap bands: "close" = 35 to 65%; "moderately balanced" = 32.5 to 35% or 65 to 67.5% — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

**Joseki (corner patterns)**
- Corners are named N-M by distance from the two edges: acute 5-4, 6-5, 7-6; obtuse 4-4, 5-5 — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Acute corner: 4-3 is almost always inferior to 5-4 (local reply usually 3-3); against 5-4 the 4-4 "high intrusion" is preferred, especially on 13x13 and larger — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Obtuse corner: respond in the obtuse corner even when it is occupied. Against the 4-4 KataHex has one clear favourite reply, giving the invader a 3rd-row ladder escape via edge template III2a. The 4-2 block against 5-5 is standard on 13x13 but weaker on 19x19 — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex); [Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Blocking a lone 4th-row stone: four candidate blocks forming two bridge-apart pairs; against 5th-row stones the outer two are preferred; against 6th-row stones all four are often fine — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- A hexanna1 "Hex Study" site offers an Opening Explorer, Joseki Explorer and Local Pattern Explorer showing KataHex win rates for the side to move — [Hex Opening Explorer](https://hexanna1.github.io/hex-study/openings.html)

### Inferences
- A size-independent beginner swap rule that agrees with every source: decline a1/b1-type and own-first-row moves, swap anything central or on the 3rd row and beyond towards the middle, and treat a2/a3/b2/c2 as "your choice".
- Fair openings are fair because they are ladder escapes that do little else. The tables above consistently explain strength by (a) which ladders the stone escapes and (b) how much it splits the opponent's edge.
- On small boards (5x5 to 9x9) exact solved maps exist, so swap decisions can be memorised; on 11x11 and up they are judgement plus engine estimates.

### Gaps
- **Exact swap-map cell lists for 5x5 to 9x9, 13x13, 14x14, 15x15, 19x19** are in diagrams only. The writer or illustrator must read them off the pages directly: [Small boards](https://www.hexwiki.net/index.php/Small_boards), [Swap rule](https://www.hexwiki.net/index.php/Swap_rule).
- Joseki move orders on the 19x19 page came through as scrambled digit strings; no coordinates recovered.
- The "short diagonal" as the reason the centre is strong, and Nash's strategy-stealing proof that the first player wins without swap, are well known but I did not fetch a source for either this session.
- HexWiki pages "A3 opening", "Center opening", "The Hungarian (opening)" exist but were not read.

---

## 2. Core strategic principles

### Takeaway
Strong players treat attack and defence as one act: find the weakest link (yours or theirs) and play the move that fixes yours while breaking theirs. Blocks are played at a distance, connections are kept as loose as they can safely be, and territory (useful empty cells next to live stones) is the currency.

### Cited Findings
- **Offence equals defence.** No draws, so completing your connection blocks the opponent and vice versa. Thinking defensively is usually easier: target the opponent's hardest connection and make it harder — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs)
- **Weakest link.** "Your position is only as good as your weakest link." Each move should improve your weakest link or weaken the opponent's; a move that does both is strong. In the guide's example one cell (f6) is the weakest point for both sides and whoever plays it wins — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs)
- **Proverbs (all eight):** offence equals defence; consider playing in the wrong direction (edge-parallel "ropes" make crossing easier); weakest link; do not play an isolated piece with three or fewer liberties; your opponent's key point is also yours; play at the point of symmetry; when in doubt, play elsewhere; don't defend the indefensible — [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs)
- **Centre.** Most important region: central stones give more options and are about equidistant from both edges; distance weakens a potential link — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- **Multiple threats.** Make each move achieve at least two goals; a single threat is easy to answer — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- **Blocking at a distance** (Basic guide, 10x10 example) — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)):
  - Adjacent block (g7 in the example): opponent steps around (f7); no progress. Repeating this at the head of a chain is the classic beginner error.
  - Bridge-distance block (f8): opponent bridges around at an angle (h7); answer h8 or g9.
  - Classic block, one cell further back (e9 or f9): with f9, a bridge to f8 is met by e9, to h7 by h8, to e7 by d8. Less useful below 11x11.
  - Indirect block: Red g4, Blue e6. If Red g3, Blue g5 cuts; if Red f6, Blue e8 completes the block.
- **Strong vs weak blocks (Rydh, via Seymour).** A strong block upgrades your 1-move connection to strong or downgrades the opponent's from 1-move to 2-move. A weak block (template intrusion) reduces a strong connection to 1-move and forces a reply. You need a strong block to win; good weak blocks supply the stones for it — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Territory.** Empty cells adjacent to stones that could still take part in a connection. A stone that can never connect is useless and its neighbours ("useless triangle") are worth nothing; it can be mentally recoloured as the opponent's — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Minimaxing.** Among moves that keep a connection, prefer the one that keeps it as weak as is still sufficient, so the stone works harder in the other direction — [HexWiki Advanced guide](https://www.hexwiki.net/index.php/Advanced_(strategy_guide)); [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
  - Example from the Advanced guide: after 1. a3 e4, Red plays 2. f5 (as far from the top as possible); after Blue e3, Red g4 rather than g3. The author later admits f5 can be refuted.
- **But do not over-minimax.** KataHex: humans minimax too often; two adjacent stones on the 5th or 6th row of your own edge is usually a mistake. On 13x13 Red's b8 beats a10 because it combines with c2 and b5 — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- **Stay off your own edge.** One of the most common human mistakes; treat own-edge moves as a last resort, avoided for roughly the first 30 to 40 moves on 19x19. Acceptable when adjacent to existing stones, in joseki, or when pushing a ladder as attacker — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- **Corners and rows.** Obtuse corners get 4-4 / 5-5 stones, acute corners 5-4; good lone stones sit on the short diagonal or in the middle of the opponent's 4th to 6th rows — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- **Ladder escapes are whole-board assets.** They influence play over a wide area; check escapes on every edge before each move — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Go analogy.** Proverbs are adapted from Go; the Basic guide compares Hex complexity to Go on the same board size — [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs); [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))

### Inferences
- "Play where you are weakest" and the "defender mindset" are the same instruction as weakest-link plus offence-equals-defence: locate the opponent's hardest crossing and sit in it at a distance.
- The 4th and 5th rows matter because a stone there is still connected to the edge by template (ziggurat on row 3, larger templates on 4 and 5) while facing the centre. The sources give the pieces (templates IV/V, "5th row from own edge" reply) but do not state this as one sentence.
- Old advice (minimax, classic block) and KataHex advice partly pull against each other: the engine wants efficiency away from one's own edge and thinks humans protect edges too early.

### Gaps
- No source fetched explicitly states the acute-vs-obtuse corner value comparison or an "influence vs territory" Go analogy in so many words.
- The leading-stone coordinate in the Basic guide's blocking examples was in a diagram; the illustrator needs the original figure.
- Browne's "Hex Strategy" and Hayward's "Hex: The Full Story" were not consulted. The Basic guide notes Browne's strategy is sound but his swap rules are incorrect — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))

---

## 3. Initiative and tempo

### Takeaway
Initiative (sente) is often decisive: prefer a small gain that keeps it over a large gain that loses it. Forcing moves are valuable only if they gain territory or an escape; intruding for its own sake settles a question in the opponent's favour.

### Cited Findings
- Having the initiative = choosing where to play next; called sente, the opposite gote (terms from Go). It is "a great advantage" that "often turns out to be decisive" — [HexWiki Initiative](https://www.hexwiki.net/index.php/Initiative)
- A move that is not forcing enough hands over the initiative. Initiative can be local: the opponent may delay with a forcing move elsewhere but must eventually answer. In ladders the attacker holds it (chooses when to pivot or corner); the defender pushes or yields — [HexWiki Initiative](https://www.hexwiki.net/index.php/Initiative)
- A small gain that keeps the initiative often beats a big gain that gives it up, because the big move can usually be played later — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- A weak threat that can be ignored risks losing the initiative — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Intruding well.** A bridge intrusion gains territory on one side only, so choose the side facing the centre. In ziggurats, outside intrusions are generally better than central ones — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html); [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion)
- **When not to intrude.**
  - KataHex: do not peep at an opponent's bridge without a stone already nearby (wrong about 80% of the time); it settles the question for the defender. Mentally treat the peep point as already yours — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
  - Do not intrude where the reply is a minimaxing move, where the stone becomes useless, or where the opponent is connected by another route — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html); [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion)
  - "Leave the question open": do not resolve an A-or-B choice early; play elsewhere — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- **Answering intrusions.** Weigh territory given against territory gained; if you must give some, give the least useful. A double-threat reply can leave no useful intrusion point (Seymour's example prefers m2 to l3) — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Tenuki.** Ignoring an intrusion regains the initiative when the threatened link is not vital, since cutting costs the opponent a second move. Much more available early than late. "When in doubt, play elsewhere." A classic block can be left unanswered — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html); [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs); [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- **Breaking a bridge with tempo.** Play in the middle with a threat that must be answered elsewhere, then take the other cell — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- **Ladders.** Defender: push, let the attacker connect in exchange for territory, or yield. Attacker: push, pivot, or corner. On 15x15 and up ignore switchbacks and ladder-creation templates — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- **Advance ladder escapes / tricks.** a3 is not a valid 3rd-row escape alone: ladder one cell short, then two-chain up. "Tom's move": after 1. b9 b10 2. c9 c10 Red wins with 3. f8, and 3...e9 4. g7. Parallel ladder: start a second ladder first so the escape climbs higher — [HexWiki Advanced guide](https://www.hexwiki.net/index.php/Advanced_(strategy_guide))
- **Don't defend the indefensible.** If the opponent cannot be stopped locally, take compensation elsewhere; failed defence strengthens them — [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs)

### Inferences
- The phrase "don't intrude your own options away" matches three sourced ideas: the 80% bridge-peep rule, "leave the question open", and Seymour's useless-stone warning.
- A usable rule: intrude only when the stone left behind gains centre-facing territory or a ladder escape, and the reply does not improve the opponent.

### Gaps
- HexWiki "Tempo" returned 404 and "Forcing move" was not read; no standalone definition of tempo was sourced.
- The Tom's-move coordinates lack the board size and surrounding stones (diagram only).

---

## 4. Efficiency and judging who is ahead

### Takeaway
Bridges cover ground twice as fast as solid chains and are the default link; solid chains waste moves. Position is judged by how many moves each side's weakest connection still needs, not by stone count.

### Cited Findings
- Bridge example: stones on b2 and c3 with b3 and c2 empty; the opponent takes one cell, you take the other. Bridges spread twice as fast as adjacent moves — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- KataHex: prefer bridges; adjacent stones, trapezoids, crescents and hammocks are usually less efficient. With no enemy stones nearby a bridge beats an adjacent move. Cut through opponent bridges when you can and do not allow cuts in yours — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Solid connections cost many moves better spent elsewhere — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- **Counting.** Grade each link as 0-move (strong), 1-move, 2-move, 3+. Usually one side's strong connection faces the other's 2-move connection in the same area. The estimate is approximate in complex positions — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- Overlapping templates are weak (two templates sharing a cell cannot both be defended) — [Seymour contents, sections 2.11 and 3.2](http://www.mseymour.ca/hex_book/hexstrat.html)
- When ahead, do not overextend: fill in with solid moves instead of rushing to connect — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Typical game length (about a third of the board filled), moves per side: 10x10 16, 11x11 20, 14x14 33, 17x17 48, 19x19 60 — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))

### Inferences
- A practical "who is ahead" count: for each side, find the best crossing path, sum Seymour's move grades along it, and compare, adjusting for whose turn it is. The side with the lower total after accounting for the move is ahead.
- Efficiency advice flips when winning: loose links while racing, solid links once the win is in hand.

### Gaps
- No source was fetched for "two-distance" or shortest-path evaluation (the measure used by older programs such as Six/Hexy); I could not confirm definitions this session.
- No sourced figure for the minimum number of stones to cross a board by bridges.

---

## 5. Thinking process and mindset

### Takeaway
Early on, strong players choose by pattern and efficiency rather than deep reading; later they read forcing sequences exactly. Every move is checked against the weakest link, ladder escapes on all edges, and the opponent's best reply.

### Cited Findings
- Do not calculate deeply early; pattern intuition is usually enough. Plan 1 to 5 moves ahead, looking for moves that enable your future efficient moves, deny the opponent's, or leave them only costly ones — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Efficiency has two scales: globally, away from your own edge; locally, good shape with nearby stones — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Check ladder escapes on every edge before each move — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- Each move should improve your position and degrade the opponent's; strategy rests on tactical knowledge of what is and is not connected — [Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)
- Reading whether the opponent is already connected is essential: blocking a connected opponent, or intruding when a real block existed, are both costly — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion)
- Be aggressive in punishing mistakes, but never play moves that make the opponent's existing stones better placed — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Small local choices swing results: in cited 19x19 games c9 scored 97% against 30% for the neighbouring c8, and j10 91% against about 50% for j9 — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Flexibility: consider the "wrong" direction; the opponent's key point is yours; when in doubt, play elsewhere — [HexWiki Proverbs](https://www.hexwiki.net/index.php/Proverbs)
- Mutually forcing endgame sequences must be followed exactly: whoever deviates loses at once — [HexWiki Initiative](https://www.hexwiki.net/index.php/Initiative)

### Inferences
- **Move-selection checklist assembled from the sources (my synthesis, not a published checklist):**
  1. Is anything forced? Did the last move threaten a link I cannot afford to lose?
  2. Where is my weakest link, and where is theirs?
  3. Which ladders exist or are coming, and who owns the escapes on each edge?
  4. Candidates: the opponent's key point; a distant block on their hardest crossing; a bridge extension; a double-purpose move.
  5. Does the candidate keep the initiative? If it is an intrusion, what does the stone gain?
  6. Assume the best reply (especially a minimaxing reply) and re-count links.
  7. If nothing is urgent, take a big point away from my own edge.
- Not falling in love with one chain follows from "don't defend the indefensible" and tenuki: stones are assets to trade.

### Gaps
- **Clock management for 1 to 3 minute games on small boards: no source found.** Nothing fetched discusses blitz time use.
- No strong-player interviews, annotated games or forum commentary were reached, so psychological advice is inference from proverbs rather than testimony.

---

## 6. Advice by level, training, common mistakes

### Takeaway
Sourced material supports a clear error list (adjacent blocking, hugging your own edge, needless intrusions, over-minimaxing, blocking the already-connected) but not a published training curriculum; the plan below is inference.

### Cited Findings
- Beginner error: repeatedly blocking adjacent to the head of the opponent's chain — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- Common human errors per KataHex: playing near one's own edge early; minimaxing too often; bridge peeps without support; answering a question too early; overextending when ahead — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Costly reading errors: blocking a connected opponent; intruding where a block was available — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion)
- Many players do not know edge template V2a though it occurs fairly often; a3-type ladders are worth learning because the a3 opening is common — [HexWiki Advanced guide](https://www.hexwiki.net/index.php/Advanced_(strategy_guide))
- Learn the common captured-cell shapes; the bridge cut is among the most important; template IV3a is useful — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)
- Board size: 11x11 is the better standard than 10x10; larger boards are more strategic; 11x11 is tactical and can end quickly. The classic block loses value below 11x11 — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)
- Study resources: Seymour's free book has chapters on blocking, ladders, templates, strategy, 13x13 openings and commented games; hexanna1's explorers expose KataHex evaluations — [Seymour contents](http://www.mseymour.ca/hex_book/hexstrat.html); [Hex Opening Explorer](https://hexanna1.github.io/hex-study/openings.html)

### Inferences
- **Beginner:** bridges, the ziggurat, ladders and escapes, block at a distance, the basic swap rule. Fix: stop adjacent blocking.
- **Intermediate:** edge templates on rows 3 to 5, weakest-link counting, intrusion discipline, corner openings, initiative. Fix: stop reflex intrusions and own-edge moves.
- **Advanced:** joseki by board size, minimax vs efficiency judgement, tenuki timing, engine review of own games.
- **Small boards (5x5 to 9x9):** tactics and exact reading dominate; openings can be memorised from solved maps; distant blocks have less room. **Large boards:** corners, efficiency and tenuki dominate.
- Training loop: template and puzzle drills, play, then review losses against an engine looking for the first big win-rate drop.

### Gaps
- No sourced training plan, puzzle collection reference, or guidance on practising against KataHex/MoHex was retrieved.
- David Boll's pages, Reddit, YouTube and the LittleGolem/HexWorld forums were not reached.

---

## 7. What neural-network engines changed

### Takeaway
KataHex is now the reference for swap maps (14x14, 15x15, 19x19, and the 10x10 guess) and for corner joseki; its main corrections to human habits are "stay off your own edge", "bridges over solid shape", "don't peep", and "minimax less".

### Cited Findings
- Swap maps for 14x14, 15x15 and 19x19 and the 10x10 outcome guesses are derived from KataHex; 13x13 has a leela_bot map alongside Seymour's human one — [HexWiki Swap rule](https://www.hexwiki.net/index.php/Swap_rule); [HexWiki Small boards](https://www.hexwiki.net/index.php/Small_boards)
- HexWiki's 19x19 opening page is "heavily influenced by" KataHex and identifies e3 and n3 as fairest — [HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Engine-derived corrections: 5-4 over 4-3 in acute corners; 4-4 high intrusion against 5-4; a named "common human mistake" in a 5-5 joseki with a set punishment; ignore switchbacks on 15x15 and up — [Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex); [Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)
- Humans had already moved from the central second move to 5th-row replies on 13x13 at Little Golem — [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- Neurobenzene rates b4 among the fairest 11x11 openings, contrary to its look — [Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)
- Research: Alberta work showed deep convolutional networks give reliable Hex move evaluation without search; a NeurIPS 2022 study found AlphaZero-style Hex networks encode human-recognisable concepts at different depths, and search can discover concepts before the network encodes them — [Alberta move-prediction paper](https://webdocs.cs.ualberta.ca/~hayward/papers/movepredhex.pdf); [arXiv 2211.14673](https://arxiv.org/pdf/2211.14673.pdf)

### Inferences
- The engine shift mirrors Go after AlphaGo: corner patterns re-evaluated, edge-hugging "safe" moves downgraded, win-rate numbers replacing verbal fairness judgements.
- Engine percentages are self-play estimates, not proofs; the wiki itself warns a 94.4% cell is not a certainty.

### Gaps
- Nothing retrieved on HexHex or MoHex-3HNN specifically, on engine strength versus top humans, or on dated milestones. A search for community discussion of KataHex's impact returned no direct source.
- KataHex project documentation was not read; version details beyond "20240812 and later" are unknown.
