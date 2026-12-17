/* Hex Dojo teaching content: lessons, drills and the coach card.
 * Every position is verified by verify.js during the build. Conventions: Red links top and bottom and moves first,
 * Blue links left and right; cells are column letter + row number; in fragments the bottom row is Red's edge row.
 * `wall` cells are not part of the diagram (not drawn, nobody can play there).
 * Sources are the HexWiki pages cited in source/research_notes/tactics_templates_ladders.md.
 */
const c = (...cells) => cells.map(x => `<span class="cellname">${x}</span>`).join(', ');
const R = '<span class="r">Red</span>', B = '<span class="b">Blue</span>';
const W4 = ['a1', 'b1', 'c1', 'd1', 'g1', 'a2', 'b2', 'a3']; // cells outside the 4th-row template IV1a (stone on e1)
const ZIG = { cols: 4, rows: 3, wall: ['a1', 'b1'], edges: { bottom: 'red' }, goal: { attacker: 'red', from: ['c1'] } };
const IV = { cols: 7, rows: 4, wall: W4, edges: { bottom: 'red' }, goal: { attacker: 'red', from: ['e1'] } };
const cut = `${R}'s stone is cut off from the edge`;
const through = `${R} connects by force`;

/* ------------------------------------------------------------------ lessons */
const lessons = [
  {
    id: 'L1', title: 'The bridge: two stones, one link',
    body: `<p>Two stones that do not touch but share <b>two empty neighbours</b> form a bridge. If the opponent takes one shared cell you take the other, so the link is as good as solid, and it covers ground twice as fast as stones placed side by side.</p><p>Each cell has six bridge partners. The one that matters is the one pointing at your edge.</p>`,
    takeaway: `Bridges are your default step. Solid chains cost a move per row; bridges cost a move per two rows.`,
    puzzle: {
      size: 5, red: ['c2'], blue: [], toMove: 'red', verify: 'rule', source: 'HexWiki: Bridge',
      prompt: `${R} has ${c('c2')}. Click the cell that bridges from c2 and gains the most ground toward the bottom edge.`,
      answer: ['b4'],
      also: { d3: `${c('d3')} is a true bridge with c2 (shared cells c3 and d2), but it only gains one row. The bridge that gains two rows is ${c('b4')}.`, a3: `${c('a3')} is a true bridge with c2 (shared cells b2 and b3), but it runs sideways. The bridge that gains two rows is ${c('b4')}.` },
      wrong: { c3: `${c('c3')} touches c2: solid, but it gains only one row per move. Look two rows down.`, b3: `${c('b3')} touches c2: solid, but it gains only one row per move. Look two rows down.`, c4: `${c('c4')} is two rows down but shares only one neighbour (c3) with c2, so ${B} cuts with one stone at c3.` },
      wrongDefault: `That cell does not share two empty neighbours with c2. A bridge partner is two steps away with exactly two cells in between.`,
      explain: `${c('c2')} and ${c('b4')} share ${c('b3')} and ${c('c3')}. Whichever one ${B} takes, ${R} takes the other.`,
      after: { links: [['c2', 'b4', 'red']], shade: { b3: 'yellow', c3: 'yellow' } },
      check: (H) => { const v = H.bridge('c2', 'b4'); return (v && v.slice().sort().join() === 'b3,c3' && !!H.bridge('c2', 'd3') && !!H.bridge('c2', 'a3') && !H.bridge('c2', 'c4')) || 'bridge geometry'; },
      checked: 'c2 and b4 share exactly b3 and c3'
    }
  },
  {
    id: 'L2', title: 'Answering an intrusion',
    body: `<p>A move into one of the two shared cells is called an <b>intrusion</b>. It cannot cut the bridge unless you ignore it: play the other shared cell and the link is solid.</p><p>First check which of your links the stone actually touches. A chain of bridges is only attacked in one place at a time.</p>`,
    takeaway: `One intrusion, one reply, in the same bridge. Everything outside that bridge can wait.`,
    puzzle: {
      size: 5, red: ['d1', 'c3', 'b5'], blue: ['c2', 'b2', 'e4'], toMove: 'red', verify: 'solve', source: 'HexWiki: Bridge, Intrusion', lastMove: 'c2',
      prompt: `${R}'s chain d1, c3, b5 crosses the board on two bridges. ${B} has just intruded at ${c('c2')}. Save the connection.`,
      answer: ['d2'], hint: 'd1 and c3 share c2 and d2.',
      links: [['d1', 'c3', 'red'], ['c3', 'b5', 'red']],
      explain: `${c('d2')} is the other shared cell of the d1 to c3 bridge. The lower bridge (c3 to b5, through b4 and c4) is untouched, so ${R} is connected top to bottom.`,
      failText: `${R}'s chain is cut`
    }
  },
  {
    id: 'L3', title: 'The ziggurat: third row is already home',
    body: `<p>A stone on the <b>third row</b> from its own edge is connected to that edge if the shaded 2-3-4 trapezoid below it is empty. This is the ziggurat.</p><p>It works because ${R} has two separate ways down: a step to the left, or a bridge to the right. One ${B} stone cannot spoil both.</p>`,
    takeaway: `If the ziggurat is empty, do not spend a move "making sure". Answer only when the opponent intrudes, and answer on the other side.`,
    puzzle: Object.assign({}, ZIG, {
      red: ['c1'], blue: ['b2'], toMove: 'red', verify: 'solve', source: 'HexWiki: Ziggurat', lastMove: 'b2',
      shade: { d1: 'yellow', c2: 'yellow', d2: 'yellow', a3: 'yellow', b3: 'yellow', c3: 'yellow', d3: 'yellow' },
      prompt: `The bottom row is ${R}'s edge. ${B} intrudes at ${c('b2')}. Keep the stone on c1 connected to the edge.`,
      answer: ['d2', 'c2'],
      explain: `${B} took the left route, so ${R} uses the right one. ${c('d2')} bridges back to c1 (through d1 and c2) and reaches the edge at c3 or d3. ${c('c2')} works too: it then has b3 and c3.`,
      failText: cut
    })
  },
  {
    id: 'L4', title: 'The fourth-row template',
    body: `<p>A lone stone on the <b>fourth row</b> is still connected if the wide region below it is free: it spans <b>seven cells</b> of the edge. ${R} has three ways down (left ziggurat, right ziggurat, straight down), and no single cell lies in all three.</p><p>Edge room needed by a lone stone: row 2 needs 2 cells, row 3 needs 4, row 4 needs 7, row 5 needs 10.</p>`,
    takeaway: `On a 7x7 board the fourth row is the limit of "safe". On 11x11, fourth-row stones own an edge while still facing the centre.`,
    puzzle: Object.assign({}, IV, {
      red: ['e1'], blue: ['e2'], toMove: 'red', verify: 'solve', source: 'HexWiki: Edge template IV1a', lastMove: 'e2',
      prompt: `The bottom row is ${R}'s edge. ${B} blocks straight underneath at ${c('e2')}. Show that the stone on e1 is still connected.`,
      answer: ['d2'],
      explain: `${c('d2')} touches e1 and now sits on the third row with a complete ziggurat beneath it (c2, d2 / b3, c3, d3 / a4 to d4). The mirror idea on the right also works.`,
      failText: cut
    })
  },
  {
    id: 'L5', title: 'Ladders and escapes',
    body: `<p>When a chain is stopped one row short of the edge, both sides are forced along the row: the attacker steps sideways, the defender blocks underneath. That is a <b>ladder</b>. The attacker gains nothing unless something waits ahead.</p><p>That something is a <b>ladder escape</b>: a stone of the attacker's colour, already connected to the edge, that the ladder runs into.</p>`,
    takeaway: `No escape, no push. Before you start a ladder, look along the row for your own stone. Before you defend one, look for theirs.`,
    puzzle: {
      cols: 7, rows: 3, edges: { bottom: 'red' }, red: ['a1', 'a2', 'g2'], blue: ['a3'], toMove: 'red', verify: 'solve', source: 'HexWiki: Ladder', goal: { attacker: 'red', from: ['a1'] },
      prompt: `The bottom row is ${R}'s edge. ${B} has blocked at a3, but ${R} has a stone waiting at ${c('g2')}. Start the ladder.`,
      answer: ['b2'],
      explain: `${R} pushes b2, c2, d2, e2 and ${B} must block underneath each time. At f2 the ladder touches g2, which owns two free edge cells (f3 and g3), so ${R} arrives.`,
      after: { marks: { b3: '2', c2: '3', c3: '4', d2: '5', d3: '6', e2: '7', e3: '8', f2: '9' } },
      failText: `${R} cannot reach the edge any more`
    }
  },
  {
    id: 'L6', title: 'The ladder escape fork',
    body: `<p>No escape ahead? Make one with a threat. A <b>ladder escape fork</b> is a single stone that is an escape for your ladder <i>and</i> threatens a second connection. The opponent has one move and two problems.</p><p>Here ${R}'s a-file chain is tied to the top and a second-row ladder has run along the bottom to c6. ${B}'s stone at g6 will stop the ladder if ${R} just keeps pushing.</p>`,
    takeaway: `Stop pushing at the moment a fork exists. Every push beyond it hands the defender another edge stone.`,
    puzzle: {
      size: 7, red: ['a2', 'a3', 'a4', 'a5', 'f2', 'g2', 'a6', 'b6', 'c6'], blue: ['b2', 'c3', 'e4', 'b5', 'd5', 'g6', 'a7', 'b7', 'c7'], toMove: 'red',
      verify: 'mcts', mcts: 150000, source: 'HexWiki: Ladder escape fork', lastMove: 'c7',
      prompt: `${R} has pushed the ladder to c6. Do not push again: find the fork.`,
      answer: ['e6'],
      wrong: { d6: `Pushing on fails: after d6 d7, e6 e7, f6 f7 the ladder runs into ${B}'s g6 and dies, and ${B} has a wall along the edge.` },
      wrongDefault: `That does not create two threats at once. Look one cell beyond the ladder's next step.`,
      explain: `${c('e6')} skips a cell. It threatens d6, which joins the ladder to a stone that already owns d7 and e7; and it threatens f4, which bridges up to g2 and the top. ${B} cannot stop both.`,
      after: { marks: { d6: 'A', f4: 'B' }, shade: { d6: 'yellow', f4: 'yellow' } }
    }
  },
  {
    id: 'L7', title: 'Block from a distance',
    body: `<p>The most common beginner mistake is blocking by leaning on the head of a chain. An adjacent block removes one step and the chain walks around it. A block at bridge distance is better but can be out-flanked.</p><p>The <b>classic block</b> sits one row further still, where the attacker's options overlap, so you have a reply whichever way the head turns. It needs room: it is an 11x11 weapon.</p>`,
    takeaway: `Never lean on the head of a chain. Block two to three rows ahead and keep your answer in hand.`,
    puzzle: {
      size: 11, red: ['h1', 'h2', 'h3', 'g4', 'g5', 'g6'], blue: [], toMove: 'blue', verify: 'source', source: 'HexWiki: Basic strategy guide (Glenn Rhoads)',
      prompt: `A teaching diagram: ${R}'s chain has reached ${c('g6')} and heads for the bottom. Place the classic block.`,
      answer: ['f9', 'e9'],
      wrong: { g7: `Adjacent block. ${R} steps round with f7; after e8, ${R} f8 keeps walking.`, f7: `Adjacent block. ${R} simply steps to g7 and is one row closer.`, f8: `Bridge distance: better, but ${R} turns the corner with h7 and you are left choosing between h8 and g9.` },
      wrongDefault: `Not the classic block. Find the cell a bridge below g6 (that is f8), then go one row further.`,
      explain: `From ${c('f9')} (or its neighbour ${c('e9')}) ${B} has an answer to everything: ${R} f8 is met by e9, h7 by h8, e7 by d8.`,
      after: { marks: { f8: 'x', g7: 'x' }, shade: { f8: 'grey', g7: 'grey' } },
      check: (H) => { const br = H.bridge('g6', 'f8'); return (!!br && H.adjacent('f8', 'f9') && H.adjacent('f8', 'e9') && H.adjacent('g6', 'g7')) || 'geometry'; },
      checked: 'f8 is the bridge cell below g6; f9 and e9 are the two cells below f8'
    }
  },
  {
    id: 'L8', title: 'The weakest link: one cell for both sides',
    body: `<p>There are no draws in Hex, so completing your connection blocks theirs and blocking theirs completes yours. A position is only as good as its <b>weakest link</b>.</p><p>Each move should repair your weakest link or attack theirs. When one cell does both, that is the move. Proverb: your opponent's key point is also yours.</p>`,
    takeaway: `Stuck for a move? Ask where the opponent most wants to play, and look hard at that cell.`,
    puzzle: {
      size: 11, red: ['h2', 'g4', 'e8', 'd10'], blue: ['b5', 'h5', 'c6', 'i6'], toMove: 'red', verify: 'source', source: 'HexWiki: Basic strategy guide',
      links: [['h2', 'g4', 'red'], ['e8', 'd10', 'red'], ['b5', 'c6', 'blue'], ['h5', 'i6', 'blue']],
      prompt: `Both sides have two bridges and a gap in the middle. Find the cell both sides need.`,
      answer: ['f6'],
      wrongDefault: `That helps one link but leaves the gap between your two groups open. Which single cell bridges to both g4 and e8?`,
      explain: `${c('f6')} bridges to g4 and to e8, joining ${R}'s groups into one chain of bridges. If ${B} played there instead it would cut that and bridge to h5. The source rates it a forced win for whoever takes it.`,
      after: { links: [['g4', 'f6', 'red'], ['f6', 'e8', 'red']] },
      check: (H) => (H.emptyBridge('f6', 'g4') && H.emptyBridge('f6', 'e8') && H.emptyBridge('h2', 'g4') && H.emptyBridge('e8', 'd10') && H.emptyBridge('b5', 'c6') && H.emptyBridge('h5', 'i6') && H.emptyBridge('f6', 'h5')) || 'bridges',
      checked: 'f6 forms empty bridges with g4, e8 and (for Blue) h5'
    }
  },
  {
    id: 'L9', title: 'Minimaxing: the reply that also builds',
    body: `<p>When you must answer an intrusion, there are usually several replies that keep the link. <b>Minimaxing</b> means: do the minimum needed toward the edge you are already tied to, and get the maximum toward the other side.</p><p>Beginners reconnect in the most direct way. Strong players reconnect with the stone furthest from their own edge.</p>`,
    takeaway: `Of all replies that keep the connection, choose the one that faces the centre. Use this when answering; with a free move, prefer plain efficiency.`,
    puzzle: {
      cols: 5, rows: 5, edges: { bottom: 'red', left: 'blue' }, red: ['c3'], blue: ['d4'], toMove: 'red', verify: 'source', source: 'HexWiki: Minimaxing', lastMove: 'd4', goal: { attacker: 'red', from: ['c3'] },
      prompt: `A corner of the board: bottom is ${R}'s edge. c3 was connected to it; ${B} intrudes at ${c('d4')}. Three replies keep the link. Click the best one.`,
      answer: ['b3'],
      wrong: { b5: `${c('b5')} keeps the link but it is the weakest reply: it sits on your own edge, and it hands ${B} a free second-row ladder escape at b4.`, b4: `${c('b4')} keeps the link and is better than b5, but one cell is better still: it is just as connected and stands a row higher.` },
      wrongDefault: `Look for a reply on the far side of c3 from the intrusion that still reaches the edge.`,
      explain: `${c('b3')} is still connected to the edge (c3 and b3 side by side on the third row form a two-stone edge template) and it adds strength toward the top, where the rest of the game will be decided.`,
      after: { marks: { b4: '2nd', b5: '3rd' } },
      check: (H, memo, posKey) => { const t = memo(posKey(H.pos, 'table'), () => { const r = H.Solver.moveTable(H.pos, 4e7); return { value: r.value, win: r.win, refute: r.refute, nodes: r.nodes }; }); return ['b3', 'b4', 'b5'].every(x => t.win.includes(x)) || 'solver: not all three replies keep the link'; },
      checked: 'exhaustive search confirms b3, b4 and b5 all keep c3 connected; the ranking is the source\'s'
    }
  },
  {
    id: 'L10', title: 'The swap decision',
    body: `<p>Without a swap rule the first player has a winning advantage, so many games let the second player <b>swap</b> after move one. The opener must then pick a move worth about 50%.</p><p>Rule of thumb for the second player: <b>swap anything near the centre</b>; decline moves on the opener's own first row (outside the obtuse corner); and never swap a1 or b1, which are known to lose.</p>`,
    takeaway: `As opener with swap: play modestly near an edge (c2 and a3 are popular on 11x11). Without swap: take the centre.`,
    puzzle: {
      size: 11, red: ['f6'], blue: [], toMove: 'blue', verify: 'source', source: 'HexWiki: Swap rule', lastMove: 'f6',
      prompt: `Swap rule on. ${R} opens in the exact centre, ${c('f6')}. What do you do?`,
      choices: [
        { label: 'Swap', correct: true, why: `Right. The centre is the strongest opening on the board; with the swap you take it for yourself.` },
        { label: 'Decline and play a move', correct: false, why: `The centre is the strongest first move there is. Declining leaves ${R} with a winning advantage.` }
      ],
      explain: ''
    }
  }
];

/* ------------------------------------------------------------------ drills */
const T1 = '1 Links', T2 = '2 Edge templates', T3 = '3 Ladders', T4 = '4 Blocks and key points', T5 = '5 Openings and swap', T6 = '6 Exam: only move';
const drills = [
  // ---- tier 1
  {
    id: 'D-bridge-make', tier: T1, title: 'Step with a bridge', size: 5, red: ['d2'], blue: ['b3'], toMove: 'red', verify: 'rule', source: 'HexWiki: Bridge',
    prompt: `Extend from ${c('d2')} with the bridge that gains two rows toward the bottom.`,
    answer: ['c4'],
    also: { e3: `${c('e3')} is a bridge with d2 but gains only one row; the two-row bridge is ${c('c4')}.` },
    wrong: { d3: `Adjacent: solid but slow.`, c3: `Adjacent: solid but slow.`, d4: `${c('d4')} shares only d3 with d2, so one ${B} stone cuts it.` },
    wrongDefault: `Not a bridge partner of d2. Two steps away, two shared empty cells.`,
    explain: `${c('d2')} and ${c('c4')} share c3 and d3, both empty.`,
    after: { links: [['d2', 'c4', 'red']], shade: { c3: 'yellow', d3: 'yellow' } },
    check: (H) => (H.emptyBridge('d2', 'c4') && H.emptyBridge('d2', 'e3') && !H.bridge('d2', 'd4')) || 'geometry', checked: 'd2 and c4 share exactly c3 and d3, both empty'
  },
  {
    id: 'D-bridge-low', tier: T1, title: 'Which bridge is under attack?', size: 5, red: ['d1', 'c3', 'b5'], blue: ['b4', 'd4', 'a2'], toMove: 'red', verify: 'solve', source: 'HexWiki: Bridge', lastMove: 'b4',
    prompt: `${B} has just played ${c('b4')}. Keep the chain d1, c3, b5 connected.`, answer: ['c4'], hint: 'c3 and b5 share b4 and c4.',
    links: [['d1', 'c3', 'red'], ['c3', 'b5', 'red']],
    explain: `b4 is inside the lower bridge (c3 to b5), so the reply is its twin ${c('c4')}. The upper bridge still has both c2 and d2.`, failText: `${R}'s chain is cut`
  },
  {
    id: 'D-exam-intrusion', tier: T1, title: 'Three links, one is hit', size: 5, red: ['d1', 'b2', 'c3', 'b5'], blue: ['c2', 'd2', 'a5', 'c5'], toMove: 'red', verify: 'solve', unique: true, source: 'generated position, solved',
    prompt: `${R}'s stones b2, c3 and b5 are linked loosely. Which link has ${B} hit? Repair it.`, answer: ['b3'],
    explain: `b2 and c3 were a bridge through c2 and b3; ${B} holds c2, so ${c('b3')} is forced. After it, b2 reaches the top through b1 or c1, and c3 reaches b5 through b4 or c4: two untouched pairs.`, failText: `${R} loses the race`
  },
  {
    id: 'D-edge-two', tier: T1, title: 'Second row: the last link', size: 4, red: ['c1', 'b3'], blue: ['b4', 'd3'], toMove: 'red', verify: 'solve', source: 'HexWiki: Edge template II', lastMove: 'b4',
    prompt: `${R}'s b3 stood on the second row with two free edge cells. ${B} takes one at ${c('b4')}. Finish the job.`, answer: ['a4'],
    explain: `A second-row stone owns the two edge cells below it. ${B} took b4, so ${R} takes ${c('a4')}; the c1 to b3 bridge (b2, c2) is intact.`, failText: `${R} is cut off`
  },
  {
    id: 'D-uturn', tier: T1, title: 'The U-turn: overlapping bridges', cols: 5, rows: 5, edges: {}, red: ['c2', 'd3', 'b4'], blue: ['b3'], toMove: 'blue', verify: 'rule', source: 'HexWiki: Template',
    links: [['c2', 'd3', 'red'], ['d3', 'b4', 'red']],
    prompt: `${R} believes c2, d3 and b4 are linked by two bridges. Click the one cell that both bridges need.`, answer: ['c3'],
    wrong: { d2: `d2 belongs only to the c2 to d3 bridge; ${R} answers c3 and both links hold.`, c4: `c4 belongs only to the d3 to b4 bridge; ${R} answers c3 and both links hold.` },
    wrongDefault: `That cell is in neither bridge.`,
    explain: `c2 to d3 needs c3 or d2; d3 to b4 needs c3 or c4. ${B} at ${c('c3')} attacks both, and ${R} can repair only one. A set of links is safe only if no single cell lies in all of them.`,
    check: (H) => { const a = H.bridge('c2', 'd3'), b = H.bridge('d3', 'b4'); const both = a.filter(x => b.includes(x)); return (both.length === 1 && both[0] === 'c3') || 'overlap is ' + both; }, checked: 'the two bridge carriers intersect in exactly c3'
  },
  {
    id: 'D-overlap', tier: T1, title: 'Three threats, one cut', cols: 5, rows: 4, edges: {}, red: ['d1', 'b4', 'c4'], blue: ['b2', 'e2'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Multiple threat',
    goal: { attacker: 'red', from: ['d1'], to: ['b4', 'c4'] },
    prompt: `${R} wants to join d1 to the pair b4, c4 and has three ways to do it (c2, d2 or c3). Find the one cell that stops all three.`, answer: ['c3'],
    explain: `All three routes pass through ${c('c3')}. Count the opponent's threats, then look for the cell they share: that is where a block can exist.`, failText: through
  },
  {
    id: 'D-bolster', tier: T1, title: 'Intrude on the right side', size: 5, red: ['c2', 'b4'], blue: ['a3'], toMove: 'blue', verify: 'source', source: 'HexWiki: Dead cell, Intrusion',
    links: [['c2', 'b4', 'red']],
    prompt: `${B} wants to intrude into the bridge c2 to b4. One of the two cells gets the stone killed. Click the correct intrusion.`, answer: ['c3'],
    wrong: { b3: `${R} answers c3 and your b3 stone is dead: it can never be part of a useful ${B} path. Intrude on the other side.` },
    wrongDefault: `That is not one of the bridge's two cells (b3 and c3).`,
    explain: `${c('c3')} forces ${R} to b3 and leaves your stone facing the open board. The source calls b3 "vulnerable": ${R}'s reply at c3 kills it.`,
    check: (H) => { const v = H.bridge('c2', 'b4'); return (v && v.slice().sort().join() === 'b3,c3' && H.adjacent('a3', 'b3')) || 'geometry'; }, checked: 'b3 and c3 are the bridge cells; the ranking is the source\'s'
  },
  // ---- tier 2
  Object.assign({}, ZIG, { id: 'D-zig-c2', tier: T2, title: 'Ziggurat: hit in the middle', red: ['c1'], blue: ['c2'], toMove: 'red', verify: 'solve', source: 'HexWiki: Ziggurat', lastMove: 'c2',
    prompt: `Bottom row is ${R}'s edge. ${B} intrudes at ${c('c2')}. Keep c1 connected.`, answer: ['b2'],
    explain: `${c('b2')} touches c1 and has two free edge cells below it (a3 and b3). Going round the other side with d1 or d2 works as well.`, failText: cut }),
  Object.assign({}, ZIG, { id: 'D-zig-b3', tier: T2, title: 'Ziggurat: hit on the edge', red: ['c1'], blue: ['b3'], toMove: 'red', verify: 'solve', source: 'HexWiki: Ziggurat', lastMove: 'b3',
    prompt: `Bottom row is ${R}'s edge. ${B} intrudes at ${c('b3')}. Keep c1 connected.`, answer: ['d2'],
    explain: `The right-hand route is untouched: ${c('d2')} bridges back to c1 (d1, c2) and owns c3 and d3 below.`, failText: cut }),
  Object.assign({}, ZIG, { id: 'D-zig-broken-a3', tier: T2, title: 'A damaged ziggurat', red: ['c1'], blue: ['a3'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Ziggurat (carrier)',
    prompt: `${B} already holds a3 inside the ziggurat, and it is ${B}'s move. One cell now cuts c1 from the edge. Find it.`, answer: ['c2'],
    explain: `With a3 gone the left route (b2) needs b3 alone. ${c('c2')} breaks the bridge to d2 and leaves every ${R} route one cell short: b2 is met by b3, d1 by d2. A template needs its whole carrier.`, failText: through }),
  Object.assign({}, ZIG, { id: 'D-zig-broken-d3', tier: T2, title: 'A damaged ziggurat, other side', red: ['c1'], blue: ['d3'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Ziggurat (carrier)',
    prompt: `${B} holds d3 inside the ziggurat and is to move. Find the only cell that cuts c1 from the edge.`, answer: ['b3'],
    explain: `After ${c('b3')} the left route needs a3 alone and the right route needs c3 alone: two single threats, and ${B} answers each in turn.`, failText: through }),
  Object.assign({}, IV, { id: 'D-iv-d2', tier: T2, title: 'Fourth row: the side step is taken', red: ['e1'], blue: ['d2'], toMove: 'red', verify: 'solve', source: 'HexWiki: Edge template IV1a', lastMove: 'd2',
    prompt: `Bottom row is ${R}'s edge. ${B} takes ${c('d2')}. Keep the fourth-row stone e1 connected.`, answer: ['f2', 'e2'],
    explain: `Two of the three routes remain. ${c('f2')} bridges to e1 (f1, e2) and stands on a ziggurat to the right; ${c('e2')} goes straight down into the wider third-row template.`, failText: cut }),
  Object.assign({}, IV, { id: 'D-iv-d3', tier: T2, title: 'Fourth row: a deeper intrusion', red: ['e1'], blue: ['d3'], toMove: 'red', verify: 'solve', source: 'HexWiki: Edge template IV1a', lastMove: 'd3',
    prompt: `Bottom row is ${R}'s edge. ${B} intrudes at ${c('d3')}. Keep e1 connected.`, answer: ['f2'],
    explain: `${c('f2')} moves away from the intruder: it bridges to e1 and its own ziggurat (f2, g2 / e3, f3, g3 / d4 to g4) does not contain d3.`, failText: cut }),
  Object.assign({}, IV, { id: 'D-iv-broken-c2', tier: T2, title: 'Fourth row: a damaged template (1)', red: ['e1'], blue: ['c2'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Edge template IV1a',
    prompt: `${B} already holds c2 on the rim of the template and is to move. Find the only cell that cuts e1 from the edge.`, answer: ['e2'],
    explain: `c2 has spoiled the left ziggurat. ${c('e2')} takes the straight-down route and half of the bridge to f2 at once, so the right-hand route fails too.`, failText: through }),
  Object.assign({}, IV, { id: 'D-iv-broken-g3', tier: T2, title: 'Fourth row: a damaged template (2)', red: ['e1'], blue: ['g3'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Edge template IV1a',
    prompt: `${B} holds g3 inside the template and is to move. Find the only cell that cuts e1 from the edge.`, answer: ['d3'],
    explain: `g3 has spoiled the right ziggurat. ${c('d3')} sits where the left ziggurat and the straight-down route overlap. Block where the remaining threats share a cell.`, failText: through }),
  {
    id: 'D-zig-intrude', tier: T2, title: 'The useful intrusion', cols: 6, rows: 4, edges: { bottom: 'red', right: 'blue' }, red: ['c2'], blue: ['a3'], toMove: 'blue', verify: 'source', source: 'HexWiki: Intrusion',
    shade: { d2: 'yellow', b3: 'yellow', c3: 'yellow', d3: 'yellow', a4: 'yellow', b4: 'yellow', c4: 'yellow', d4: 'yellow' },
    prompt: `${R}'s c2 has a ziggurat (shaded) and cannot be cut. ${B} can still gain something by intruding. Which intrusion gains the most? The right side is ${B}'s edge.`, answer: ['d3'],
    wrong: { b4: `After b4, ${R} d3; then d2 is met by c3. ${B} ends with at most a second-row ladder escape. One intrusion earns more.`, d2: `${R} answers d3 and forms another edge template; ${B} gets only a second-row escape.`, d4: `${R} answers e2 and captures the whole corner. ${B} gets nothing.`, c3: `${R} answers e2 and captures the whole corner. ${B} gets nothing.` },
    wrongDefault: `Choose a cell inside the shaded template.`,
    explain: `${c('d3')} is on the outside of the template, facing ${B}'s own edge. ${R} must answer b4, and the d3 stone remains as a third-row ladder escape. Intrude on the outside, not in the centre.`,
    check: (H) => ['d2', 'b3', 'c3', 'd3', 'a4', 'b4', 'c4', 'd4'].every(x => H.at(x) === 0) || 'carrier not empty', checked: 'carrier cells empty; the ranking of intrusions is the source\'s'
  },
  // ---- tier 3
  {
    id: 'D-ladder-run', tier: T3, title: 'Run to the escape', cols: 6, rows: 3, edges: { bottom: 'red' }, red: ['a1', 'a2', 'b2', 'f2'], blue: ['a3', 'b3'], toMove: 'red', verify: 'solve', source: 'HexWiki: Ladder', goal: { attacker: 'red', from: ['a1'] }, lastMove: 'b3',
    prompt: `A second-row ladder is under way and ${R} has a stone at f2. Continue correctly.`, answer: ['c2'],
    explain: `Keep pushing: ${c('c2')}, then d2, and the ladder meets f2, which owns e3 and f3. With an escape ahead every push is forcing.`, failText: `${R} cannot reach the edge any more`
  },
  {
    id: 'D-ladder-push', tier: T3, title: 'Defending a second-row ladder', cols: 7, rows: 4, edges: { bottom: 'red' }, red: ['d1', 'd2', 'd3', 'e3'], blue: ['c2', 'e2', 'c4', 'd4'], toMove: 'blue', verify: 'solve', unique: true, source: 'HexWiki: Ladder handling', goal: { attacker: 'red', from: ['d1'] }, lastMove: 'e3',
    prompt: `${R} pushes the ladder with ${c('e3')}. There is no ${R} stone ahead. What must ${B} play?`, answer: ['e4'],
    explain: `Against a second-row ladder the defender's only option is to push: block directly underneath at ${c('e4')}. Anything else lets ${R} drop to the edge.`, failText: through
  },
  {
    id: 'D-ladder-none', tier: T3, title: 'No escape ahead', cols: 6, rows: 3, edges: { bottom: 'red' }, red: ['a1', 'a2'], blue: ['a3'], toMove: 'red', verify: 'solve-value', expect: { winner: 'blue', win: [] }, source: 'HexWiki: Ladder', goal: { attacker: 'red', from: ['a1'] },
    prompt: `${R} could start a second-row ladder with b2. There is no ${R} stone anywhere along the row. Should ${R} push it now?`,
    choices: [
      { label: 'Push the ladder', correct: false, why: `Every push is answered underneath, and exhaustive search of this fragment confirms ${R} never arrives. All ${R} gets is a row of ${B} stones along the edge.` },
      { label: 'Leave it and create an escape first', correct: true, why: `Right. In this fragment no ${R} move reaches the edge by force (checked by exhaustive search). The ladder stays available; play an escape or a fork elsewhere first, then push.` }
    ], explain: ''
  },
  {
    id: 'D-ladder-9', tier: T3, title: 'A ladder across a 9x9 board', size: 9, red: ['e3', 'd4', 'd5', 'c6', 'c7', 'h8'], blue: ['b8', 'b9', 'd7', 'e6', 'f6'], toMove: 'red', verify: 'source', source: 'HexWiki: Ladder escape',
    line: ['c8', 'c9', 'd8', 'd9', 'e8', 'e9', 'f8', 'f9', 'g8'],
    prompt: `${R}'s chain has come down to c7 and h8 is waiting on the second row. Start the winning ladder.`, answer: ['c8'],
    wrongDefault: `Use the escape: step onto the second row next to your chain and let the ladder run toward h8.`,
    explain: `${c('c8')}, then c9 d8 d9 e8 e9 f8 f9 and g8 joins h8, which reaches the edge at g9 or h9. The escape stone was the whole point.`,
    after: { marks: { c9: '2', d8: '3', d9: '4', e8: '5', e9: '6', f8: '7', f9: '8', g8: '9' } },
    check: (H) => (H.adjacent('c7', 'c8') && H.adjacent('g8', 'h8') && H.at('g9') === 0 && H.at('h9') === 0) || 'geometry', checked: 'the cited line is legal, g8 touches h8, and h8 has both edge cells free'
  },
  {
    id: 'D-toms', tier: T3, title: "Tom's move", cols: 7, rows: 5, wall: ['a1', 'a2', 'b1', 'f1', 'g1', 'g2'], edges: { bottom: 'red' }, red: ['b2', 'a3', 'a4'], blue: ['b3', 'a5'], toMove: 'red', verify: 'solve-answer', source: "HexWiki: Tom's move", goal: { attacker: 'red', from: ['b2'] },
    prompt: `${R} has stones on the fourth row (b2, tied to the top) and the second row (a3, a4), with no escape anywhere. One quiet move connects anyway. Find Tom's move.`, answer: ['d3'],
    wrongDefault: `Not Tom's move. It is a stone on the third row, placed ahead of both ladders. (Other moves were not classified by the search; this drill is about the named shape.)`,
    explain: `${c('d3')} threatens c2 to extend the fourth-row stone, and it backs up the second-row ladder (b4, b5, c4, c5, then e4). ${B}'s only real try is c4, met by b4, b5 and e2. Exhaustive search of this fragment confirms ${R} is connected after d3 whatever ${B} does.`
  },
  // ---- tier 4
  {
    id: 'D-classic-block', tier: T4, title: 'Classic block, other direction', size: 11, red: ['d11', 'd10', 'd9', 'e8', 'e7', 'e6'], blue: [], toMove: 'blue', verify: 'source', source: 'HexWiki: Basic strategy guide (position rotated 180 degrees)',
    prompt: `A teaching diagram: ${R}'s chain climbs from the bottom and its head is ${c('e6')}. Place the classic block.`, answer: ['f3', 'g3'],
    wrong: { e5: `Adjacent block: ${R} steps round with f5 and keeps walking.`, f5: `Adjacent block: ${R} steps to e5 and is a row closer.`, f4: `Bridge distance: better, but ${R} turns the corner with d5.` },
    wrongDefault: `Not the classic block. Find the bridge cell above e6 (f4) and go one row further.`,
    explain: `${c('f3')} or ${c('g3')}: one row beyond the bridge cell f4, where ${R}'s ways forward overlap. You keep a reply against each of them.`,
    check: (H) => (!!H.bridge('e6', 'f4') && H.adjacent('f4', 'f3') && H.adjacent('f4', 'g3') && H.adjacent('e6', 'e5')) || 'geometry', checked: 'f4 is the bridge cell above e6; f3 and g3 are the two cells above f4'
  },
  {
    id: 'D-key-cell', tier: T4, title: 'Their key point is yours', size: 11, red: ['e2', 'f3', 'e8', 'f9'], blue: ['b8', 'd7', 'h5', 'j4'], toMove: 'blue', verify: 'source', source: 'HexWiki: Basic strategy guide (position mirrored, colours exchanged)',
    links: [['b8', 'd7', 'blue'], ['h5', 'j4', 'blue'], ['e2', 'f3', 'red'], ['e8', 'f9', 'red']],
    prompt: `Each side has two bridges and a hole in the middle. Find the cell both sides need.`, answer: ['f6'],
    wrongDefault: `That leaves the gap between d7 and h5 open. Which single cell bridges to both?`,
    explain: `${c('f6')} bridges to d7 and to h5, joining ${B}'s groups. For ${R} the same cell would bridge toward e8. The cell both sides want is the move.`,
    after: { links: [['d7', 'f6', 'blue'], ['f6', 'h5', 'blue']] },
    check: (H) => (H.emptyBridge('f6', 'd7') && H.emptyBridge('f6', 'h5') && H.emptyBridge('b8', 'd7') && H.emptyBridge('h5', 'j4') && H.emptyBridge('f6', 'e8')) || 'bridges', checked: 'f6 forms empty bridges with d7, h5 and (for Red) e8'
  },
  {
    id: 'D-forcing-5', tier: T4, title: 'Break a template with a forcing move', size: 5, red: ['a5', 'a4', 'b3', 'd5'], blue: ['a3', 'b2', 'c1', 'c3'], toMove: 'red', verify: 'solve', unique: true, source: 'HexWiki: Forcing move',
    prompt: `${B}'s c3 has a ziggurat to the right edge, so a plain block fails. Find the move that intrudes and threatens something else at the same time.`, answer: ['d2'],
    explain: `${c('d2')} intrudes into the ziggurat and also threatens c2, which would cut ${B}'s chain. ${B} must answer c2, and then ${R} gets a second move in the template at e3. Forcing moves are the only way to defeat a template.`, failText: `${B} connects by force`
  },
  {
    id: 'D-two-threats', tier: T4, title: 'One block for two threats', size: 5, red: ['d2', 'c3', 'b4', 'c4'], blue: ['d4', 'a5', 'b5'], toMove: 'blue', verify: 'solve', unique: true, source: 'generated position, solved',
    prompt: `${R} is tied to the top (d2 owns d1 and e1) and has two ways to reach the bottom. Find the only move that holds.`, answer: ['c5'],
    explain: `${R} threatens c5 directly, and also e3 followed by e4. ${c('c5')} stops the first and leaves e3 answerable at e4. Every other move loses to one of the two threats.`, failText: `${R} connects by force`
  },
  {
    id: 'D-key-5', tier: T4, title: 'The cell both sides need', size: 5, red: ['e1', 'a2', 'b3', 'c3', 'e3', 'a5'], blue: ['b1', 'b2', 'c2', 'e2', 'd3'], toMove: 'blue', verify: 'solve', unique: true, source: 'generated position, solved',
    prompt: `Both sides are one move from a won position. Find it for ${B}.`, answer: ['d2'],
    explain: `${c('d2')} joins c2 to e2 on the right edge, and the left end is safe because b1 and b2 reach the edge through a1 or a3. If ${R} played d2 instead, it would join c3 to the top. Offence and defence are the same move.`, failText: `${R} connects by force`
  },
  // ---- tier 5
  {
    id: 'D-open-4', tier: T5, title: 'Winning first moves on 4x4', size: 4, red: [], blue: [], toMove: 'red', verify: 'solve', source: 'solved board (4 of 16 openings win)',
    prompt: `No swap rule. Only four of the sixteen first moves win on a 4x4 board. Click one of them.`, answer: ['c2', 'b3'],
    explain: `The winning openings are d1, c2, b3 and a4: exactly the <b>short diagonal</b>, the line between the two obtuse corners. On every solved board size (up to 9x9) the short diagonal holds a winning first move.`,
    after: { shade: { d1: 'green', c2: 'green', b3: 'green', a4: 'green' } }, failText: `${B} wins with correct play`
  },
  {
    id: 'D-swap-4a', tier: T5, title: 'Swap or not? (4x4, b2)', size: 4, red: ['b2'], blue: [], toMove: 'blue', verify: 'solve-value', expect: { winner: 'blue' }, source: 'solved board', lastMove: 'b2',
    prompt: `Swap rule on, 4x4 board. ${R} opens at ${c('b2')}, which looks central. Swap?`,
    choices: [
      { label: 'Swap', correct: false, why: `b2 looks central but it is off the short diagonal, and on 4x4 it is a losing opening. Swapping would give you the losing side.` },
      { label: 'Decline and play on', correct: true, why: `Right. Exhaustive search shows b2 loses on 4x4: only d1, c2, b3 and a4 win. On small boards the swap decision is exact, so learn the map for your board size.` }
    ], explain: ''
  },
  {
    id: 'D-swap-4b', tier: T5, title: 'Swap or not? (4x4, c2)', size: 4, red: ['c2'], blue: [], toMove: 'blue', verify: 'solve-value', expect: { winner: 'red' }, source: 'solved board', lastMove: 'c2',
    prompt: `Swap rule on, 4x4 board. ${R} opens at ${c('c2')}. Swap?`,
    choices: [
      { label: 'Swap', correct: true, why: `Right. c2 is on the short diagonal and wins on 4x4 (exhaustive search), so you take it.` },
      { label: 'Decline and play on', correct: false, why: `c2 is on the short diagonal and is a winning opening on 4x4. Declining leaves you lost against correct play.` }
    ], explain: ''
  },
  {
    id: 'D-swap-5', tier: T5, title: 'Swap or not? (5x5 centre)', size: 5, red: ['c3'], blue: [], toMove: 'blue', verify: 'source', source: 'HexWiki: Ziggurat', lastMove: 'c3',
    check: (H) => { const up = ['b1', 'c1', 'd1', 'e1', 'b2', 'c2', 'd2', 'b3'], down = ['d3', 'b4', 'c4', 'd4', 'a5', 'b5', 'c5', 'd5']; return (up.concat(down).every(x => H.at(x) === 0) && !up.some(x => down.includes(x))) || 'ziggurats overlap'; }, checked: 'the two ziggurat carriers (up and down from c3) are empty and share no cell',
    prompt: `Swap rule on, 5x5 board. ${R} opens in the centre at ${c('c3')}. Swap?`,
    choices: [
      { label: 'Swap', correct: true, why: `Right. c3 is connected to the top by one ziggurat and to the bottom by another, and the two share no cell. The centre wins on 5x5.` },
      { label: 'Decline and play on', correct: false, why: `The 5x5 centre is a proven win: a ziggurat up and a ziggurat down that share no cell.` }
    ], explain: ''
  },
  {
    id: 'D-swap-11', tier: T5, title: 'Swap or not? (11x11, a1)', size: 11, red: ['a1'], blue: [], toMove: 'blue', verify: 'source', source: 'HexWiki: Swap rule', lastMove: 'a1',
    prompt: `Swap rule on, 11x11 board. ${R} opens in the acute corner at ${c('a1')}. Swap?`,
    choices: [
      { label: 'Swap', correct: false, why: `a1 (like b1) is provably a losing opening. Never swap it.` },
      { label: 'Decline and play on', correct: true, why: `Right. a1 and b1 are provably losing first moves, so you leave ${R} with it and take the centre yourself.` }
    ], explain: ''
  },
  // ---- tier 6: positions from bot games on 5x5 in which exactly one move wins (exhaustive search)
  {
    id: 'X-step-bridge', tier: T6, title: 'Step and bridge in one', size: 5, red: ['d1', 'd2', 'b5'], blue: ['e1', 'c2', 'd3'], toMove: 'red', verify: 'solve', unique: true, source: 'generated position, solved', lastMove: 'd3',
    prompt: `${B} has blocked under d2. Exactly one move wins for ${R}.`, answer: ['c3'],
    explain: `${c('c3')} touches d2 and at the same time bridges to b5 through b4 and c4. One stone, two links: nothing is left for ${B} to cut.`, failText: `${R} can no longer get through`,
    after: { links: [['c3', 'b5', 'red']] }
  },
  {
    id: 'X-join', tier: T6, title: 'Join the groups', size: 5, red: ['c1', 'c2', 'e2', 'd4'], blue: ['e1', 'a2', 'b3', 'c3'], toMove: 'red', verify: 'solve', unique: true, source: 'generated position, solved',
    prompt: `${R} has a group at the top (c1, c2) and loose stones at e2 and d4. Exactly one move wins.`, answer: ['d2'],
    explain: `${c('d2')} joins the top group to e2, and e2 bridges to d4 (through d3 and e3), which owns c5 and d5 on the edge. If ${B} took d2 instead, e2 would be cut from the top. Their key point is yours.`, failText: `${R} can no longer get through`
  },
  {
    id: 'X-blue-join', tier: T6, title: 'Finish with a two-way edge', size: 5, red: ['d2', 'b3', 'd3', 'a5', 'b5'], blue: ['c1', 'a4', 'b4', 'd4'], toMove: 'blue', verify: 'solve', unique: true, source: 'generated position, solved',
    prompt: `${B} has a4, b4 on the left and d4 on the right. Exactly one move wins.`, answer: ['c4'],
    explain: `${c('c4')} joins a4, b4 and d4 into one chain, and d4 reaches the right edge through e3 or e4: a second-row finish that cannot be stopped.`, failText: `${R} connects by force`
  },
  {
    id: 'X-both-ends', tier: T6, title: 'Trust the ends, fix the middle', size: 5, red: ['c2', 'b4', 'e5'], blue: ['d2', 'a3', 'c3'], toMove: 'red', verify: 'solve', unique: true, source: 'generated position, solved', lastMove: 'c3',
    prompt: `${R}'s c2 and b4 each stand on the second row from an edge. ${B} has just played c3. Exactly one move wins.`, answer: ['b3'],
    explain: `c2 owns c1 and d1 at the top; b4 owns a5 and b5 at the bottom. Those ends need no help. The middle bridge (b3, c3) was hit, so ${c('b3')} is the move.`, failText: `${R} can no longer get through`
  }
];

/* ------------------------------------------------------------------ coach card */
const coach = {
  seven: [
    ['Is anything forced? Did the last move threaten a link I cannot afford to lose, or can I ignore it?', 'Strong connections; playing elsewhere'],
    ['Where is my weakest link, and where is theirs? Is there one cell that serves both?', 'Weakest link; key point'],
    ['Which ladders exist or are coming, and who owns the escape on each edge?', 'Ladder escapes'],
    ['What are my candidates: their key point, a distant block on their hardest crossing, a bridge extension, a two-purpose move?', 'Blocking; multiple threats'],
    ['Does the candidate keep the initiative? If it is an intrusion, what does the stone gain?', 'Initiative; intrusion'],
    ['What is their best reply, especially a minimaxing reply, and how do the links grade afterwards?', 'Minimaxing; counting links'],
    ['If nothing is urgent, which big point away from my own edge is still open?', 'Stay off your own edge']
  ],
  sheet: [
    ['Before the game', ['Swap rule off: open in the centre.', 'Swap rule on: open modestly near an edge; as second player swap anything central.', 'Never swap a1 or b1.', 'Small board: templates and exact reading. Large board: corners and efficiency.']],
    ['Every move', ['Anything forced?', 'My weakest link, their weakest link (often the same cell).', 'Ladders: who owns the escape on each edge?', 'Does my move keep the initiative?']],
    ['Building', ['Bridges, not solid chains.', 'Edge templates: row 2, row 3 (ziggurat), row 4.', 'Stay off my own edge; solid moves only once ahead.', 'Minimax when answering an intrusion.']],
    ['Stopping', ['Never lean on the head of a chain.', 'Block at a distance, where their options overlap.', 'Never block what is already connected.', 'A template falls only to a forcing move.']],
    ['Ladders', ['No escape: do not push.', 'Place escapes early; quiet edge stones are escapes in waiting.', 'Fork = escape + second threat.', 'Second-row ladder: the defender can only push.']],
    ['Initiative', ['Two purposes per move.', 'Intrude only for territory or an escape, and on the outside.', 'Leave either-or choices open.', 'When in doubt, play elsewhere.']],
    ['Attitude', ['Offence = defence; their key point is mine.', 'Stones are for trading: no attachment.', 'Do not defend the indefensible.', 'Early: patterns. Late: exact reading.']]
  ],
  minis: [
    { size: 4, red: ['b2', 'c3'], blue: [], shade: { c2: 'yellow', b3: 'yellow' }, links: [['b2', 'c3', 'red']], caption: 'Bridge: two shared cells. They take one, you take the other.' },
    { cols: 4, rows: 3, wall: ['a1', 'b1'], edges: { bottom: 'red' }, red: ['c1'], blue: [], shade: { d1: 'yellow', b2: 'yellow', c2: 'yellow', d2: 'yellow', a3: 'yellow', b3: 'yellow', c3: 'yellow', d3: 'yellow' }, caption: 'Ziggurat: a third-row stone with this space is connected.' },
    { cols: 7, rows: 3, edges: { bottom: 'red' }, red: ['a1', 'a2', 'b2', 'c2', 'g2'], blue: ['a3', 'b3', 'c3'], marks: { g2: 'E' }, caption: 'Ladder: only worth pushing if an escape (E) waits ahead.' }
  ],
  widths: [['2nd', '2', 'template II (bridge to the edge)'], ['3rd', '4', 'ziggurat'], ['4th', '7', 'template IV1a'], ['5th', '10', 'template V1a (rare outside the opening)']]
};

module.exports = { lessons, drills, coach };
