# Matiks' hex game(s) and the wider family of hex-board games

Research date: 17 December 2026. Tool budget was about 25 search/fetch calls. Facts about Matiks are separated from inference throughout. Anything in "Inferences" or "Gaps" marked "(background knowledge, unsourced)" was NOT verified in this session and must be treated as such.

## What hex game(s) does Matiks have? Exact rules, board size(s), who moves first, swap rule, time limits, vs-human or vs-bot, how rating works?

### Takeaway
NOT CONFIRMED. No public source found (official site, App Store listing and version history, Google Play search snippets, the main fan guide site, general web search) names a Hex or hex-grid game in Matiks. The only lead is that a third-party fan guide says Matiks duels are organised in four groups, one of which is "Strategy", without naming the games inside it; a Hex game, if it exists, most plausibly sits there and must be verified inside the app itself.

### Cited Findings
- "Matiks" is the correct spelling; the official site titles itself "Matiks - Mental Math Duels & Puzzle Battles" and describes fast-paced math duels and puzzle battles with global rankings/leaderboards. It names no individual games and does not mention Hex. — [matiks.com](https://matiks.com/)
- App Store listing: app name "Matiks: Brain Games & Puzzles" (also seen as "Matiks: Math and Brain Games"), developer MATIKS MENTAL ARITHMETIC PVT LTD. Description names live 1v1 mental math duels, Cross Math & number puzzles, timed "Cool Math Challenges", daily brain workouts, memory games, logic puzzles, "Matiks Arena", and Pro features (Game Insights, Post Duel Reviews, streak shields). No mention of Hex, hexagon, connection game or board game; the only strategy reference is a generic "your favorite strategy game and a learning app rolled into one". — [App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)
- App Store version history (v1.25.0 in July through v1.61.0, listed as released "22h ago" on 17 Dec 2026; v1.60.0 three days earlier; v1.59.0 on Dec 5) contains only generic notes ("Less lag, more brag!", "Making every puzzle moment count!", "League screens and matchmaking" in v1.33.0). No release note names any new game, so a Hex addition cannot be dated or confirmed from changelogs. — [App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)
- App Store user reviews mention "Mind snap" duels, "Flash anzan" and a "Matiks World Cup" event; one reviewer says ratings are clustered by game type and that skills do not always transfer between games of the same type (i.e. rating appears to be per game-group, not per individual game). — [App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)
- Duels are described as against "friends or random players worldwide"; bots are not mentioned in the listing. The description says the app "adapts to your skill level as you play". No time limits are specified beyond "timed" and "fast". — [App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)
- Google Play listing (package com.matiks.app), per search snippet, was updated 15 Dec 2026 and describes "Fun Math, Memory and Puzzle Duels" and live maths duels / multiplayer brain games, with no mention of Hex. The page body itself could not be fetched (content truncated), so this is from the search snippet only. — [Google Play](https://play.google.com/store/apps/details?id=com.matiks.app&hl=en)
- An independent fan site (not official) lists the Matiks daily puzzles as Math Maze, Mini Sudoku (6x6 and 9x9), KenKen (5x5 and 6x6), Cross Math, and a daily Memory challenge "Pin Ball Recall"; it states duels fall into four groups: Puzzle, Math, Memory and Strategy; and mentions Maths division challenges (Div3, Open; Div1 and Div2 locked by rating). It names no Hex/hexagon game and does not list which games are in the Strategy group. It also says all duels are free and Matiks Pro is an optional paid plan. — [matiksguide.in](https://matiksguide.in/)
- A site-restricted search of matiks.com for "hex" returned only the home page and a school.matiks.com login page; nothing about Hex. — [matiks.com](https://matiks.com/), [school.matiks.com](https://school.matiks.com/login)
- An aggregator reports a $10 million pre-Series A led by General Catalyst; single-source, unconfirmed. — [launchbase.in](https://launchbase.in/products/matiks)

### Inferences
- The existence of a "Strategy" duel group (fan-site claim) is the only evidence consistent with a two-player board game such as Hex being in Matiks. Classic connection Hex is the most likely candidate if the user sees a game literally called "Hex" there: it is a two-player, no-draw, quick-to-teach abstract that fits a live 1v1 duel format, and small boards (e.g. 5x5 to 11x11) fit a phone screen and short time controls. This is inference, not confirmation.
- Other candidates if the in-app game is not connection Hex: (a) an Ataxx/Hexxagon-style capture game on a hex grid, (b) a hexagonal number/logic puzzle (hex Sudoku, hex Minesweeper-style or sum puzzle) in the Puzzle group. No evidence was found for either.
- Because reviewers report ratings clustered by game type, a Matiks Hex game would probably share a "Strategy" rating with other strategy duels rather than have its own Elo. Unverified.
- Matiks ships roughly weekly (v1.59 Dec 5, v1.60 about Dec 14, v1.61 Dec 16), with non-descriptive release notes, so a recently added game could easily be absent from every public source.

### Gaps
- Whether Matiks has a Hex game at all: unconfirmed. Not found on the official site, App Store, Play Store snippets, the fan guide, or general search.
- Board size, who moves first, whether a swap/pie rule exists, time control, bot vs human, and the rating formula: no source. These can only be read off the in-app rules screen. The fastest check is for the user to open the Strategy duel group and report the game's name, board size (count cells along one edge), whether the second player is offered "swap" after move 1, and the clock.
- Practical consequence for a learner: if Matiks' Hex has NO swap rule, the first player should simply open in the centre (strongest move); if it HAS a swap rule, the first player should open with a deliberately balanced move near the edge (see the swap section below). This is the single most important rule detail to verify.
- Not checked: Matiks' Instagram/YouTube/LinkedIn/Discord/Reddit posts (not reachable through the search results obtained), and the Google Play full description (fetch failed twice).

## If it is the classic connection game Hex: precise rules, history, why draws are impossible, why the first player wins in theory, which board sizes are solved, the swap (pie) rule and what it means for choosing an opening move

### Takeaway
Hex is a two-player placement game on a rhombus of hexagons (standard 11x11) where each player connects their own pair of opposite edges; it cannot end in a draw, the first player provably wins without the swap rule (non-constructive strategy-stealing proof), and all openings are solved by computer up to 9x9. With the swap rule the opening move must be chosen to be neither too strong (centre) nor too weak (a1/b1), typically a cell on or near the edge.

### Cited Findings
Rules
- Two players each own a pair of opposite edges of a rhombus of hexagonal cells and alternate placing one stone on any empty cell; stones are never moved or removed; the winner is the first to link their two edges with a connected chain. Standard size is 11x11; 13x13 and 19x19 are also popular. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Swap (pie) rule: after the first move the second player may switch sides, to offset the first-player advantage. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))

History
- Piet Hein invented it and first published it as "Polygon" in the Danish newspaper Politiken on 26 December 1942. John Nash rediscovered it at Princeton around 1948-49; Nash claimed independence, Martin Gardner could not verify this and Hein doubted it. Parker Brothers marketed it as "Hex" in 1952 (and a "Con-tac-tix" version in 1968). — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Around 1950 Shannon and Moore built an analog Hex-playing machine using a resistor network. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))

No draws / first-player win
- Draws are impossible ("hex theorem"): the board can only be completely filled when one player has a winning connection. Nash wrote up the no-draw property about 1949 (1952 technical report); Pierce gave a more rigorous proof in 1961; David Gale (1979) showed Hex determinacy is equivalent to the two-dimensional Brouwer fixed-point theorem. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Strategy-stealing argument (attributed to Nash, c. 1949): on any n x n board without swap, the first player has a winning strategy. The proof is non-constructive and gives no actual strategy. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Complexity: generalized Hex on graphs is PSPACE-complete (Even and Tarjan 1976); Hex itself PSPACE-complete (Reisch 1981). 11x11 state space about 2.4 x 10^56, game-tree complexity about 10^98. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))

Solved boards
- 2002: Yang, Liao and Pawlak found an explicit first-player winning strategy for 7x7 (decomposition method) and weakly solved centre openings on 8x8; 2003: centre opening on 9x9. 2009: Henderson, Arneson and Hayward solved all 8x8 openings by computer. 2013: Pawlewicz and Hayward solved all 9x9 openings and the most central opening on 10x10. As of 2016, boards up to 9x9 were completely solved. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- For every solved size up to 9, Gardner's claim that a first move on the short diagonal wins has held. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- HexWiki: sizes 2x2 to 5x5 "can be solved by hand"; 6x6 solved by Queenbee; 7x7 by Hayward using domination; 8x8 by Javerberg and independently Hayward et al. (IJCAI 2009); 9x9 by Pawlewicz and Hayward; 10x10 is NOT fully solved (KataHex estimates only). — [HexWiki: Small boards](https://www.hexwiki.net/index.php/Small_boards); [Solving 8x8 Hex, IJCAI 2009](https://ijcai.org/proceedings/2009/91)

Swap rule and opening choice
- Definition: "after Red plays the first move, Blue decides whether to swap colours or not". Two implementations: "swap sides" (players exchange colours) and "swap pieces" (the first stone is replaced by an opponent-coloured stone mirrored across the long diagonal, e.g. a3 becomes c1). — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- General guidance for any size: moves near the centre are too strong and should be swapped; moves on the first player's own edge (except the obtuse corner) are too weak and should not be swapped; "a1 and b1 are provably losing and should never be swapped." — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- 11x11: relatively balanced openings include a3-a8, a10, a11, c2 and c10; a9 is fairly weak; the 11x11 opening is unsolved. — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Up to 9x9 the swap decision is exact, since winning openings are known. Swap maps for 13x13 (Seymour's guide and leela_bot), 14x14, 15x15 and 19x19 (KataHex) are estimates; on 15x15 KataHex rates the strongest no-swap opening at 99.4% and on 19x19 at 95.7%. — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)
- Practical advice: be consistent with swap decisions; when in doubt, consider swapping (some strong players think the extra stone makes the game easier); beware openings that are theoretically losing but tempt a swap; vary your openings. — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

### Inferences
- Under a swap rule, the "first player wins" theorem flips: the second player has the theoretical win (they pick whichever side is winning after move 1). In practice the opening player aims for a roughly 50/50 move.
- If Matiks implements Hex without swap on a small board, the first mover has a large practical edge and centre/short-diagonal openings are correct; ratings would then depend on alternating colours.

### Gaps
- The cell-by-cell swap maps on HexWiki are colour-coded and did not survive text extraction; the report writer should view [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule) for exact diagrams.
- A formal statement of the no-draw proof (the standard "walk along the boundary between colours" argument) was not fetched; only the attribution and the Brouwer equivalence were confirmed.

## What related hex/connection games exist and how do their rules and strategic character differ from Hex?

### Takeaway
Hex sits in a family of connection games: Y (connect three sides, no draws), Havannah (three different winning shapes, draws nearly impossible), TwixT (knight-move links on a square peg board, draws possible, more tactical), Bridg-It/Gale (edge-colouring game, fully solved with an explicit strategy), plus Hex variants Rex (misere) and Dark Hex (hidden information). Hexxagon is a different genre: an Ataxx-style capture game on a hex board.

### Cited Findings
- Y: described by John Milnor in the early 1950s and independently invented by Craige Schensted and Charles Titus in 1953; played on a triangular board of hexagons (the "official" commercial board has three pentagonal points); win by connecting all three sides with one group, corners count for both adjacent sides; cannot end in a draw; strong first-player advantage, pie rule used. Schensted and Titus argued Hex is a special case of Y (a Y board partly filled with stones behaves as a Hex board). — [Wikipedia: Y](https://en.wikipedia.org/wiki/Y_(game))
- Havannah: invented by Christian Freeling (introduced 1981); hexagon-shaped board of hex cells, base-10 recommended, base-8 for beginners; win by a ring (loop around at least one cell), a bridge (connect any two of the six corners) or a fork (connect any three edges, corners not counting as edges); draws technically possible but extremely rare (one known human draw); pie rule generally used. Unlike Hex, a filled board usually contains more than one winning structure. — [Wikipedia: Havannah](https://en.wikipedia.org/wiki/Havannah_(board_game))
- Havannah computer milestones: Freeling's 2002 wager of 1,000 euros (a program winning one game of ten against him) was lost in the "Havannah Challenge 2012" to the program Lajkonik; later the Polygames-based MetaTotoro beat the top-ranked LittleGolem human four games in a row on size 8. — [Wikipedia: Havannah](https://en.wikipedia.org/wiki/Havannah_(board_game))
- TwixT: created by Alex Randolph in 1957 as pencil-and-paper, published by 3M in 1962; 24x24 grid of holes minus the four corners; players place one peg per turn and may link their own pegs a knight's move apart, links cannot cross; goal is a chain joining one's two border rows; pie rule used; draws ARE possible. On the standard board "tactics dominate", whereas Hex is more strategic and Go-like. — [Wikipedia: TwixT](https://en.wikipedia.org/wiki/TwixT)
- Bridg-It / Gale: Gale was invented by David Gale in the late 1950s as a rectangular-grid case of the Shannon switching game (devised by Claude Shannon before 1951); two interleaved grids of dots (commercial Bridg-It: two 5x6 grids of pedestals), each player bridges adjacent dots of their own colour to join their two sides; no draw possible and the first player can always win with correct play; Lehman gave an explicit solution to the Shannon switching game in 1964 via matroid theory. Wikipedia calls the relation to Hex only "weak" because Hex colours vertices, not edges. — [Wikipedia: Shannon switching game](https://en.wikipedia.org/wiki/Bridg-It)
- Lehman (1964) showed Hex is not a binary matroid, so the Shannon-switching solution method does not transfer to Hex; this is why Bridg-It is trivially solved and Hex is not. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Rex (misere Hex): each player tries to force the opponent to complete a chain; on n x n boards the first player wins when n is even and the second player wins when n is odd. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Dark Hex (Phantom Hex): imperfect-information Hex in which players do not see the opponent's stones. Projex: Hex on a projective plane. Blockbusters: TV quiz show using a Hex-style board. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Hexxagon: 1993 PC game by Argo Games (published by Software Creations), an Ataxx concept on a hexagonal board. In Ataxx a piece moves one or two spaces, all enemy pieces adjacent to the destination are converted, and the player with the most pieces wins. It is a capture/territory game, not a connection game. — [Wikipedia: Ataxx (Hexxagon redirect)](https://en.wikipedia.org/wiki/Hexxagon)
- Other connection games listed by Wikipedia: Star and *Star (Craige Schensted), Unlur (Jorge Gomez Arrausi), Gonnect, PUNCT, Trax (1981, tile-laying), Tak (James Ernest and Patrick Rothfuss, 2016; first to build a road joining opposite edges), Onyx (Larry Back, from 1984, includes capture), Crosstrack, Dots. — [Wikipedia: Connection game](https://en.wikipedia.org/wiki/Connection_game)
- Hex Takeover (Voodoo) is a mobile turn-based game on hex boards with a different objective from classic Hex (Ataxx-like). — [App Store: Hex Takeover](https://apps.apple.com/pt/app/hex-takeover/id1570925517?l=en-GB)

### Inferences
- Strategic spectrum: Bridg-It (solved, memorisable pairing) < small-board Hex (solved by computer, partly memorisable) < Hex 11x11+ and Y (pure connection, no draws, deep strategy) < Havannah (multiple threats, ring tactics, harder to evaluate) and TwixT (long-range knight links, sharper tactics, draws exist).
- Skills transfer best between Hex and Y (same adjacency, same bridge/ladder/edge-template ideas); least to Hexxagon-type games, which are about material and tempo rather than connection.
- If the Matiks game shows pieces being converted or jumping, it is Hexxagon/Ataxx-style, not Hex; if stones stay put and you join two opposite sides, it is Hex.

### Gaps
- Hexxagon's own detailed rules (clone to adjacent cell vs jump two cells) were not on the fetched page; the commonly stated rule set (clone at distance 1, jump at distance 2, convert neighbours) is background knowledge, unsourced here.
- The explicit Bridg-It pairing strategy usually credited to Oliver Gross was not confirmed in the fetched article (background knowledge, unsourced).
- Dark Hex rule details (what happens on a collision with a hidden stone, referee conventions) were not sourced.
- Gonnect, Star, *Star, Unlur, PUNCT: only names/inventors confirmed, no rules.

## Where can people play and train, and what are the strongest bots?

### Takeaway
Board Game Arena is the busiest real-time Hex site, LittleGolem the main turn-based (correspondence) site, and PlayHex an open-source site with both modes plus an Android app; HexWorld is an analysis/board editor rather than a playing server. KataHex (a KataGo adaptation) is the strongest available engine as of 2024-2026 and beats top humans; MoHex (University of Alberta) was the strongest around 2010 and also contains the solver used for 8x8 and 9x9.

### Cited Findings
Playing sites (HexWiki lists real-time sites roughly in order of daily Hex games, most active first)
- Real-time: Board Game Arena (also turn-based), PlayOK/Kurnik (rankings, game records, tournaments), PlayHex (playhex.org, by Alcalyn; also turn-based), igGameCenter (rankings, time settings, many connection games), Boardspace, Ludoteka, Hex+ (hex.plus, for high-speed play). — [HexWiki: Online playing](https://www.hexwiki.net/index.php/Online_playing)
- Turn-based: Little Golem (links to AHex for analysis), Richard's PBeM server (gamerz.net, any board size), Abstract Play, PlayHex, Board Game Arena. — [HexWiki: Online playing](https://www.hexwiki.net/index.php/Online_playing)
- Analysis tools: HexWorld (board sizes up to 53; imports games from PlayHex, Little Golem, BGA and PlayOK), TRMPH (sizes 11, 13, 19; imports Little Golem games), AHex. — [HexWiki: Online playing](https://www.hexwiki.net/index.php/Online_playing)
- Board Game Arena has a Hex game page; a 6x6 board is offered for beginners and 11x11 as the classic size. — [Board Game Arena: Hex](https://boardgamearena.com/gamepanel?game=hex)
- PlayHex is free and open source and has an Android app ("PlayHex: Hex Board Game Online", package org.playhex.twa). — [Google Play: PlayHex](https://play.google.com/store/apps/details?id=org.playhex.twa&hl=en_US)
- Mobile apps: "Hex" for Android by Sam Laane (pass-and-play, board sizes 4x4 to 30x30); "Hex for iPad" (Luigi Fonti); "Hex - AI Board Game" (Grzegorz Surma, 6x6 with AI); "Hex Mind" (Lun Jin, reinforcement-learning AI); Five Factorial's Android "Hex" (uses the MoHex engine, expert level, released January 2017). — [Google Play: Hex](https://play.google.com/store/apps/details?id=com.sam.hex); [App Store: Hex AI Board Game](https://apps.apple.com/us/app/id1326484730); [App Store: Hex Mind](https://apps.apple.com/sn/app/hex-mind/id6742086473); [HexWiki: Computer Hex](https://www.hexwiki.net/index.php/Computer_Hex)

Bots
- KataHex: Hex adaptation of David Wu's KataGo (MCTS plus convolutional neural net) by "HZY", developed February 2020 to May 2022; HexWiki calls it "as of 2024, the strongest available Hex program", open source, "capable of defeating top-level human players". Nets: 20220618 (13x13, up-trained on 19x19 and 27x27), 20240812 (15x15, 19x19, 27x27), 20250131 (about 100-200 Elo stronger than 20240812 at equal node count but about 2.8x slower per evaluation). Runs with a modified LizzieYzy GUI, or with HexGUI via Peter Selinger's modified branch. Trained only by self-play, so it can misjudge unnatural positions. Wiki page last modified 18 April 2026. — [HexWiki: KataHex](https://www.hexwiki.net/index.php/KataHex); [HexWiki: Computer Hex](https://www.hexwiki.net/index.php/Computer_Hex)
- MoHex: by Philip Henderson, Broderick Arneson and Ryan Hayward (University of Alberta); UCT Monte Carlo tree search with an efficient solver; strongest available program in 2010; Linux. — [HexWiki: Computer Hex](https://www.hexwiki.net/index.php/Computer_Hex)
- Older programs: Hexy (first to use virtual connections; champion of the 5th Computer Olympiad, 2000; Windows), Wolve (gold, 2008 Computer Olympiad), Six (Gabor Melis), Queenbee (Jack van Rijswijck, alpha-beta; silver, London 2000), Mongoose, Hexilla (2009, Java). — [HexWiki: Computer Hex](https://www.hexwiki.net/index.php/Computer_Hex)
- Mootwo: Polygames-based (AlphaZero-style) bot that beat the top-rated human on LittleGolem on 30 October 2019; before that humans were still better on big boards. From about 2006 MCTS dominated computer Hex; earlier programs used Shannon's resistor-network evaluation with alpha-beta. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- HexHex: open-source reinforcement-learning agent "only trained by self-play" by harbecke, playable in the browser at cleeff.github.io/hex. — [GitHub: harbecke/HexHex](https://github.com/harbecke/HexHex)
- leela_bot is cited by HexWiki as a source for the 13x13 swap map. — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

### Inferences
- For a learner: play live on BGA or PlayHex, play slow games on LittleGolem, review in HexWorld, and use KataHex (or the lighter browser HexHex) to check moves. MoHex remains relevant mainly for exact solving on small boards.
- HexWiki's Computer Hex page does not list HexHex, Mootwo, gzero or leela_bot, so it lags the neural-net era; treat its "second strongest" label for Hexy as outdated.

### Gaps
- Lutanho (the old JavaScript Hex applet site) was not checked this session; whether it is still online in December 2026 is unknown.
- Which bots are available to play on PlayHex, BGA or LittleGolem, and each site's rating system (BGA Elo, LittleGolem ratings) and default board sizes, were not stated in the fetched pages.
- "gzero" and other AlphaZero-style LittleGolem bots: not found in fetched sources.
- hexworld.org was not fetched directly; its description here comes from HexWiki.

## How do board sizes change the character of the game? Which small boards have known winning openings a player can memorise?

### Takeaway
Boards up to 9x9 are fully solved by computer (every opening's winner is known), 10x10 only partly, and 11x11 and above are unsolved, so small boards are tactical and opening-determined while 11x11, 13x13 and 19x19 are strategic. The count of winning first moves is tiny on small boards (e.g. 4 of 16 on 4x4), and the short diagonal/centre always wins without swap on every solved size.

### Cited Findings
- OEIS A212188, "Number of possible winning opening moves in n X n Hex": 1, 2, 5, 4, 13, 24, 27, 32 (reading from n=1: 1x1=1, 2x2=2, 3x3=5, 4x4=4, 5x5=13, 6x6=24, 7x7=27, 8x8=32; the n=1 offset is inferred from the search snippet). — [OEIS A212188](https://oeis.org/A212188/internal)
- 4x4: all but four opening moves lose for the first player. — [Integers journal paper on Hex(4)](https://emis.univie.ac.at/journals/INTEGERS/papers/eg2/eg2.pdf)
- 3x3: the CMU Hex FAQ diagram marks five winning first moves; the FAQ has diagrams of winning first moves on small boards. — [Hex FAQ (CMU)](https://www.cs.cmu.edu/~hde/hex/hexfaq)
- 2x2 to 5x5 can be solved by hand; 6x6 by Queenbee; 7x7 by Hayward (proof trees published); 8x8 and 9x9 by computer search; 10x10 unsolved, with KataHex giving at least 94.4% win rate to cells it believes winning and at most 2.6% to cells it believes losing (bot estimates, not proofs). The diagrams "may give ideas of patterns for bigger boards". — [HexWiki: Small boards](https://www.hexwiki.net/index.php/Small_boards); [Hayward 7x7 proof trees](https://webdocs.cs.ualberta.ca/~hayward/hex7trees)
- A first move on the short diagonal wins on all solved sizes up to 9. — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- Yang, Liao and Pawlak produced an explicit, human-readable 7x7 winning strategy by decomposition (2002). — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))
- 11x11 is the traditional size, with 13x13 and 19x19 also popular; BGA offers 6x6 for beginners "to understand the basic rules and discover simple game patterns". — [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game)); [Board Game Arena: Hex](https://boardgamearena.com/gamepanel?game=hex)
- First-move advantage without swap stays overwhelming on large boards: KataHex estimates 99.4% for the best 15x15 opening and 95.7% for the best 19x19 opening. — [HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)

### Inferences
- From the OEIS counts, the share of winning openings is 5/9 on 3x3, 4/16 on 4x4, 13/25 on 5x5, 24/36 on 6x6, 27/49 on 7x7 and 32/64 on 8x8. So on a no-swap small board the opener only needs to remember "centre or short diagonal"; with swap, the second player needs to remember the map of winning cells to swap correctly.
- Small boards (up to about 7x7): whole game is edge templates, bridges and ladders within reach of the edge from move 1; memorisation and exact reading dominate; games last a few moves, suiting blitz duels such as a Matiks-style format. 11x11: mix of opening theory, joseki-like corner play and tactics. 13x13 to 19x19: long-range strategy, influence and ladder escapes dominate, and bots outclass humans most clearly. (Character descriptions are general inference, not sourced statements.)
- Memorisable in practice: 3x3 and 4x4 fully; 5x5 centre opening with its main replies; 7x7 has a published explicit strategy but it is large. Beyond that, memorise templates, not move trees.

### Gaps
- Exact winning cells per board (which 4 on 4x4, which 13 on 5x5, etc.) were not extracted because the source diagrams are images/colour-coded; see [HexWiki: Small boards](https://www.hexwiki.net/index.php/Small_boards) and the [Hex FAQ](https://www.cs.cmu.edu/~hde/hex/hexfaq). Background knowledge (unsourced): on 4x4 the four winning cells are those of the short diagonal.
- Counts for 9x9 and 10x10 winning openings are not in the OEIS data retrieved.
- No source was found describing how play style differs by size in measurable terms (average game length, human vs bot gap per size).
- Which board size Matiks uses (if it has Hex at all) is unknown, so which of these memorisation targets matters for the user cannot be determined yet.
