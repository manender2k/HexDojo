# Win Hex by Thinking in Links

The fastest route to strong Hex is to stop counting stones and start grading links: your position is exactly as good as its weakest link, and the best move is almost always the one that repairs your weakest link while sitting on the opponent's. **The research could not confirm which hex game Matiks offers, or its board size, swap rule or clock**, so this report teaches classic connection Hex (join your two opposite edges; no draws possible) and flags every place where the advice changes with those settings. The single most important setting is the swap rule: without it, open in the centre, because the first player wins in theory and by a wide margin in practice; with it, open with a deliberately modest move near the edge, because anything central is taken from you. On small boards (up to 9x9) every opening is solved by computer and games are decided by a handful of memorisable edge patterns; on 11x11 and larger, corners, efficiency and initiative decide. The technical toolkit is short: the bridge, the edge templates on rows 2 to 4, ladders and their escapes, and blocking from a distance instead of adjacent. The mindset is equally short: attack and defence are the same move, keep the initiative, leave questions open, and never defend what cannot be defended. All board diagrams below are redrawn by hand from coordinates given in the cited sources; they were checked for adjacency but not run through an engine.

## Matiks' hex game is unconfirmed, so check four settings first

No public source names a Hex or hex-grid game inside Matiks. The official site describes mental math duels and puzzle battles with global rankings and names no individual games ([matiks.com](https://matiks.com/)). The App Store listing ("Matiks: Brain Games & Puzzles") lists live 1v1 math duels, Cross Math, memory games and logic puzzles, and its version history contains only generic release notes, so a Hex game can be neither confirmed nor dated from it ([App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)). The one lead is an unofficial fan guide stating that duels fall into **four groups: Puzzle, Math, Memory and Strategy**, without listing the games inside the Strategy group ([matiksguide.in](https://matiksguide.in/)). A two-player Hex duel most plausibly lives there, but that is inference. One App Store reviewer reports that ratings are clustered by game type, which suggests a Matiks Hex rating would be shared with other strategy duels; that too is unverified ([App Store](https://apps.apple.com/us/app/matiks-math-and-brain-games/id6738620563)).

Open the game's rules screen and settle four things, because they change the advice in this report. First, which game it is: if stones stay where they are placed and you join two opposite sides, it is Hex; if you must join three sides of a triangle, it is Y ([Wikipedia: Y](https://en.wikipedia.org/wiki/Y_(game))); if pieces jump and convert neighbours and the bigger army wins, it is an Ataxx-style game such as Hexxagon, which is about material rather than connection and to which nothing below applies ([Wikipedia: Ataxx](https://en.wikipedia.org/wiki/Hexxagon)). Second, the board size: count the cells along one edge. Third, whether the second player is offered a swap after the first move. Fourth, the clock.

| Setting you find | What changes |
|---|---|
| No swap rule | Open in the centre or on the short diagonal; the first player has a huge edge, so results depend heavily on who moves first |
| Swap rule | Open with a "fair" move near the edge; as second player, swap anything central |
| Board up to about 7x7 | Game is nearly all edge templates, bridges and ladders from move 1; exact reading beats general strategy; distant blocks have little room |
| Board 11x11 or larger | Corners, efficiency, initiative and ladder escapes across the whole board dominate |
| Short clock | No source covers blitz Hex; the advice in the mindset section on this point is my inference |

### The rules and three facts that shape all strategy

Two players each own a pair of opposite edges of a rhombus of hexagons and alternate placing one stone on any empty cell; stones never move and are never captured; the first to link their two edges with a connected chain wins. The standard size is 11x11, with 13x13 and 19x19 also popular ([Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))). This report uses the HexWiki convention: **Red connects top to bottom, Blue connects left to right**, and cells are named by column letter then row number ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))). In the diagrams each row is shifted half a cell to the right of the row above, so every cell touches six others: left, right, the two above (straight up and up-right) and the two below (straight down and down-left).

```
        RED edge (top)
      a b c d e f g h i j k
 1    . . . . . . . . . . .         a1 and k11 = acute corners
 2     . . . . . . . . . . .        k1 and a11 = obtuse corners
 3      . . . . . . . . . . .       short diagonal runs a11 ... f6 ... k1
 4       . . . . . . . . . . .
 5        . . . . . . . . . . .
 6  BLUE   . . . . . + . . . . .   BLUE      + = centre (f6)
 7  edge    . . . . . . . . . . .  edge
 8           . . . . . . . . . . .
 9            . . . . . . . . . . .
10             . . . . . . . . . . .
11              . . . . . . . . . . .
              RED edge (bottom)
```

Three facts follow from the rules. **Draws are impossible**: a completely filled board always contains exactly one winning chain, a result tied by David Gale to the Brouwer fixed-point theorem ([Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))). This is why offence and defence are the same thing: every cell that completes your connection also cuts theirs. **The first player wins without swap** on any size by Nash's strategy-stealing argument, although the proof gives no actual strategy ([Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))). And **every opening is solved up to 9x9**, with 10x10 only partly solved and 11x11 open ([HexWiki: Small boards](https://www.hexwiki.net/index.php/Small_boards)).

The wider family differs mainly in how many goals you juggle. Y is the closest relative, with the same adjacency and no draws, so bridge, ladder and template skills transfer directly ([Wikipedia: Y](https://en.wikipedia.org/wiki/Y_(game))). Havannah adds three different winning shapes (ring, bridge between corners, fork across three edges) ([Wikipedia: Havannah](https://en.wikipedia.org/wiki/Havannah_(board_game))). TwixT uses knight-move links on a square peg board, allows draws and is described as more tactical where Hex is more strategic and Go-like ([Wikipedia: TwixT](https://en.wikipedia.org/wiki/TwixT)). Bridg-It is fully solved with an explicit first-player strategy, and that solution method provably does not transfer to Hex ([Wikipedia: Shannon switching game](https://en.wikipedia.org/wiki/Bridg-It); [Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))).

## The swap rule decides your first move before you play it

### Without swap, take the centre and the short diagonal

Without a swap rule the centre is the strongest opening ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))), and on every solved size up to 9x9 a first move on the short diagonal wins ([Wikipedia: Hex](https://en.wikipedia.org/wiki/Hex_(board_game))). The advantage does not fade on big boards: KataHex estimates the best no-swap opening at **99.4% on 15x15 and 95.7% on 19x19** ([HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)). On small boards only some first moves win: the counts are **5 of 9 on 3x3, 4 of 16 on 4x4, 13 of 25 on 5x5, 24 of 36 on 6x6, 27 of 49 on 7x7 and 32 of 64 on 8x8** ([OEIS A212188](https://oeis.org/A212188/internal)), and on 4x4 all but four openings lose ([Integers paper on 4x4 Hex](https://emis.univie.ac.at/journals/INTEGERS/papers/eg2/eg2.pdf)). You do not need the full maps as the opener; "centre" is enough. On 11x11 without swap, the centre is a sound choice, and HexWiki notes that d5 both connects and attacks the opponent's edge whereas f6 connects but blocks little ([HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)).

The 5x5 centre opening shows why the centre wins and is worth memorising as a first proof. Red's c3 stone is connected to the top by one edge template (cells marked t) and to the bottom by another (cells marked b). The two regions share no cell, so Blue cannot break both ([HexWiki: Ziggurat](https://www.hexwiki.net/index.php/Ziggurat)).

```
     a b c d e
1    . t t t t
2     . t t t .
3      . t R b .        R = Red c3
4       . b b b .       t = top ziggurat, b = bottom ziggurat
5        b b b b .
```

### With swap, open modestly and swap anything central

Under the swap rule the second player may take over the first move, either by exchanging colours or, in some implementations, by replacing the stone with their own mirrored across the long diagonal ([HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)). The opener therefore aims for a move worth about 50%. The size-independent guidance is that **moves near the centre are too strong and should be swapped; moves on the opener's own first row, except in the obtuse corner, are too weak and should be declined; and a1 and b1 are provably losing and must never be swapped** ([HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule)). HexWiki's shortest rule of thumb is to swap every opening except one on the first row next to the opener's own edge and outside the obtuse corner ([HexWiki Openings](https://www.hexwiki.net/index.php/Openings)).

| Board | As opener (with swap) | As second player |
|---|---|---|
| Up to 9x9 | Pick a cell near the edge; exact answers exist | Swap decisions are exact because winning cells are known; study the solved maps ([HexWiki: Small boards](https://www.hexwiki.net/index.php/Small_boards)) |
| 10x10 | a2, b2, c2, a3 are "too close to call" | Decline own-border-row moves except the obtuse corner, decline a2/b2, swap the rest ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))) |
| 11x11 | c2 is the most popular; a3, i2 and a11 are also common on Little Golem | Never swap a1 or b1; a4, a5, a10 and anything central are widely judged too strong ([HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)) |
| 13x13 | a13 "very fair", c12 fair, c2 somewhat fair | Swap a4, a5, a6, a10; a2, b2, a3 are usually declined ([Seymour ch. 8](http://www.mseymour.ca/hex_book/hexstrat7.html)) |
| 19x19 | e3 (about 47% for Red if not swapped) and n3 are fairest | Swap a11, a12 and central moves ([HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)) |

Two caveats keep this honest. The 11x11 map is, in HexWiki's own words, somebody's subjective guess, and its pages disagree with each other about a4 and a5 (one lists them as balanced, the other says swap) ([HexWiki: Swap rule](https://www.hexwiki.net/index.php/Swap_rule); [Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)). And the exact winning cells for each small board live in colour-coded diagrams that did not survive text extraction; if Matiks uses a small board with swap, read the map for that size directly on the Small boards page. The reason fair openings are fair is instructive in itself: they are stones that mostly serve as ladder escapes and do little else, which previews how much ladders matter later.

### On bigger boards the opening is about corners

After the first move, modern engine-influenced play heads for the corners: **4-4 or 5-5 points in obtuse corners and the 5-4 point in acute corners**, with the 4-3 point almost always inferior to 5-4 ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)). Good lone stones with nothing nearby sit on the short diagonal or in the middle of the opponent's fourth to sixth rows, and moves close to your own edge are avoided unless they answer a corner pattern ([HexWiki Openings on 19x19](https://www.hexwiki.net/index.php/Openings_on_19_x_19)). Seymour's 13x13 principle is to claim at least one corner on each of your edges early, and not to take both corners of one edge while a corner on your other edge is still open ([Seymour ch. 8](http://www.mseymour.ca/hex_book/hexstrat7.html)). On a small Matiks-style board there are no separate corners to fight over, and this paragraph can be ignored.

## Five patterns carry almost every game: bridge, edge template, ladder, escape, distant block

### The bridge is the atom of the game

Two stones that are not adjacent but share two empty neighbours form a bridge. If the opponent takes one of the two shared cells, you take the other, so the link is as good as solid while covering ground twice as fast as adjacent stones ([HexWiki: Bridge](https://www.hexwiki.net/index.php/Bridge); [HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))). A connection that can always be restored with one reply inside its own cells is called a virtual or strong connection, and if the opponent plays anywhere outside those cells you are free to ignore the move ([HexWiki: Strong connection](https://www.hexwiki.net/index.php/Strong_connection)).

```
    a b c d
1   . . . .
2    . R * .       Red b2 and c3 share the empty cells c2 and b3 (*).
3     . * R .      Blue takes one, Red takes the other.
4      . . . .
```

Bridges fail when they overlap. In the "U-turn" below, Red's c2-d3 bridge and d3-b4 bridge both need c3; Blue plays c3 and Red can repair only one ([HexWiki: Template](https://www.hexwiki.net/index.php/Template)). The general law is that a set of threats holds only if no single cell lies in all of them ([HexWiki: Multiple threat](https://www.hexwiki.net/index.php/Multiple_threat)). That one sentence is both how you verify your own connections and how you find the cut in the opponent's.

```
    a b c d e
1   . . . . .
2    . . R . .
3     . B x R .     x = c3, the shared cell. Blue plays x and one bridge dies.
4      . R . . .
```

### Edge templates tell you when a stone has already arrived

A stone near its own edge with enough empty space beneath it is already connected, and playing extra moves to "make sure" wastes a turn. From the second row a stone needs just the two cells below it, and that little shape leaves the opponent no useful intrusion at all ([HexWiki: Edge template II](https://www.hexwiki.net/index.php/Edge_template_II)). From the third row it needs the **ziggurat**, a 2-3-4 trapezoid of cells:

```
   a b c d
1  - - R *        Red stone on the 3rd row from Red's edge.
2   - * * *       * = cells that must be empty,  - = not needed
3    * * * *      (row 3 of the picture is the edge row)
   =========  Red's edge
```

The proof is a model for all template thinking. Red has two ways down: step to b2 (then a3 or b3 reaches the edge), or bridge to d2 (then c3 or d3 reaches the edge). The two routes use different cells, so one Blue stone cannot stop both ([HexWiki: Ziggurat](https://www.hexwiki.net/index.php/Ziggurat)). From the fourth row a lone stone is connected if it has the wider region below, which spans seven cells of the edge ([HexWiki: Edge template IV1a](https://www.hexwiki.net/index.php/Edge_template_IV1a)):

```
    a b c d e f g
1   - - - - R * -        Red stone on the 4th row.
2    - - * * * * *
3     - * * * * * *
4      * * * * * * *
    ===============  Red's edge
```

A fifth-row stone needs ten cells of edge, which is the entire side of a 10x10 board, and HexWiki notes it is rarely seen outside the opening ([HexWiki: Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a)). The edge widths (2, 4, 7 and 10 cells for rows 2, 3, 4 and 5) explain a board-size rule that I infer from them: on a 7x7 or smaller board the fourth row is the practical limit of "safe", while on 11x11 and up fourth and fifth-row stones are the efficient way to own an edge while still facing the centre.

Templates are attacked by intrusion, and the quality of the intrusion matters. An intrusion never breaks a template by itself; its purpose is to gain territory or a ladder escape on the way ([HexWiki: Intrusion](https://www.hexwiki.net/index.php/Intrusion)). Against a ziggurat, HexWiki's worked example shows that the outside intrusion earns a third-row ladder escape, the inside ones earn only a second-row escape, and two of the candidate cells earn nothing at all ([HexWiki: Intrusion](https://www.hexwiki.net/index.php/Intrusion)). The only way to defeat a template outright is a forcing move: a stone that intrudes and simultaneously threatens something that must be answered elsewhere, leaving you a second move inside the template ([HexWiki: Forcing move](https://www.hexwiki.net/index.php/Forcing_move)).

### Ladders are won before they start

When a stone is stopped just short of an edge, both players are often forced along a row: the attacker steps sideways, the defender blocks underneath, again and again. That is a ladder. The attacker holds the initiative but gains nothing unless something waits ahead; the defender ends up with a wall of stones along the edge ([HexWiki: Ladder](https://www.hexwiki.net/index.php/Ladder)). The thing waiting ahead is a **ladder escape**: a stone of the attacker's colour, already connected to the edge, that the ladder runs into.

```
     a b c d e f g h i j
1    . . . R . . . . . .
2     . . B R B . . . . .
3      . . . r r r r r r E      r = Red's ladder stones d3 ... i3
4       . . b b b b b b . .     b = Blue's forced blocks c4 ... h4
    ======================      E = Red's escape stone j3, placed earlier
        Red's edge
```

Here Blue blocks at c4 and Red is forced along the second row: d3, e3, f3 and so on, with Blue answering underneath each time. When Red reaches i3 the chain touches the escape stone at j3, and between them they have two free edge cells (i4 and j4), so Blue cannot stop the connection ([HexWiki: Ladder](https://www.hexwiki.net/index.php/Ladder)). Remove the stone at j3 and the same sequence simply gives Blue six stones along the edge for nothing. This is why strong players check ladder escapes on every edge before each move ([Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)), and why modest-looking opening stones such as a2, a3 or c2 are valued: they are escapes placed in advance ([HexWiki Openings on 11x11](https://www.hexwiki.net/index.php/Openings_on_11_x_11)).

The vocabulary of ladder handling is small. Against a second-row ladder the defender can only push (block on the same row); against a third-row ladder the defender may also yield, letting the attacker one row closer at the right moment to dodge a template ([HexWiki: Ladder handling](https://www.hexwiki.net/index.php/Ladder_handling)). The attacker can push, jump a row further from the edge, or pivot. The attacker wins a ladder in three ways: an existing escape, a ladder escape fork, or a trick in the corner ([HexWiki: Ladder](https://www.hexwiki.net/index.php/Ladder)).

The **ladder escape fork** is the most useful attacking weapon in the game: one move that creates an escape and threatens a second connection at once. In this 7x7 position Red's a-file chain is connected to the top, and Red starts a second-row ladder along the bottom.

```
     a b c d e f g
1    . . . . . . .
2     R B . . . R R       Red: a2 a3 a4 a5 f2 g2
3      R . B . . . .      Blue: b2 c3 e4 b5 d5 g6
4       R . . . B . .
5        R B . B . . .
6         1 3 5 . 7 . B   Red plays 1 (a6), 3 (b6), 5 (c6), then 7 (e6)!
7          2 4 6 . . . .  Blue is forced to 2 (a7), 4 (b7), 6 (c7)
```

Red does not keep pushing to d6 and e6, because Blue's stone at g6 stops the ladder and Red loses. Instead, move 7 at e6 skips a cell: it threatens d6 to join the ladder, and it threatens f4 to link up with the f2-g2 stones at the top. Blue has one move and two problems ([HexWiki: Ladder escape fork](https://www.hexwiki.net/index.php/Ladder_escape_fork)). Two timing lessons sit in the same family. Do not push a ladder past the point where the fork was available, and do not play the escape before the ladder when the ladder must be pushed first; HexWiki's common-mistakes page shows a position where the immediate escape loses and two pushes followed by the escape wins ([HexWiki: Common mistakes](https://www.hexwiki.net/index.php/Common_mistakes)).

One named trick is worth knowing by sight. **Tom's move** converts a pair of connected ladders on the second and fourth rows into a connection with no escape stone at all, given space ([HexWiki: Tom's move](https://www.hexwiki.net/index.php/Tom%27s_move)).

```
    a b c d e f g
1   - - . . . - -
2    - R . . . . -       Red: b2 (4th row, connected upward), a3, a4
3     R B . T . . .      Blue: b3, a5
4      R . . . . . .     T = Tom's move at d3
5       B . . . . . .
    ===============  Red's edge
```

The stone at d3 threatens to extend the fourth-row stone with c2 and also backs up the second-row ladder (b4, b5, c4, c5, then e4). HexWiki's analysis gives Blue only one real try, c4, answered by b4, b5 and then e2 ([HexWiki: Tom's move](https://www.hexwiki.net/index.php/Tom%27s_move)). It needs a lot of empty board, so expect it on 11x11 and up far more than on small boards.

### Block from a distance, never by leaning on the head of the chain

HexWiki calls repeated adjacent blocking the most important beginner mistake to remove ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))). An adjacent block removes one of the chain's forward steps and the chain simply walks around; a block at bridge distance is better but can be out-bridged at an angle; the **classic block** sits one cell further still, where the attacker's options overlap, so that you have a reply ready whichever way the chain turns.

```
      a b c d e f g h i j k
 1    . . . . . . . R . . .
 2     . . . . . . . R . . .       Red chain h1 h2 h3 g4 g5 g6, head at g6.
 3      . . . . . . . R . . .
 4       . . . . . . R . . . .     A = adjacent block g7 : fails
 5        . . . . . . R . . . .        (Red f7, Blue e8, Red f8)
 6         . . . . . . R . . . .   N = bridge-distance block f8 : better,
 7          . . . . . . A . . . .      but Red bridges round with h7
 8           . . . . . N . . . . . C = classic block, f9 or e9
 9            . . . . C C . . . . .
10             . . . . . . . . . . .
11              . . . . . . . . . . .
```

After Blue's classic block at f9, Red f8 is met by e9, Red h7 by h8, and Red e7 by d8 ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))). The same guide warns that **on boards smaller than 11x11 the classic block loses much of its value because there is no room**; on small boards, two-move combinations do the work instead: a near block followed by an adjacent one, or the reverse, which turns a free connection into ladders that you then win or lose on escapes ([HexWiki: Blocking](https://www.hexwiki.net/index.php/Blocking)). Blocking is easier far from the edge than close to it, and a stone that already has its edge template cannot be blocked directly at all ([HexWiki: Blocking](https://www.hexwiki.net/index.php/Blocking); [HexWiki: Forcing move](https://www.hexwiki.net/index.php/Forcing_move)). To find where a block can even exist, list the opponent's threats with the cells each needs; any block must lie in the intersection of all of them, a region HexWiki calls the mustplay ([HexWiki: Mustplay region](https://www.hexwiki.net/index.php/Mustplay_region)).

## Attack and defence are the same move, aimed at the weakest link

### Find the cell both sides need

Because there are no draws, completing your connection blocks the opponent and blocking the opponent completes yours. The practical form of this is the weakest-link rule: each move should improve your weakest link or damage theirs, and a move that does both is usually the move ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)); [HexWiki: Proverbs](https://www.hexwiki.net/index.php/Proverbs)).

```
      a b c d e f g h i j k
 1    . . . . . . . . . . .
 2     . . . . . . . R . . .        Red: h2, g4 (a bridge) and e8, d10 (a bridge)
 3      . . . . . . . . . . .       Blue: b5, c6 (a bridge) and h5, i6 (a bridge)
 4       . . . . . . R . . . .
 5        . B . . . . . B . . .     * = f6
 6         . . B . . * . . B . .    Red at f6 bridges g4 to e8.
 7          . . . . . . . . . . .   Blue at f6 cuts that and links toward h5.
 8           . . . . R . . . . . .
 9            . . . . . . . . . . .
10             . . . . . . . . . . .
11              . . . . . . . . . . .
```

In this position from the Basic guide, f6 is the weakest point of both sides and whoever plays there has a forced win ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))). The proverb is "your opponent's key point is also yours" ([HexWiki: Proverbs](https://www.hexwiki.net/index.php/Proverbs)). When you cannot see what to do, ask where the opponent most wants to play and look hard at that cell.

To judge who is ahead, grade links instead of counting stones. Seymour's scale grades each connection by how many extra moves it needs: zero (strong), one, two, or three and more; typically one side's strong connection faces the other's two-move connection in the same area ([Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)). A workable habit that I derive from this is to trace your best path across the board, add up the grades, do the same for the opponent, and adjust for whose turn it is.

### Efficiency: loose while racing, solid once winning

Bridges are the default link, and solid chains cost moves better spent elsewhere ([Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)). The KataHex-derived advice sharpens this: with no enemy stones nearby a bridge beats an adjacent move; **stay off your own edge**, which the engine identifies as one of the most common human mistakes; and once you are ahead, stop extending and fill in with solid moves ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)).

The refinement that separates intermediate from strong play is **minimaxing**: when you must answer an intrusion, choose the reply that keeps the connection with the minimum necessary while maximising strength in the other direction ([HexWiki: Minimaxing](https://www.hexwiki.net/index.php/Minimaxing)).

```
     a b c d e
1    . . . . .
2     . . . . .         Red c3 was connected to the bottom edge.
3      . 3 R . .        Blue intrudes at d4 (B).
4       . 2 . B .       1 = b5 : keeps the link, weakest reply
5        . 1 . . .      2 = b4 : better
    ============        3 = b3 : best; still connected, and stronger upward
     Red's edge
```

Beginners reconnect in the most direct way, at b5; HexWiki notes this even hands Blue a free second-row ladder escape, while b3 stays connected through a two-stone edge template and faces the centre ([HexWiki: Minimaxing](https://www.hexwiki.net/index.php/Minimaxing)). The counterweight is that KataHex finds humans minimax too often, and that two adjacent stones on the fifth or sixth row of your own edge are usually a mistake ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)). Older human advice and engine advice pull against each other here; my reading is to minimax when replying to an intrusion and to prefer plain efficiency when you have a free move.

### Initiative: a small gain that keeps the move beats a big one that loses it

Having the initiative means choosing where the next fight happens, and HexWiki states it often turns out to be decisive ([HexWiki: Initiative](https://www.hexwiki.net/index.php/Initiative)). Seymour's rule is that a small gain that keeps the initiative often beats a large gain that surrenders it, because the large move can usually be played later ([Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html)). Each move should ideally carry two purposes, since a single threat is easy to answer ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))).

Forcing moves are the currency of initiative, and they are easy to waste. A forcing move is harmless if it gains nothing, and intruding for its own sake settles a question in the opponent's favour: KataHex's advice is that **peeping at an opponent's bridge without a stone of your own nearby is wrong about 80% of the time**, and that an either-or choice should be left open as long as possible ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)). Intrude only where the stone left behind gains centre-facing territory or a ladder escape; never intrude on the side of a bridge where the reply kills your stone ([HexWiki: Intrusion](https://www.hexwiki.net/index.php/Intrusion)). In the other direction, you are not obliged to answer everything: ignoring an intrusion regains the initiative when the threatened link is not vital, because cutting costs the opponent a second move, and "when in doubt, play elsewhere" is one of the game's proverbs ([Seymour ch. 4](http://www.mseymour.ca/hex_book/hexstrat3.html); [HexWiki: Proverbs](https://www.hexwiki.net/index.php/Proverbs)).

Two warnings complete the picture. Blocking an opponent who is already connected is described as often catastrophic, and so is intruding where a real block existed, so reading what is and is not connected comes before everything else ([HexWiki: Intrusion](https://www.hexwiki.net/index.php/Intrusion)). And a stone that can no longer take part in any connection is worth nothing, along with the empty cells around it; never play into dead cells or cells the opponent can kill with one reply ([HexWiki: Dead cell](https://www.hexwiki.net/index.php/Dead_cell); [HexWiki: Useless triangle](https://www.hexwiki.net/index.php/Useless_triangle)).

## The expert's mindset fits in one mindmap and seven questions

Hex has no official grandmaster title; what follows is the thinking pattern described in the strongest available guides and in the advice distilled from KataHex, the engine HexWiki calls the strongest available Hex program and capable of defeating top human players ([HexWiki: KataHex](https://www.hexwiki.net/index.php/KataHex)). Its first principle is economy of thought: early in the game do not calculate deeply, because pattern and efficiency are usually enough; plan one to five moves ahead, looking for moves that enable your efficient follow-ups and deny the opponent's ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)). Late in the game the reverse holds: mutually forcing sequences must be read exactly, because whoever deviates loses at once ([HexWiki: Initiative](https://www.hexwiki.net/index.php/Initiative)). Small differences are large: in cited 19x19 games one cell scored 97% against 30% for its neighbour ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)).

The emotional discipline is detachment. Stones are assets to trade, not a chain to fall in love with: "don't defend the indefensible" means that when the opponent cannot be stopped locally, you take compensation elsewhere, since a failed defence only strengthens them ([HexWiki: Proverbs](https://www.hexwiki.net/index.php/Proverbs)). Be aggressive in punishing mistakes, but never with moves that make the opponent's existing stones better placed ([Strategic advice from KataHex](https://www.hexwiki.net/index.php/Strategic_advice_from_KataHex)). And stay flexible about direction: a row of stones parallel to an edge can make the crossing easier, so the "wrong" direction is sometimes right ([HexWiki: Proverbs](https://www.hexwiki.net/index.php/Proverbs)).

```mermaid
mindmap
  root((Hex: think in links))
    Before the game
      Swap rule or not
        No swap: open centre
        Swap: open modestly near edge
        Second player: swap central moves
      Board size
        Small: templates and exact reading
        Large: corners and efficiency
    Every move
      Is anything forced
      My weakest link
      Their weakest link
      Ladders and escapes on every edge
      Does it keep the initiative
    Building
      Bridges over solid chains
      Edge templates rows 2 to 4
      Stay off my own edge
      Minimax when answering
      Solid moves once ahead
    Stopping
      Never block adjacent
      Block at a distance
      Block where threats overlap
      Do not block the already connected
    Ladders
      No escape, no push
      Place escapes early
      Fork: escape plus second threat
      Pivot before pushing too far
    Initiative
      Two purposes per move
      Intrude only for gain
      Leave questions open
      Play elsewhere when in doubt
    Attitude
      Offence equals defence
      Their key point is mine
      Trade stones, no attachment
      Do not defend the indefensible
```

The same map in plain text, for readers without a Mermaid renderer:

```
HEX: THINK IN LINKS, NOT STONES
|
+-- BEFORE THE GAME
|     +-- swap rule?  no -> centre | yes -> modest edge move; swap central moves
|     +-- board size? small -> templates + exact reading | large -> corners + efficiency
|
+-- EVERY MOVE
|     +-- anything forced?
|     +-- my weakest link / their weakest link (often the same cell)
|     +-- ladders: who owns the escape on each edge?
|     +-- does my move keep the initiative?
|
+-- BUILDING (attack)
|     +-- bridges, not solid chains
|     +-- edge templates: row 2, row 3 (ziggurat), row 4
|     +-- stay off my own edge; solid moves only once ahead
|     +-- minimax when answering an intrusion
|
+-- STOPPING (defence)
|     +-- never lean on the head of a chain
|     +-- block at a distance, where their options overlap
|     +-- never block what is already connected
|
+-- LADDERS
|     +-- no escape -> do not push
|     +-- fork = escape + second threat
|
+-- INITIATIVE
|     +-- two purposes per move
|     +-- intrude only for territory or an escape
|     +-- leave questions open; when in doubt, play elsewhere
|
+-- ATTITUDE
      +-- offence = defence; their key point is mine
      +-- stones are for trading; do not defend the indefensible
```

The move-selection routine below is my synthesis of the cited principles, not a published checklist. Run it in order and stop at the first question that produces a move.

| Step | Question | Source idea |
|---|---|---|
| 1 | Is anything forced? Did the last move threaten a link I cannot afford to lose, or can I ignore it? | Strong connections; tenuki |
| 2 | Where is my weakest link, and where is theirs? Is there one cell that serves both? | Weakest link; key point |
| 3 | Which ladders exist or are coming, and who owns the escape on each edge? | Ladder escapes |
| 4 | What are my candidates: their key point, a distant block on their hardest crossing, a bridge extension, a two-purpose move? | Blocking; multiple threats |
| 5 | Does the candidate keep the initiative? If it is an intrusion, what does the stone gain? | Initiative; intrusion |
| 6 | What is their best reply, especially a minimaxing reply, and how do the links grade afterwards? | Minimaxing; counting |
| 7 | If nothing is urgent, which big point away from my own edge is still open? | Stay off your edge |

On fast clocks there is no sourced guidance; no source reached in this research discusses blitz Hex. My inference from the material is that short games reward pattern knowledge over calculation: know the bridge, the ziggurat and the ladder-with-escape so well that they cost no thinking time, spend your seconds on steps 2 and 3 of the table, and on a small board treat the opening as memorised. Typical game length gives a sense of scale: about 16 moves per side on 10x10 and 20 on 11x11 ([HexWiki Basic guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))).

### A training path, by level

The sources give a clear list of errors but no published curriculum, so the ordering here is inference. A beginner should own the bridge, the ziggurat, the ladder with an escape, the distant block and the basic swap rule, and remove one habit: adjacent blocking. An intermediate player adds the fourth-row templates, link counting, intrusion discipline and initiative, and removes two habits: reflex intrusions and early moves on the player's own edge. An advanced player studies corner patterns for the board size played, the tension between minimaxing and efficiency, and reviews games against an engine. For practice outside Matiks, Board Game Arena is the busiest real-time Hex site and offers 6x6 for beginners; Little Golem is the main turn-based site; PlayHex is free, open source and has an Android app; HexWorld is an analysis board that imports games from those sites ([HexWiki: Online playing](https://www.hexwiki.net/index.php/Online_playing); [Board Game Arena: Hex](https://boardgamearena.com/gamepanel?game=hex)). Seymour's free online book covers blocking, ladders, templates and commented games ([Seymour: Hex, A Strategy Guide](http://www.mseymour.ca/hex_book/hexstrat.html)), and the Hex Study explorers show KataHex win rates for openings and corner patterns ([Hex Opening Explorer](https://hexanna1.github.io/hex-study/openings.html)).

## Conclusion

The striking result of pulling these sources together is how little of Hex skill is calculation. The engine era did not reveal deeper tactics so much as correct human caution: stay off your own edge, trust bridges, stop peeping, and resolve nothing before you must. Those corrections all point the same way, toward treating every stone as a claim on future options and every premature exchange as options thrown away. A player who holds that idea plays well even in positions never seen before.

For Matiks specifically, the practical consequence is that one minute spent on the rules screen is worth more than any opening study. If the game has no swap rule on a small board, the first move decides a great deal and "centre, then templates" is close to a complete plan for the opener; the real skill to build is defending as second player against it. If it has a swap rule, the contest shifts to the swap decision itself, which on boards up to 9x9 has exact, learnable answers. Either way, the next step is concrete: report the game's name, edge length, swap option and clock, and the advice here can be narrowed to the exact map and patterns that apply.
