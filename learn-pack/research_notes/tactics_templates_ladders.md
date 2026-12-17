# Hex tactics: virtual connections, templates, ladders, blocking

## Conventions used in these notes (read first)

- **Colours and edges.** HexWiki convention: **Red = vertical player (connects TOP and BOTTOM)**, **Blue = horizontal player (connects LEFT and RIGHT)**. Cells are column letter + row number, row 1 at the top, e.g. `c2` = column c, row 2 — [HexWiki Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)).
- **Grid geometry (needed to redraw every diagram).** HexWiki boards are rhombi in which each row is shifted half a cell to the right of the row above. The six neighbours of cell (col, row) are: (col±1, row), (col, row−1), (col+1, row−1), (col, row+1), (col−1, row+1). Example: the neighbours of `c3` are `b3 d3 c2 d2 c4 b4`. (This is my reading of the HexWiki diagram markup; it reproduces every stated bridge/adjacency on the pages cited, e.g. "b2 and c3 with empty b3 and c2 form a bridge" in the [Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)).)
- **Fragment coordinates.** Almost all positions below are transcribed from the raw `<hexboard>` markup of HexWiki pages (`size="ROWSxCOLS"`). They are **local fragments**: columns a.. from the left, rows 1.. from the top of the fragment, and unless stated the **bottom row of the fragment is Red's bottom edge row (1st row)**. So in a 3-row fragment a stone at `c1` is on the **3rd row** from the edge. I give the "row from edge" explicitly each time.
- **Carrier** = all cells of a template; every empty carrier cell must be empty for the template to hold — [HexWiki Template](https://www.hexwiki.net/index.php/Template).
- Cell counts marked "(counted)" are my own counts from the diagram markup, not numbers stated by the source.

---

## 1. Virtual connections: bridge, adjacency, intrusion, double threats

### Takeaway
A virtual (strong) connection is one the owner can always restore with one reply inside its carrier; the bridge is the atom, and every bigger template is proved by showing the owner has two or more threats whose carriers do not all share a cell. Intrusions never break a template by themselves, but the choice of intrusion and of reply (minimaxing) decides who gains territory.

### Cited Findings

**Definitions**
- Strong/virtual connection: a set of cells (the carrier) such that "whatever moves the opponent makes in the carrier, it is always possible for the player to respond in the carrier in such a way that the pieces remain connected". A solid chain is trivially a virtual connection; a set of virtually connected pieces is a *group* — [HexWiki Strong connection](https://www.hexwiki.net/index.php/Strong_connection).
- If the opponent plays outside the carrier, the owner can ignore the move or even pass — [HexWiki Strong connection](https://www.hexwiki.net/index.php/Strong_connection).
- Bridge (two-bridge): two stones that are non-adjacent but share two empty neighbours. Fragment 3 rows x 2 cols: **Red b1 and a3; empty a2 and b2**. On a 4x4 board: Red `b2` and `c3`, empty `b3` and `c2` — [HexWiki Bridge](https://www.hexwiki.net/index.php/Bridge); [Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)).
- Why it works / response to intrusion: if the opponent plays one of the two empty cells, play the other — [HexWiki Bridge](https://www.hexwiki.net/index.php/Bridge).
- Bridges let you cross the board "twice as fast as by playing adjacent hexes". Diagram pair on 7x7: adjacent chain `e1 e2 d3` vs bridge chain `e2 d4 c6` — [Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)).
- Double threat (also "miai"): two different options for the same goal. Bridge as double threat: 2x2 fragment, Red `a1 b2`, starred `b1 a2`. Larger example (4 rows x 5 cols, no edges): **Red a3 b2 c4 d3 e2, Blue c3**; Red's two groups are connected by double threat at `b4` and `d1` — [HexWiki Double threat](https://www.hexwiki.net/index.php/Double_threat).
- Multiple threat: a template is valid when no single cell lies in the overlap of all the owner's threats. Counter-example of **overlapping threats** (4x5 fragment): Red `d1 b4 c4`, Blue `b2 e2`; Red can connect at `c2`, `d2` or `c3`, but all three pass through `c3`, so Blue `c3` kills all three — [HexWiki Multiple threat](https://www.hexwiki.net/index.php/Multiple_threat).
- **U-turn (overlapping bridges are not jointly safe).** Fragment: Blue `b3`; Red `c2`(1), `d3`(2), `b4`(3). 1–2 and 2–3 are both bridges, but they share `c3`; Blue at `c3` breaks one of them — [HexWiki Template](https://www.hexwiki.net/index.php/Template).

**Whole-board illustration of "virtually won"**
- 11x11 position: Red `b3 b7 b8 c3 c9 c10 d3 e7 f4 f5 f10 g7 g8 g9 h4 h8 i5 i6 j3`; Blue `c2 c5 c7 d8 e4 e5 e10 f7 f8 f9 g4 g6 h3 h6 h9 i3 i7 j2`. Blue has won: `j2` reaches the right edge by edge template II, `i7` by a ziggurat, `g6` joins either via double threat at `g5`/`h7`, `g6`–`d8` crescent, `d8`–`c7` bridge, `c7`–`c5` trapezoid, `c5` to the left edge by a ziggurat — [HexWiki Strong connection](https://www.hexwiki.net/index.php/Strong_connection).

**Intrusion**
- An intrusion is a move threatening to disconnect a virtual connection; a template intrusion is a move inside the carrier. It cannot disconnect unless the owner declines to answer, but can gain territory or a ladder escape — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- Bridge intrusion: Blue chooses side A (`a2`) or B (`b2`); Blue gains a little territory on the side it plays — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- **Intrude on the outside of a template, not its centre.** Position (4 rows x 6 cols, bottom = Red edge, right = Blue edge): Blue `a3`, Red `c2` (3rd row; ziggurat carrier c2,d2 / b3,c3,d3 / a4,b4,c4,d4).
  - Blue `b4`, Red `d3`; then Blue `d2`, Red `c3`: Blue gets at most a 2nd-row ladder escape.
  - Blue `d3` (outer), Red `b4`: Blue gets a **3rd-row** ladder escape — better.
  - Blue `d2`: Red `d3` forms edge template III2e; Blue only gets a 2nd-row escape.
  - Blue `d4` or `c3`: Red `e2` captures the whole corner, Blue gets nothing — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- **Bad intrusion (bolstered bridge).** Red `a1 b1 a3` (3x2 fragment). Blue intruding at `a2` is answered by `b2`, which *kills* the Blue stone — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion). Same idea on a 5x5 board: Blue `a3`, Red `b4 c2`; `b3` is "vulnerable" for Blue (Red `c3` kills it), so Blue should intrude at `c3` — [HexWiki Dead cell](https://www.hexwiki.net/index.php/Dead_cell).
- **Invalid intrusion.** Against template III1b (3x5 fragment, Red `d1`), Blue `c3` is not an intrusion at all: Red is still connected, threatening `b2` and `e2` — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- Intrusion vs blocking: intrusions are best on the outside of a connection, blocks near the inside; blocking where the opponent is already connected is "often catastrophic". Proverb: "Don't defend the indefensible" — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).

### Inferences
- "Adjacent link" = two stones sharing an edge (a solid chain); HexWiki treats this as the trivial virtual connection. A bridge covers two rows per stone versus one for adjacency, which is the source of the "twice as fast" claim.
- The teaching sequence for diagrams: (1) bridge, (2) bridge intrusion and reply, (3) double threat between groups, (4) U-turn failure, (5) full-board won position.

### Gaps
- HexWiki has no page titled "Adjacent connection" or "Weak connection" (both fetched empty), so there is no sourced formal definition of the adjacent link beyond "chain".

---

## 2. Edge templates on rows 2–5

### Takeaway
One stone is safely connected to its edge from row 2 with 2 free cells, row 3 with the 4-3-2 ziggurat, row 4 with a 7-wide trapezoid (IV1a) and row 5 only with a 10-wide region (V1a). Each is proved by reduction to smaller templates, and the defender's only tries are the cells where all those reductions overlap.

### Cited Findings

All fragments: bottom row = Red's edge row. "Row n" below means n-th row counted from that edge.

| Template | Fragment (rows x cols) | Red stone(s) | Carrier cells, top row to edge row | Source |
|---|---|---|---|---|
| II (bridge to edge) | 2x2 | `b1` (row 2) | `b1` / `a2 b2` | [Edge templates with one stone](https://www.hexwiki.net/index.php/Edge_templates_with_one_stone) |
| III1a ziggurat ("4-3-2") | 3x4 | `c1` (row 3) | `c1 d1` / `b2 c2 d2` / `a3 b3 c3 d3` | [Ziggurat](https://www.hexwiki.net/index.php/Ziggurat) |
| III1b | 3x5 | `d1` (row 3) | `c1 d1 e1` / `b2–e2` / `a3 b3 d3 e3` (`c3` NOT needed) | [Edge template III1b](https://www.hexwiki.net/index.php/Edge_template_III1b) |
| IV1a ("IVa") | 4x7 | `e1` (row 4) | `e1 f1` / `c2–g2` / `b3–g3` / `a4–g4` (counted: 20 cells, 19 empty, 7 on the edge) | [Edge template IV1a](https://www.hexwiki.net/index.php/Edge_template_IV1a) |
| IV1b ("IVb") | 4x8 | `f1` (row 4) | `e1 f1 g1` / `c2–h2` / `b3–h3` except `e3` / `a4–h4` (`e3` may be Blue) | [Edge templates everybody should know](https://www.hexwiki.net/index.php/Edge_templates_everybody_should_know) |
| IV1d | 5x9 | `d2` (row 4) | `e1 f1 g1` / `d2–h2` / `c3–i3` / `b4–i4` / `a5–i5` (uses row-5 space; counted 31 empty) | [Edge template IV1d](https://www.hexwiki.net/index.php/Edge_template_IV1d) |
| V1a ("Va") | 5x10 | `g1` (row 5) | `f1 g1 h1` / `e2–i2` / `c3–j3` / `b4–j4` / `a5–j5` | [Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a) |

Two-stone templates listed as "everybody should know" — [Edge templates everybody should know](https://www.hexwiki.net/index.php/Edge_templates_everybody_should_know):

| Row | Fragment | Red stones | Carrier |
|---|---|---|---|
| 3 (III2a, "parallelogram") | 3x3 | `b1 c1` | whole fragment except `a1` |
| 3 | 3x3 | `c1 a3` | `c1` / `b2 c2` / `a3 b3 c3` |
| 4 (IV2a) | 4x4 | `c1 d1` | `c1 d1` / `b2 c2 d2` / `b3 c3 d3` / `a4–d4` |
| 4 | 4x4 | `d1 b3` | `d1` / `c2 d2` / `b3 c3 d3` / `a4–d4` |
| 4 (IV2b) | 4x5 | `c1 b2` | `c1 d1` / `b2–e2` / `b3–e3` / `a4–e4` — [Edge template IV2b](https://www.hexwiki.net/index.php/Edge_template_IV2b) |
| 5 | 5x7 | `e1 f1` | `e1 f1` / `d2 e2 f2` / `c3–g3` / `b4–g4` / `a5–g5` |
| 5 | 5x6 | `e1 d2` | `e1 f1` / `d2 e2 f2` / `c3–f3` / `b4–f4` / `a5–f5` |

**Template II**
- "The smallest edge template" and the only 2nd-row one. It *captures* every cell in its carrier, so it "offers no useful intrusion points" — [Edge template II](https://www.hexwiki.net/index.php/Edge_template_II).
- An intruding stone is killed by the reply in the other cell; but the owner usually has a better reply than the plain one (see minimaxing, section 6) — [HexWiki Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).

**Ziggurat (III1a)**
- Proof: two threats with disjoint carriers. Threat A: Red `b2`, using `a3 b3` (plus the `c1`–`b2` link). Threat B: Red `d2`, using `d1 c2` (bridge) and `c3 d3`. No shared empty cell, so Blue cannot stop both — [Ziggurat](https://www.hexwiki.net/index.php/Ziggurat).
- 8 intrusion points: `d1 b2 c2 d2 a3 b3 c3 d3` — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- Name coined by Kevin O'Gorman on Little Golem, 2 October 2003 — [Ziggurat](https://www.hexwiki.net/index.php/Ziggurat).
- Application: two ziggurats prove the centre opening wins on 5x5. Red `c3`; top ziggurat area with corners `c3 e1 b1 b3`, bottom with corners `c3 a5 d5 d3` — [Ziggurat](https://www.hexwiki.net/index.php/Ziggurat).

**III1b**
- Two threats: Red `b2` (needs `a3 b3 c1 c2`) or Red `e2` (needs `e1 d2 d3 e3`); disjoint — [Edge template III1b](https://www.hexwiki.net/index.php/Edge_template_III1b).

**IV1a**
- Three threats: Red `d2` then ziggurat on `c2,d2 / b3–d3 / a4–d4`; Red `f2` then ziggurat on `f2,g2 / e3–g3 / d4–g4` (plus `f1 e2` for the bridge); Red `e2` then III1b on area `d2–f2 / c3–f3 / b4–f4` without `d4`. No cell is in all three, so Blue cannot block — [Edge template IV1a](https://www.hexwiki.net/index.php/Edge_template_IV1a); [Multiple threat](https://www.hexwiki.net/index.php/Multiple_threat).

**IV2b**
- Threats: Red `b3` (needs `a4 b4`) and Red `d2` (needs `d1 c2`, `c3 d3 e3`, `b4–e4`, `e2`). They overlap only at `b4`. If Blue `b4`: Red `b3`, Blue `a4`, Red `d3`, connected by a crescent — [Edge template IV2b](https://www.hexwiki.net/index.php/Edge_template_IV2b).

**IV1d ("distance-4 with a 5th-row shoulder")**
- Three threats (`c4`, `e3`, `d3`) overlap in exactly one cell, `d3`. After Blue `d3`: Red `c3`, Blue `b5`, Red `c4`, Blue `c5`, Red `f3` — connected by Tom's move — [Edge template IV1d](https://www.hexwiki.net/index.php/Edge_template_IV1d).

**V1a**
- HexWiki text: "requires 31 empty hexes and 10 hexes along an edge — the entire edge on the 10x10 board"; rarely seen outside the opening; its large perimeter makes it vulnerable to adjacent encroachment and forcing moves — [Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a).
- Reductions: Red `f3` (ziggurat, two versions; or III1b), Red `f2` or `h2` (IV1a), Red `f2` or `g2` (IV1b). These overlap in only three cells: **x = `f3`, y = `d5`, z = `f5`** — [Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a).
- Refutation of x: Blue `f3`, Red `d4` (threat `e2`), Blue `e2`, Red `h2`, Blue `h3`, Red `g3`, Blue `f5`, Red `f4`, Blue `e5`, Red `e4` — a 2nd-row ladder that `d4` escapes.
- Refutation of y: Blue `d5`, Red `f4`; then Blue `g2` → Red `f2` (template IV2p), or Blue `f3` → Red `h2` (IV2a).
- Refutation of z: Blue `f5`, Red `e4`; then Blue `f2` → Red `g2`, or Blue `f3` → Red `e2` — all from [Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a).

**Bigger single-stone templates exist but are impractical**
- HexWiki lists IV1a–IV1h, V1a–V1k, VI1a–d, VII1a–c; "The fifth row to seventh row templates rarely occur in real play" — [Edge templates with one stone](https://www.hexwiki.net/index.php/Edge_templates_with_one_stone).

**Breaking a template needs a forcing move**
- "Forcing moves are the only way to successfully defeat a template." 5x5 board: Blue `a3 b2 c1 c3`, Red `a5 a4 b3 d5`. Blue `c3` has a ziggurat to the right edge (`c3 d2 d3 d4 c4 e1–e4`). Red `d2` intrudes and also threatens `c2`; Blue must play `c2`; Red `e3` then breaks the ziggurat — [HexWiki Forcing move](https://www.hexwiki.net/index.php/Forcing_move).

### Inferences
- Edge width needed (edge-row cells): II = 2, ziggurat = 4, IV1a = 7, V1a = 10. This is why a lone 5th-row stone is only "safe" in the opening on boards of about 11x11 and up, and why on small boards (e.g. 7x7) row 4 is the practical limit.
- The colloquial names in the brief map as: "template IIIa" = III1a (ziggurat), "IVa" = IV1a, "IVb" = IV1b, "Va" = V1a (HexWiki redirects `Template IVa` to `Edge template IV1a`).
- Seymour's book uses a different naming scheme (A-series ... M-series, e.g. "Template A-5", "C-5") — [Seymour, Hex: A Strategy Guide, table of contents](http://www.mseymour.ca/hex_book/hexstrat.html). I could not confirm the mapping between the two schemes.

### Gaps
- **V1a size discrepancy.** HexWiki's prose says 31 empty hexes; counting the cells in the page's own diagram markup gives 35 cells (34 empty) with rows of 3, 5, 8, 9, 10. I could not resolve which is right; the illustrator should redraw from the markup rows given above and treat "31" as the source's stated figure.
- Cell counts for IV1a/IV1b are my counts from the markup, not stated by the source.
- I did not retrieve David King's template catalogue (drking.org.uk), which HexWiki cites as the reference list.

---

## 3. Interior templates and named shapes

### Takeaway
After the bridge, the common interior templates are four-stone shapes on a 3x3 or 3x4 patch (trapezoid, crescent, span, parallelogram, box, diamond); most are just edge templates with a row of friendly stones acting as the "edge".

### Cited Findings

All from [HexWiki Interior template](https://www.hexwiki.net/index.php/Interior_template). Fragments have no edges; coordinates are local; the carrier is every listed cell.

| Name | Fragment | Red stones | Cells NOT in carrier |
|---|---|---|---|
| Bridge | 3x2 | `b1 a3` | `a1 b3` |
| Wheel | 3x3 | `b1 c2 a3` | `a1 c3` |
| Trapezoid | 3x3 | `a1 c1 a3 b3` | `c3` |
| Crescent | 3x3 | `a1 c2 a3 b3` | `c3` |
| Span | 3x4 | `a2 a3 c3 d2` | `a1 d3` |
| Parallelogram | 3x4 | `a2 a3 d1 d2` | `a1 d3` |
| Box | 3x4 | `b1 d1 a3 c3` | `a1 d3` |
| Diamond | 3x4 | `c1 a2 d2 b3` | `a1 d3` |
| Shopping cart | 3x4 | `b1 d2 a3 c3` | `a1 d3` |
| Hammock | 3x4 | `a1 c1 d2 b3` | `d3` (only guarantees `a1`–`d2`) |
| Scooter | 4x4 | `c1 b2 a4 c4` | area outside `c1,a3,a4,c4,d3,d1` |
| Bicycle | 4x4 | `d1 b2 a4 c4` | same outline as scooter |
| Wide parallelogram | 4x4 | `a2 a3 d2 d3` | `a1 d4` |

- The trapezoid page shows the mirror form: 3x3, Red `b1 c1 a3 c3`, not using `a1`. It is "one of the most common interior templates after the bridge" — [HexWiki Trapezoid](https://www.hexwiki.net/index.php/Trapezoid).
- Why the trapezoid works: a pairing strategy. In that mirror form pair `a2`↔`b2` and `c2`↔`b3`; whichever Blue takes, Red takes its partner — [HexWiki Trapezoid](https://www.hexwiki.net/index.php/Trapezoid).
- Long versions (any length; "interior versions of second row ladder escapes"): long crescent 3x6 Red `a1 a3 b3 c3 d3 e3 f2`; long trapezoid Red `a1 a3 b3 c3 d3 e3 f1`; long span Red `a2 a3 c3 d3 e3 f2` — [Interior template](https://www.hexwiki.net/index.php/Interior_template).
- Equivalences: bridge = interior template II; parallelogram = III-2-a; span = III-2-b; crescent = III-2-d; shopping cart = III-2-g — [Interior template](https://www.hexwiki.net/index.php/Interior_template).
- Interior ziggurat: 4x4, Red `c1` plus a solid row `a4 b4 c4`; a looser variant 5x4 with Red `c1 a4 c4 b5` also works because each "row 1" cell is adjacent to a connected red stone — [Interior template](https://www.hexwiki.net/index.php/Interior_template).
- Template extensions (a fifth stone double-threatening to join a trapezoid) are numerous and "not usually worth memorizing" — [Interior template](https://www.hexwiki.net/index.php/Interior_template).
- Trapezoid in use, gaining ground (6x7 fragment, bottom and right edges): Red `e2 f2`, Blue `c4 d5`; Red `d4`, Blue `c5`, Red `f4` — [HexWiki Trapezoid](https://www.hexwiki.net/index.php/Trapezoid).

### Inferences
- For teaching, three shapes cover most practical cases: bridge, trapezoid, crescent. The rest can be shown as a gallery.
- Intruding into these shapes follows the same rule as for edge templates: the owner answers with the partner cell; the intruder's gain is territory on the outside.

### Gaps
- HexWiki gives no prose proof for wheel, box, diamond, span, scooter or bicycle; only diagrams. I did not verify each by hand.

---

## 4. Ladders

### Takeaway
A ladder is a forced row-by-row race along an edge: the attacker keeps the initiative but gains nothing unless there is an escape ahead, a fork that creates one, or a corner trick. A 2nd-row ladder gives the defender no choice but to push; from the 3rd row up the defender can also yield, and from the 4th row up foldbacks and Tom's move appear.

### Cited Findings

**Definition and roles**
- A ladder is "a sequence of moves in which both players play stones in straight lines, usually parallel to a nearby edge". The attacker tries to reach their own edge; the defender blocks each step and sits closer to the edge — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).
- Named by the attacker's row. A 2nd-row ladder is "the most aggressive kind of ladder to defend against". Ladders above the 5th row are rarely analysed because the defender can often ignore them — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).

**Concrete 2nd-row ladder with escape (fragment 4 rows x 10 cols; bottom = Red edge)**
- Start: Red `d1 d2`, Blue `c2 e2`, Red escape stone `j3` (2nd row).
- Sequence: B `c4`, R `d3`, B `d4`, R `e3`, B `e4`, R `f3`, B `f4`, R `g3`, B `g4`, R `h3`, B `h4`, R `i3` — joins `j3`, which has two free edge cells; Red is connected — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).

**Full-board example (9x9)**
- Red `e3 d4 d5 c6 c7 h8`; Blue `b8 b9 d7 e6 f6`. `h8` is the escape. Red `c8`, B `c9`, R `d8`, B `d9`, R `e8`, B `e9`, R `f8`, B `f9`, R `g8` — connected to the bottom — [HexWiki Ladder escape](https://www.hexwiki.net/index.php/Ladder_escape).

**3rd-row ladder that fails (5 rows x 10 cols)**
- Red `b1 b2 c3 j1 j2`, Blue `c1 d2 i1 b4`. Ladder: B `c4`, R `d3`, B `d4`, R `e3`, B `e4`, R `f3`, B `f4`, R `g3`, B `g4`, R `i3`, B `h3` — stopped, because the `j1 j2` stones are not a 3rd-row escape — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).

**Pre-ladder formations (Red to move; each yields a 3rd-row ladder; shift one row for 2nd/4th)**
- Bottleneck: 5x8 fragment, Blue `e2 g2 e4`, Red `f2`.
- 5x7 fragment: Red `f1 e3`, Blue `d4 e4`.
- Left-edge corner, 5x5: Red `b1 a3`, Blue `a4` — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).
- Bottleneck in full (4x7): Red `e1 e2`, Blue `d2 f2 d4`. Play: R `d3`, B `c4`, R `c3`, B `b4` (ladder left) or R `e3`, B `e4`, R `f3`, B `f4` (ladder right) — ladders in both directions. Piet Hein and Jens Lindhard knew it in 1943 as *Politigården* — [HexWiki Bottleneck](https://www.hexwiki.net/index.php/Bottleneck).

**Ladder handling vocabulary** — [HexWiki Ladder handling](https://www.hexwiki.net/index.php/Ladder_handling)
- Position (4x8): Red `b2 c2 d2 e2` (3rd row), Blue `a3 b3 c3 d3`. Defender options: **push** at `e3` (same row) or **yield** at `e4` (lets the attacker one row closer).
- "in case of a 2nd row ladder, Blue's only option is to push. For 3rd row ladders, Blue's options are to push or yield."
- When to yield: with an extra Blue `f1` and Red `g1` ahead (4x9), pushing lets Red connect by template IV2b; yielding at exactly that moment does not. One move earlier would have been wrong.
- Attacker options (5x10; Red `b3 c3 d3`, Blue `a4 b4 c4 d4`): **push** `e3`, **jump** `f2` (one row further from the edge), **pivot/break** `f3` (same row, skipping a cell).
- Jump example (5x10): Red `b4 c4 d4` on the 2nd row, Blue `a5–d5`, Red `g1 h1` above. Red jumps to `f3`, then `h3`, connecting by a trapezoid plus a ziggurat.
- Defender's jump: conceding the connection for territory, e.g. (4x9) Red `b2–d2 h3`, Blue `a3–c3`; Blue `f2`, Red `d3`.
- The attacker "wins" a ladder in three ways: an existing escape, a ladder escape fork, or cornering — [HexWiki Ladder](https://www.hexwiki.net/index.php/Ladder).

**Ladder escape templates** — [HexWiki Ladder escape template](https://www.hexwiki.net/index.php/Ladder_escape_template)
- 2nd-row ladder: any common edge template ahead works, e.g. a 2nd-row stone (template II) or a 4th-row stone with IV1a.
- 3rd-row ladder: templates II, IIIa and IVa are valid escapes.
- 4th-row ladder: a ziggurat stone works (5x7: Red ladder `a2 b2 c2`, Blue `a3 b3 c3`, escape `f3`); IV1a works if the attacker can double-bridge to it (6x9: Red `a3–d3`, Blue `a4–d4`, escape `g3`, jump cell `f2`).
- 3rd-row escape on a 9x9 board: Red `c2 c3 d4 e4 c5 h6 i6 b7`, Blue `d2 e2 i3 d5 h5 e6 a8`; the pair `h6 i6` is a 3rd-row escape template. One line: B `b8`, R `c7`, B `c8`, R `d7`, B `d8`, R `e7`, B `e8`, R `f7`, B `f8`, R `h8` — [HexWiki Ladder escape](https://www.hexwiki.net/index.php/Ladder_escape).

**Ladder escape fork**
- "a move that creates a ladder escape while also threatening another connection" — a kind of double threat — [HexWiki Ladder escape fork](https://www.hexwiki.net/index.php/Ladder_escape_fork).
- 7x7 example: Red `a2 a3 a4 a5 f2 g2`; Blue `b2 c3 e4 b5 d5 g6`. Red `a6`, B `a7`, R `b6`, B `b7`, R `c6`, B `c7`, then **Red `e6`** (the pivot piece): it threatens `f4` to join the top stones and is an escape for the ladder via `d6`. Pushing all the way instead (`d6`, `e6` with Blue `d7`, `e7`) loses, because Blue's `g6` stops the ladder — [HexWiki Ladder escape fork](https://www.hexwiki.net/index.php/Ladder_escape_fork).
- 13x13 example of creating an escape: Red `i2 m2 k3 g4 i4 h5 g7 f8 e9 d10 b11 d11 e11 b12`, Blue `j2 g3 i3 h4 j5 f7 e8 f9 c10 e10 c11 c12 d12 e12`. Red `g11`!, Blue `f11`, Red `g10`: Blue cannot stop both `h8` and `f10` — [HexWiki Ladder escape](https://www.hexwiki.net/index.php/Ladder_escape).

**Laddering too far / too early (why timing matters)**
- 6x10 position (ladder runs along the TOP edge, Red's): Red `c6 e5 g4 g3 g2`; Blue `d4 f3 g1 h1 h3 i2 b2 a6`. Playing the escape `c2` immediately loses (Blue `f2` or `e2`); `c3` loses to `e2`. Correct: R `f2`, B `f1`, R `e2`, B `e1`, **then** R `c2` — [HexWiki Common mistakes](https://www.hexwiki.net/index.php/Common_mistakes).
- Pushing a ladder with no escape hands the defender a row of stones along the edge; in the fork example above HexWiki says pushing too much "actually enables Blue to win" — [HexWiki Ladder escape fork](https://www.hexwiki.net/index.php/Ladder_escape_fork).

**Cornering (no escape available)** — [HexWiki Cornering](https://www.hexwiki.net/index.php/Cornering)
- Pivot near the corner (5x10, bottom and right edges): Red `c1 b3 c3 d3 e3`, Blue `b4 c4 d4 e4`; R `f3`, B `f4`, R `g3`, B `g4`, R `i3`!; then B `h3`, R `i2`, B `h2`, R `i1` — the ladder turns and now Blue is the attacker on Blue's edge.
- C4 corner move from a 2nd-row ladder (7x8): Red `a6`, Blue `a7`; R `b6`, B `b7`, R `c6`, B `c7`, R `f4`!
- D3 corner move (7x10): Red `a6 b6`, Blue `a7 b7`; R `c6`, B `c7`, R `d6`, B `d7`, R `g5`!

**Bridge ladder and the "long diagonal" rule** — [HexWiki Bridge ladder](https://www.hexwiki.net/index.php/Bridge_ladder)
- 7x8: Blue `a3`, Red `c2`; B `b4`, R `d3`, B `c5`, R `e4`, B `d6`, R `f5`, B `e7`, R `g6` — Red wins.
- 7x7 with a Blue right edge, one row higher: Blue `a2`, Red `c1`; B `b3`, R `d2`, B `c4`, R `e3`, B `d5`, R `f4`, B `e6`, R `g5`, B `f7` — Blue wins. "whichever player is closer to the long diagonal wins the ladder."
- Last chance to pivot from an ordinary ladder heading for an acute corner is before it reaches the long diagonal.

**Foldback** — [HexWiki Foldback](https://www.hexwiki.net/index.php/Foldback)
- A ladder that reverses direction and continues **closer** to the edge with the attacker still in control. Only possible from the 4th row or higher. (A *switchback* reverses and continues further from the edge.)
- D5 foldback (5x11, bottom + right edges): Red `d1 h1`, Blue `b3 c3 e1`. R `d2`, B `d3`, R `e2`, B `d5`, R `e3`, B `f4`, R `g3`, B `g4`, then R `d4`, B `c5`, R `c4` — a 2nd-row ladder running back to the left.
- A3+A5 foldback (5x7, right edge): Red `g1 g3`; ladder R `a2`, B `a3`, R `b2`, B `b3`, R `c2`, B `c3`, R `d2`, B `e4`, R `d3`, B `c5`, R `c4`.

**Parallel ladders** — [HexWiki Parallel ladder](https://www.hexwiki.net/index.php/Parallel_ladder)
- Two connected ladders running the same way, typically rows 2 and 4. Basic position (4x6): Red `c1` (4th row) and `a3` (2nd row), Blue `c2 a4`.
- If Red pushes the 4th row (`d1`), Blue cannot yield: B `d3`? R `c3` wins. So B `d2`; Red can then push the 2nd row (`b3`, B `b4`).
- The 4th-row ladder must be pushed while it is **ahead** of the 2nd-row ladder; once the 2nd row has caught up, Blue can yield to an ordinary 3rd-row ladder.
- A parallel ladder is stronger than either single ladder: 2nd-row and 4th-row escapes both work, and so does Tom's move.

### Inferences
- "Ladder breaker" (a defender's stone ahead of the ladder that neutralises an escape or blocks the ladder row) is illustrated on HexWiki without that name: Blue `g6` in the 7x7 fork example and Blue `i1`/`h3` in the failed 3rd-row example act as breakers.
- "Pulling/pushing": in HexWiki's vocabulary both sides "push" (continue on the same row); the defender alternative is "yield", the attacker alternatives "jump" and "pivot/break". "Pulling" does not appear on the pages I read.
- Why laddering without an escape loses: every pushed pair gives the defender a stone on the row nearest the edge, building a wall that also faces the attacker's other threats, while the attacker's stones only point at a dead end.

### Gaps
- No HexWiki page exists under "Ladder breaker" (fetched empty); the term comes from other literature (e.g. Browne) that I did not access.
- I did not read Seymour's ladder chapters (2.4, 2.5, 3.3–3.7, 5.6); only the table of contents was retrievable in my budget — [Seymour TOC](http://www.mseymour.ca/hex_book/hexstrat.html).
- Switchbacks and "Theory of ladder escapes" were downloaded but not analysed.

---

## 5. Blocking

### Takeaway
Adjacent blocks get walked around and repeated near blocks get out-bridged; a block works when it is placed where the attacker's options overlap, usually two or three rows ahead, or as a two-move combination (near then adjacent, or adjacent then near) that turns a free connection into ladders.

### Cited Findings

Reference position for all three block types (6 rows x 8 cols, bottom = Red edge): **Red `g1`** (6th row) — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).

| Block | Blue move | Relation to `g1` |
|---|---|---|
| Adjacent | `g2` | touching, directly below |
| Near | `f3` | the bridge cell below `g1` |
| Far | `f4` | one row beyond the bridge cell |

- Adjacent blocks "almost never work on their own": B `g2`, R `f2`, B `f3`, R `e3`, B `d4`, R `e4`, B `d5`, R `e5`, B `d6`, R `e6` — Red walks around — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).
- Repeated near blocks give a bridge ladder (6x11): B `f3`, R `h2`, B `g4`, R `i3`, B `h5`, R `j4`, B `i6`, R `k5` — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).
- Far block risk (5x8, Red `f1` on row 5): B `e4`, R `f2`! Red now sits on row 4 and connects via `d3` or `g3` plus a ziggurat — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).
- "Generally speaking, blocking is easier far from the edge than too close to it" — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).
- **Near then adjacent** (6x8): B `f3`, R `e2`, B `d3`, R `e3`, B `d5` — a bottleneck; Red gets ladders both ways. Weak point left behind: `h2` (ladder escape fork risk) — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).
- **Adjacent then near** (6x8): B `g2`, R `f2`, B `e4` — a one-sided bottleneck: Red can bridge on to the left but gets only a 4th-row ladder on the right — [HexWiki Blocking](https://www.hexwiki.net/index.php/Blocking).

**Classic block (Glenn Rhoads, 11x11)** — [HexWiki Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- Red chain `h1 h2 h3 g4 g5 g6`, head at `g6`.
- Adjacent `g7` fails: R `f7`, B `e8`, R `f8`.
- Bridge-distance block `f8`: better, but Red can bridge at an angle with `h7` (answer `h8` or `g9`).
- Combination: B `g7`, R `f7`, B `e9`.
- **Classic block: `f9` or `e9`**, one cell further than the bridge block. After B `f9`: R `f8` → B `e9`; R `h7` → B `h8`; R `e7` → B `d8`. "By blocking at a distance, you have a move or two before the advancing head reaches the blocking pieces."
- Board-size note: "when the board size is smaller than 11 x 11, then the classic block is much less useful due to the lack of space."
- Indirect block (10x10): Red `g4`, Blue `e6` threatens to block next move; if Red `g3`?, Blue `g5` cuts Red off from the bottom; correct is Red `f6`, then Blue `e8`.

**Blocking a stone near the edge**
- A lone stone on rows 2–4 with its template space free cannot be blocked at all (sections 1–2); the defender must already have a stone in the carrier or use a forcing intrusion — [HexWiki Forcing move](https://www.hexwiki.net/index.php/Forcing_move).
- Row 5: the only candidate blocking cells against V1a are `f3`, `d5`, `f5` of the fragment (stone `g1`), and all three fail when the whole carrier is empty — [Edge template V1a](https://www.hexwiki.net/index.php/Edge_template_V1a).
- Mustplay reasoning: list the opponent's threats with their carriers; any block must lie in the intersection of all carriers. 7x7 example: Red `c4 d2 d3 d4 f4 f6`, Blue `b3 c3 c5 c6 e2 e3`, Blue to move; Red's threats include `e4` and `e5` — [HexWiki Mustplay region](https://www.hexwiki.net/index.php/Mustplay_region).

### Inferences
- Why distance beats adjacency: the head of a chain has two forward neighbours and three forward bridge targets; an adjacent stone removes one neighbour only, while a stone two to three rows ahead sits in the overlap of several continuations and keeps a reply in hand against each.
- The HexWiki "far block" and Rhoads's "classic block" are the same relative cell (one row beyond the bridge cell; the second classic-block cell is its neighbour).
- A practical rule for diagrams: against a stone on row 5 or higher block far/classic; against a stone that has reached row 4 or lower with space, do not block directly — intrude on the outside or play elsewhere.

### Gaps
- "Shadowing" has no HexWiki page (fetched empty) and I found no sourced definition; treat as unverified terminology.
- Seymour's sections "4.4 The two blocks" and "4.11 Summary of weak and strong blocks" exist ([TOC](http://www.mseymour.ca/hex_book/hexstrat.html)) but I did not read them.

---

## 6. Key tactical ideas

### Takeaway
The recurring ideas are: reply to an intrusion with the move that also builds strength elsewhere (minimaxing), spend forcing moves only when they gain something, never play in dead or captured cells, and know Tom's move as the standard way to turn a 2nd+4th-row parallel ladder into a connection without any escape stone.

### Cited Findings

**Minimaxing**
- "do the minimum necessary to maintain a connection in one direction while maximizing one's strength in the other direction" (unrelated to the minimax search algorithm) — [HexWiki Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).
- Obtuse-corner example (5x5 corner, bottom + left edges): Red `c3`, Blue intrudes `d4`. Weak reply `b5`; better `b4`; best **`b3`** (connected by template III2a and stronger towards the top) — [HexWiki Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).
- Replies to an intrusion into template II (3x6: Red `d2`, Blue `c3`): the plain `d3` is almost never best. Alternatives that still connect: `e2`, `c2`, `f2`, `b2` (each captures more cells), `e1` (template III2b), `f1` (III2g), `d1` or `c1` (double threat at `d3` and `b2`), or even a distant ladder escape such as `h2` — [HexWiki Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).

**Forcing moves and their cost** — [HexWiki Forcing move](https://www.hexwiki.net/index.php/Forcing_move)
- A forcing move makes a threat that must be answered next turn. The opponent can defend, ignore (tenuki) or counter with a bigger threat.
- Winning example (9x9): Red `g3 g4 f5 h5`, Blue `c7 d8 f7 h7`. Red `e8` (threat `e7`), Blue `e7`, Red `g7`, Blue `f9`, Red `f8` wins.
- Territory theft: Blue `c2 b4` (bridge), Red `d2 d3`; Red `b3`, Blue `c3` — Red gains a stone on the far side for free.
- "A forcing move is harmless if it gains no territory for the opponent."
- Choosing how to connect: Red `d2 d4`, Blue `b4 b5 e3` (6x6 patch); candidate connecting moves `d3`, `c4`, `c3`. `c3` is best: it leaves only harmless forcing moves and gains the cell `b3`.
- Some forcing moves are better played early, while the opponent still values the bridge.

**Dead, captured, vulnerable, dominated cells**
- Dead cell: its colour never affects the result. Never play in a dead cell, nor in a cell the opponent can kill with one move ("vulnerable") — [HexWiki Dead cell](https://www.hexwiki.net/index.php/Dead_cell).
- Useless triangle (7x7): Red `c5 d7 f7`, Blue `b5 c4 d4 d5 e7`. Red `c5` with empty `b6 c6` is a useless triangle; so is Blue `e7` with `e6 f6`. The stone is dead: any path through it must use both remaining neighbours, which are adjacent to each other — [HexWiki Useless triangle](https://www.hexwiki.net/index.php/Useless_triangle).
- Dead-cell patterns near an edge (bottom row of each fragment = edge row): 3x4 fragment, Red `c2 b3` → `c3` dead; 2x5 fragment, Red `b2 d2` both on the edge row → the edge cell `c2` between them is dead; 3x4 fragment with bottom and right edges, Red `c3` → corner cell `d3` dead — [HexWiki Dead cell](https://www.hexwiki.net/index.php/Dead_cell).
- Practical use (5x5): Red `a2 a3 a4 e2`, Blue `a5 c3 d2 e1`; `e2` is dead, so it cannot be a ladder escape — [HexWiki Dead cell](https://www.hexwiki.net/index.php/Dead_cell).
- Captured cells: an area where every opponent move has a reply that kills it; treat it as filled with the capturer's colour. Template II captures its two cells; an interior bridge does **not** capture its two cells — [HexWiki Captured cell](https://www.hexwiki.net/index.php/Captured_cell).
- Domination: X dominates Y if playing X is at least as good; if X would capture Y, X capture-dominates Y. First pattern (edge fragment 4x5): a move at `c3` (2nd row) dominates `b4` and `c4` beneath it — [HexWiki Domination](https://www.hexwiki.net/index.php/Domination).

**Tom's move** — [HexWiki Tom's move](https://www.hexwiki.net/index.php/Tom%27s_move)
- Connects a 2nd-and-4th-row parallel ladder with no escape stone, given space. Named after Tom Ace, from a Playsite game on 15 December 2002.
- Base position (5 rows x 7 cols; bottom = Red edge; cells `a1 a2 b1 f1 g1 g2` not needed): **Red `b2` (4th row, connected upward), `a3`, `a4` (2nd row); Blue `b3`, `a5`. Tom's move = `d3`.**
- Proof sketch: threat 1, Red `b4`, B `b5`, R `c4`, B `c5`, R `e4`; threat 2, Red `c2`. Blue's mustplay is inside the ziggurat under `d3` (corners `b5 d3 e3 e5`), and the only real try is `c4`. Then: B `c4`, R `b4`, B `b5`, **R `e2`** — connected down by template IV2b and back by double threat at `d1` and `c3`.
- Usage (6x9, all edges): Red `a5 a4 d3 b2`, Blue `a6 b4 c3 d2 e1 f1 g1 h1 i1 h2 i2 i3`. Red `b5`, B `b6`, R `c5`, B `c6`, R `f4` wins.
- Single 4th-row stone (template IV1d), 5x9: Red `d2`; B `d3`, R `c3`, B `b5`, R `c4`, B `c5`, R `f3`.
- Game example (11x11): Red `b7 c6 d4 d5 d6 d8 f5 g3 g5 h5 i4 i6 j5 k2 k3`, Blue `c5 c7 d7 e4 e5 e6 f6 g6 h4 h6 h7 i3 i7 j3 j4 j6`. Red: `b8`, B `c9`, R `a10`, B `a11`, R `b10`, B `b11`, R `c10`, B `c11`, R `f9`.
- If space is short, push the 4th-row ladder first (before the 2nd-row ladder catches up); Blue cannot yield during that push.
- A 3rd-and-5th-row version exists but "requires a large amount of space".

**Parallel ladder trick**: see section 4 (push the upper ladder first; defender cannot yield) — [HexWiki Parallel ladder](https://www.hexwiki.net/index.php/Parallel_ladder).

**Edge-of-template intrusions that gain tempo / ladder escapes**: see the ziggurat intrusion comparison in section 1 (`d3` gives a 3rd-row escape, `b4` only a 2nd-row one) — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).

**Double threat at the edge**: the ziggurat itself (threats `b2` and `d2`), and replies `d1`/`c1` to a template II intrusion that connect by double threat at `d3` and `b2` — [Ziggurat](https://www.hexwiki.net/index.php/Ziggurat); [Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).

**General principles (Rhoads)** — [HexWiki Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide))
- "A position is only as good as the weakest link". 11x11 example: Red `h2 g4 e8 d10`, Blue `b5 h5 c6 i6`; `f6` is the weakest link of both sides and whoever plays it has a forced win.
- Offence equals defence; keep the initiative; make each move carry at least two threats.

### Inferences
- "Respond where it hurts most" is the minimaxing rule seen from the defender's side: of all replies that keep the connection, choose the one furthest from the edge you are already tied to.
- Cutting versus connecting: because offence equals defence, a cut is only real if it lies in the opponent's mustplay intersection; otherwise it is an intrusion and should be judged by what it gains.

### Gaps
- The edge dead-cell patterns are transcribed from markup; the source gives no prose proof for each, and I did not verify them by hand.
- Glenn Rhoads's advanced guide (HexWiki "Advanced (strategy guide)") was downloaded but not analysed in my budget; David Boll's pages, Browne's book and van Rijswijck's writings were not accessed.

---

## 7. Typical beginner tactical mistakes and corrections

### Takeaway
The sourced beginner errors are: chasing with adjacent blocks, reconnecting passively, intruding into bridges on the wrong side or at the wrong time, playing the ladder escape before the ladder, and pushing a ladder past the point where a fork was available.

### Cited Findings
- **Repeated adjacent blocking.** "The most important thing for a beginner to do is to avoid the mistake of repeatedly trying to block by playing adjacent to the head of the chain." Correction: block ahead (classic block) — [Basic strategy guide](https://www.hexwiki.net/index.php/Basic_(strategy_guide)).
- **Passive reconnection.** Beginners "are often eager to reconnect in the most straightforward way possible" (`b5` in the minimaxing example), which even gives the opponent a free 2nd-row ladder escape at `b4`. Correction: `b3` — [HexWiki Minimaxing](https://www.hexwiki.net/index.php/Minimaxing).
- **Escaping a ladder too early.** In the 6x10 position of section 4, the immediate `c2` loses; the ladder must be pushed to `e2` first — [HexWiki Common mistakes](https://www.hexwiki.net/index.php/Common_mistakes).
- **Bad bridge intrusion that lifts your own ladder.** Same position: Red `e3` into the Blue `d4`–`f3` bridge; Blue answers `f2` (not `e4`), Red `e4`, Blue `e2`. The ladder has moved from the 2nd to the 3rd row and Red has no 3rd-row escape. "such a bridge intrusion removes the ladder one row further from the edge" — [HexWiki Common mistakes](https://www.hexwiki.net/index.php/Common_mistakes).
- **Intruding on the bolstered side of a bridge**, which gets the stone killed — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- **Blocking what is already connected** ("Don't defend the indefensible"), or intruding when a real block existed — [HexWiki Intrusion](https://www.hexwiki.net/index.php/Intrusion).
- **Over-pushing a ladder** instead of stopping at the fork point — [HexWiki Ladder escape fork](https://www.hexwiki.net/index.php/Ladder_escape_fork).
- **Trusting overlapping templates** (U-turn) — [HexWiki Template](https://www.hexwiki.net/index.php/Template).
- **Playing in dead or vulnerable cells** — [HexWiki Dead cell](https://www.hexwiki.net/index.php/Dead_cell).

### Inferences
- Each mistake pairs naturally with a "wrong / right" two-panel diagram using the positions already listed in sections 1, 4, 5 and 6.

### Gaps
- No quantitative data (frequency of these mistakes by rating) was found.
- Little Golem forum threads and YouTube tutorials were not consulted.
