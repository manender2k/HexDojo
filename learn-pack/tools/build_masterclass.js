#!/usr/bin/env node
/*
 * build_masterclass.js - builds "Hex Masterclass.docx" from the research report.
 *
 *   cd tools && node build_masterclass.js
 *
 * Inputs : ../source/Hex game strategy masterclass.md   (text, tables, links - kept as written)
 *          masterclass_figures.js                        (all diagrams; positions from ../source/research_notes)
 * Outputs: ../images/masterclass/*.png  and  ../Hex Masterclass.docx
 *
 * The report text is parsed from the markdown, so its wording and source links are preserved.
 * Each ASCII diagram (code block) is replaced by rendered pictures, and a clearly marked coaching
 * layer (how to use, cheat sheet, coach's notes, 14-day plan, puzzles) is added around it.
 */
const fs = require('fs');
const path = require('path');
const D = require('docx');
const figs = require('./masterclass_figures.js');

const ROOT = path.resolve(__dirname, '..');
const IMG_DIR = path.join(ROOT, 'images', 'masterclass');
const OUT = path.join(ROOT, 'Hex Masterclass.docx');
const MD = path.join(ROOT, 'source', 'Hex game strategy masterclass.md');

const R = figs.renderAll(IMG_DIR);
console.log(`${Object.keys(R).length} pictures rendered, ${figs.checks.length} geometry checks passed`);

// ---------- page geometry (A4, 2 cm margins) ----------
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1134;
const CONTENT_DXA = PAGE_W - 2 * MARGIN; // 9638
const CONTENT_PX = Math.floor(CONTENT_DXA / 15); // 642 px at 96 dpi
const FONT = 'Calibri';
const INK = '22201C', RED = 'B3261E', BLUE = '1F4FA8', GREEN = '1B7A3D', GOLD = '8A5A00';

// ---------- inline markdown -> runs ----------
function inline(text, base) {
  base = base || {};
  const out = []; const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:[^()\s]|\([^()]*\))+)\)/g; let i = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > i) out.push(new D.TextRun(Object.assign({ text: text.slice(i, m.index) }, base)));
    if (m[1] !== undefined) out.push(...inline(m[1], Object.assign({}, base, { bold: true })));
    else { links.push([m[2], m[3]]); out.push(new D.ExternalHyperlink({ link: m[3], children: [new D.TextRun(Object.assign({ text: m[2], style: 'Hyperlink' }, base))] })); }
    i = re.lastIndex;
  }
  if (i < text.length) out.push(new D.TextRun(Object.assign({ text: text.slice(i) }, base)));
  return out;
}
let links = [];

// ---------- building blocks ----------
const p = (text, o) => new D.Paragraph(Object.assign({ children: inline(text, o && o.run), spacing: { after: 140, line: 288 } }, o && o.para));
const h1 = (t) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [new D.TextRun(t)], pageBreakBefore: true });
const h2 = (t) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: [new D.TextRun(t)] });
const h3 = (t) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_3, children: [new D.TextRun(t)] });
const bullets = (items) => items.map(t => new D.Paragraph({ numbering: { reference: 'bul', level: 0 }, children: inline(t), spacing: { after: 70, line: 276 } }));
const numbered = (items, ref) => items.map(t => new D.Paragraph({ numbering: { reference: ref || 'num', level: 0 }, children: inline(t), spacing: { after: 70, line: 276 } }));
const spacer = (n) => new D.Paragraph({ children: [], spacing: { after: n || 120 } });

let figNo = 0; const figNum = {}; let figNumPrev = {}; let embedded = 0;
function imageRun(id, maxW, scale, maxH) {
  const r = R[id]; if (!r) throw new Error('unknown figure ' + id);
  let w = Math.min(maxW || CONTENT_PX, r.natW * (scale || 0.667));
  let h = w * r.pxH / r.pxW;
  if (h > (maxH || 800)) { h = maxH || 800; w = h * r.pxW / r.pxH; }
  embedded++;
  return new D.ImageRun({ type: 'png', data: fs.readFileSync(r.file), transformation: { width: Math.round(w), height: Math.round(h) }, altText: { title: id, description: id, name: id } });
}
/** a numbered, captioned picture */
function figure(id, caption, o) {
  o = o || {};
  figNo++; figNum[id] = figNo;
  return [
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 }, children: [imageRun(id, o.maxW, o.scale, o.maxH)] }),
    new D.Paragraph({ style: 'FigCaption', children: [new D.TextRun({ text: `Figure ${figNo}. `, bold: true }), ...inline(caption)] })
  ];
}
const ref = (id) => 'Figure ' + (figNumPrev[id] || figNum[id] || '?');

const noBorder = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const thin = { style: D.BorderStyle.SINGLE, size: 4, color: 'BFB9A8' };
function box(title, bodyParas, colour, fill) {
  return [new D.Table({
    width: { size: CONTENT_DXA, type: D.WidthType.DXA }, columnWidths: [CONTENT_DXA],
    rows: [new D.TableRow({
      cantSplit: true, children: [new D.TableCell({
        width: { size: CONTENT_DXA, type: D.WidthType.DXA },
        shading: { type: D.ShadingType.CLEAR, fill, color: 'auto' },
        margins: { top: 120, bottom: 120, left: 200, right: 200 },
        borders: { top: noBorder, bottom: noBorder, right: noBorder, left: { style: D.BorderStyle.SINGLE, size: 36, color: colour } },
        children: [new D.Paragraph({ spacing: { after: 80 }, children: [new D.TextRun({ text: title, bold: true, color: colour, size: 22 })] }), ...bodyParas]
      })]
    })]
  }), spacer(140)];
}
/** coaching advice: always marked as such */
const coach = (title, lines) => box("COACH'S NOTE  |  " + title, lines.map(t => new D.Paragraph({ children: inline(t), spacing: { after: 80, line: 276 } })), GOLD, 'FFF6DC');
const coachBanner = (text) => box('COACHING SECTION', [new D.Paragraph({ children: inline(text), spacing: { after: 40, line: 276 } })], GOLD, 'FFF6DC');

function table(headers, rows, widths, o) {
  o = o || {};
  const total = widths.reduce((a, b) => a + b, 0);
  if (total !== CONTENT_DXA) widths[widths.length - 1] += CONTENT_DXA - total;
  const cell = (text, i, head, fill) => new D.TableCell({
    width: { size: widths[i], type: D.WidthType.DXA },
    shading: { type: D.ShadingType.CLEAR, fill: head ? '2B2925' : (fill || 'FFFFFF'), color: 'auto' },
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    verticalAlign: D.VerticalAlign.TOP,
    borders: { top: thin, bottom: thin, left: thin, right: thin },
    children: [new D.Paragraph({ spacing: { after: 0, line: 264 }, children: inline(text, head ? { bold: true, color: 'FFFFFF', size: 20 } : { size: 20, bold: i === 0 && o.boldFirst }) })]
  });
  return [new D.Table({
    width: { size: CONTENT_DXA, type: D.WidthType.DXA }, columnWidths: widths,
    rows: [new D.TableRow({ tableHeader: true, cantSplit: true, children: headers.map((t, i) => cell(t, i, true)) }),
    ...rows.map((r, k) => new D.TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, i, false, k % 2 ? 'F7F4EC' : 'FFFFFF')) }))]
  }), spacer(160)];
}

// ---------- parse the markdown report ----------
function parseMd(src) {
  const lines = src.split(/\r?\n/); const blocks = []; let i = 0;
  while (i < lines.length) {
    const ln = lines[i];
    if (/^```/.test(ln)) { const lang = ln.slice(3).trim(); const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; blocks.push({ t: 'code', lang, text: buf.join('\n') }); continue; }
    if (/^#{1,3} /.test(ln)) { const m = /^(#+) (.*)$/.exec(ln); blocks.push({ t: 'h', level: m[1].length, text: m[2] }); i++; continue; }
    if (/^\|/.test(ln)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i].replace(/^\||\|$/g, '').split('|').map(s => s.trim())); i++; }
      blocks.push({ t: 'table', head: rows[0], rows: rows.slice(2) }); continue;
    }
    if (ln.trim() === '') { i++; continue; }
    blocks.push({ t: 'p', text: ln.trim() }); i++;
  }
  return blocks;
}
const blocks = parseMd(fs.readFileSync(MD, 'utf8'));

// ======================================================================
//   what replaces each ASCII diagram, and what is added after which paragraph
// ======================================================================
const CODE = [
  /* 0 board */ () => [
    ...figure('board', 'The 11x11 board. Red owns the top and bottom edges, Blue the left and right. A marks the acute corners (a1, k11), O the obtuse corners (k1, a11). The yellow cells are the short diagonal from a11 to k1, and + is the centre, f6.'),
    ...figure('neighbours', 'Each row is shifted half a cell to the right, so every cell touches six others. The neighbours of c3 are b3 and d3 (same row), c2 and d2 (row above), c4 and b4 (row below).')],
  /* 1 5x5 centre */ () => [
    ...figure('centre5', 'The 5x5 centre opening. Red c3 reaches the top edge through the blue-shaded cells and the bottom edge through the green-shaded cells. The two regions share no cell, so Blue cannot break both.'),
    ...coach('Your first proof', ['Set this position up in Hex Dojo.html and try to stop Red as Blue. Every failure teaches you the ziggurat from the inside. Puzzle 2 at the end of this document tests the key reply.'])],
  /* 2 bridge */ () => [
    ...figure('bridge', 'The bridge. Red b2 and c3 do not touch, but they share the two empty cells c2 and b3 (starred). The dashed line is the virtual link.'),
    h3('Step by step: what happens when the bridge is attacked'),
    ...figure('bridge_intrusion', 'An intrusion and the reply. Blue takes one shared cell (1), Red takes the other (2), and the two stones are now solidly joined. Red has lost nothing.'),
    ...figure('bridge_speed', 'Why bridges matter: three stones each. The adjacent chain e1-e2-d3 covers three rows; the bridged chain e2-d4-c6 covers five, and is just as safe as long as the yellow cells stay empty.'),
    ...coach('Make it a reflex', ['When a stone lands in one of your bridges, your hand should already be moving to the other cell. Then stop and ask one question first: is this link vital right now? If not, you may be able to play elsewhere (see the section on initiative).'])],
  /* 3 U-turn */ () => figure('uturn', 'The U-turn. Left: Red\'s bridges c2-d3 and d3-b4 both use c3. Right: Blue plays there (1). Red repairs one bridge with d2 (2) and Blue cuts the other at c4 (3). Had Red answered at c4, Blue would have played d2.'),
  /* 4 ziggurat */ () => [
    h3('Row 2: the smallest edge template'),
    ...figure('template2', 'Edge template II. The thick red line is Red\'s edge. A stone on the second row needs only the two cells below it: it is a bridge to the edge.'),
    h3('Row 3: the ziggurat, with its two escape routes'),
    ...figure('ziggurat', 'The ziggurat (edge template III1a). Red c1 is on the third row. Route A (green): step to b2, then a3 or b3. Route B (blue): bridge to d2 using d1 and c2, then c3 or d3. The grey cells are not needed.')],
  /* 5 IV1a */ () => [
    ...figure('ziggurat_defence', 'The ziggurat holds. Whichever route Blue blocks (1), Red takes the other (2) and still has two cells to reach the edge.'),
    h3('Row 4: the seven-cell template'),
    ...figure('template4', 'Edge template IV1a. A lone Red stone on the fourth row (e1) is connected to the edge if the 19 yellow cells are empty. The template spans seven cells of the edge. Grey cells are not needed.'),
    ...figure('template4_threats', 'Why it works: Red has three different threats. To stop all of them one Blue stone would have to sit in all three shaded regions, and no cell does (d4 is in A and B but not in C).', { scale: 0.6 })],
  /* 6 ladder */ () => [
    h3('A ladder in three frames'),
    ...figure('ladder_frames', 'A second-row ladder with an escape. Red\'s edge is at the bottom. The green cell holds Red\'s escape stone j3, played earlier in the game.')],
  /* 7 fork */ () => figure('fork_start', 'The ladder escape fork position (7x7). Red\'s chain on the a-file is connected to the top through a1 or b1. Red to move starts a second-row ladder at a6 (?).'),
  /* 8 Tom */ () => figure('toms_move', 'Tom\'s move, HexWiki\'s base position. The bottom is Red\'s edge and b2 is assumed connected upward. Panel 3 shows HexWiki\'s main line; the starred cells d1 and c3 are the double threat HexWiki gives for joining the new stone e2 back to the group.'),
  /* 9 block */ () => [
    h3('Three distances, side by side'),
    ...figure('three_blocks', 'HexWiki\'s reference position: Red g1 is six rows from Red\'s edge (bottom). Blue can block adjacent (g2), near (f3, the bridge cell) or far (f4, one row beyond).'),
    ...figure('adjacent_fails', 'Why adjacent blocks "almost never work on their own": Red steps round each one and reaches the edge row with move 10.'),
    h3('The classic block on a full board'),
    ...figure('classic_block', 'The classic block (Glenn Rhoads\'s example). Red\'s chain h1-h2-h3-g4-g5-g6 is heading down. The four panels compare the adjacent block, the bridge-distance block and the classic block.', { maxH: 820 })],
  /* 10 weakest link */ () => figure('weakest_link', 'The weakest-link position from the Basic guide. Dashed lines are bridges. Both sides\' links are fine except in the middle, and both need the same cell: f6 (*).'),
  /* 11 minimax */ () => figure('minimax', 'Minimaxing in an obtuse corner. The bottom edge is Red\'s, the left edge Blue\'s. Reply 1 (b5) is the weakest, 2 (b4) is better, 3 (b3) is best.'),
  /* 12 mindmap */ () => figure('mindmap', 'The mindmap from the report, drawn as a picture. Read it clockwise from "Before the game".'),
  /* 13 text map: dropped (the picture replaces it) */ () => []
];

const AFTER = [
  ['The fastest route to strong Hex', () => coach('About the pictures', ['In this Word edition every board is drawn by a program from the coordinates in the sources, and the adjacencies each caption relies on are checked in code. The moves and verdicts are still the sources\' own: nothing here was run through an engine.'])],
  ['Three facts follow from the rules', () => figure('nodraw', `No draws: a 5x5 board filled completely at random by the build script. Exactly one colour connects its edges, here ${R.nodraw.winner}, along the highlighted chain ${R.nodraw.chain.join('-')}.`)],
  ['Without a swap rule the centre', () => figure('noswap', 'No swap rule: open in the centre. Red\'s first stone is on f6 (ringed). The yellow cells are the rest of the short diagonal. HexWiki notes that d5 (green) both connects and attacks the opponent\'s edge.', { scale: 0.6 })],
  ['Under the swap rule the second player', () => [
    ...figure('swapmech', 'The swap rule in its "swap pieces" form. Red opens c2; Blue swaps, and the stone is replaced by a Blue stone mirrored across the long diagonal (grey cells): c2 (marked o) becomes b3. Other implementations exchange the players\' colours instead; the effect is the same.'),
    ...figure('swapmap', 'A teaching sketch of the swap guidance for 11x11 with Red opening. Green: popular "fair" openings (c2, a3, i2, a11). Orange, S: the central zone is too strong, swap it. Grey: Red\'s own first rows are generally too weak, do not swap (the obtuse corners are the exception). x: a1 and b1 are provably losing, never swap them. The outline of the orange zone is drawn by me to illustrate "central"; it is not an exact map, and HexWiki calls its own 11x11 map a subjective guess.', { scale: 0.6 })]],
  ['After the first move, modern engine-influenced play', () => figure('corners', 'Corner points are named by their distance from the two edges, shown here on 11x11. Green: the 4-4 points in the obtuse corners (h4, d8). Yellow: the 5-5 points (g5, e7). Blue: the 5-4 points in the acute corners. Each acute corner has two such cells; the notes do not say which one a given player should prefer, so both are marked.', { scale: 0.6 })],
  ['A fifth-row stone needs ten cells', () => [
    ...figure('template_widths', 'The numbers to remember: a stone on row 2, 3 or 4 needs 2, 4 or 7 free cells of edge below it. A fifth-row stone needs 10.'),
    ...coach('Stop "making sure"', ['If your stone has its template, a move underneath it is a wasted turn. Before you play near your own edge, ask: are the yellow cells free? If yes, play somewhere else.'])]],
  ['Templates are attacked by intrusion', () => [
    h3('Good and bad places to intrude'),
    ...figure('intrusion_map', 'Intruding into a ziggurat, HexWiki\'s worked example. Red c2 is on the third row; the bottom edge is Red\'s, the right edge Blue\'s, and Blue already has a3. A (d3, on the outside) is best and earns a third-row ladder escape. B (b4 or d2) earns only a second-row escape. x (d4 or c3) earns nothing. Right: the best line.'),
    h3('The forcing move: the only way to break a template'),
    ...figure('forcing', 'HexWiki\'s 5x5 example. Left: Blue c3 has a ziggurat (blue cells) to the right edge. Right: Red 1 (d2) intrudes and also threatens c2, the only cell joining c3 to Blue\'s chain a3-b2-c1. Blue must play 2, and Red\'s second move inside the template (3) breaks it.')]],
  ['Here Blue blocks at c4 and Red is forced', () => [
    h3('The same ladder without an escape'),
    ...figure('ladder_noescape', 'Remove the escape stone and replay the first 11 moves. Blue now owns six stones along the edge (c4 to h4) and Red has nothing to run into: every further push only adds to the wall.'),
    ...coach('The two-second ladder check', ['Before the first push, run your eye along the ladder row to the far end. Is one of your stones waiting there, already tied to the edge? If not, do not push: look for a fork, or play elsewhere and keep the ladder in reserve.'])]],
  ['The vocabulary of ladder handling is small', () => figure('bottleneck', 'Where ladders come from: the bottleneck (known to Piet Hein and Jens Lindhard in 1943). Red\'s stone e2 is squeezed, but Red chooses the direction of the ladder. Choose the side where your escape is.')],
  ['Red does not keep pushing to d6 and e6', () => [
    h3('The fork, wrong and right'),
    ...figure('fork_pair', 'After the first six ladder moves. Left: Red pushes on with 7 and 9; Blue blocks with 8 and 10, and the next push meets Blue\'s stone at g6. Right: Red 7 at e6 threatens A (d6, joining the ladder) and B (f4, a bridge towards f2 and g2).')]],
  ['After Blue\'s classic block at f9', () => [
    h3('Small boards: two-move blocks'),
    ...figure('block_combos', 'When there is no room for a classic block, combine two blocks (HexWiki, same reference position). Left: near (1) then adjacent (3), finishing with 5 on the bridge cell. Right: adjacent (1) then near (3). Neither stops Red outright; both turn a free connection into ladders.')]],
  ['In this position from the Basic guide', () => figure('weakest_link_pair', 'The same cell, played by each side. Left: Red f6 bridges to g4 and e8, giving an unbroken chain of bridges; the green cells are the pairs of edge cells that tie h2 to the top and d10 to the bottom. Right: Blue f6 cuts Red and bridges to h5.')],
  ['Forcing moves are the currency of initiative', () => figure('intrusion_pair', 'The two sides of a bridge are not equal. Red\'s bridge c1-b3 has an extra Red stone at b1. Left: Blue intrudes next to it and Red\'s reply kills the stone (its only free neighbours, grey, touch each other). Right: Blue intrudes on the open side and keeps a living stone.')],
  ['Two warnings complete the picture', () => figure('useless_triangle', 'Useless triangles on a 7x7 board (HexWiki). Red c5 (x) has only b6 and c6 free, and they touch each other; Blue e7 (x) has only e6 and f6. Such a stone can never be a necessary part of a winning chain, so the stone and its two grey cells are worth nothing. Never play into a shape like this.', { scale: 0.6 })]
];
const AFTER_TABLE = {
  'Setting you find': () => coach('The 30-second settings check', ['Before your next Matiks game, write down four answers: (1) do stones stay put and do I join two opposite sides? (2) how many cells along one edge? (3) is the second player offered a swap? (4) how long is the clock? Then use the table above to pick the advice that applies to you.']),
  'Step': () => figure('checklist', 'The seven questions as a card. Print it or keep it open beside the board for your first twenty games.')
};
const SKIP_PARA = ['The same map in plain text'];

// ======================================================================
//                       coaching sections (new)
// ======================================================================
function howToUse() {
  return [
    h1('How to use this pack'),
    ...coachBanner('This section is coaching advice written for this pack. It is not taken from the research sources.'),
    p('You have four files. They are meant to be used together, a little every day, not read once from start to finish.'),
    ...figure('packmap', 'The Hex Mastery pack. Learn an idea here, drill it in the Dojo, watch experts use it, then play.'),
    ...table(['File', 'What it is', 'Use it for'], [
      ['**Hex Masterclass.docx** (this file)', 'The ideas of strong Hex, with pictures, a cheat sheet, a 14-day plan and ten puzzles', 'Learning one idea at a time'],
      ['**Hex Dojo.html**', 'Interactive drills and game replays; opens in a web browser', 'Turning each idea into a reflex'],
      ['**Grandmaster Games.docx**', 'Four annotated expert-level games', 'Seeing the ideas work together in a whole game'],
      ['**Manga file**', 'One game told as a story, with the players\' thoughts as dialogue', 'Remembering the ideas and enjoying the game']
    ], [2700, 4000, 2938]),
    h2('How this document is organised'),
    ...bullets([
      '**The cheat sheet** on the next page is the whole course on one page. Come back to it before every playing session.',
      '**The main chapters** follow the research report. The text and the source links are the report\'s; every diagram has been redrawn as a picture, and many step-by-step pictures have been added.',
      '**Coach\'s notes** in yellow boxes, and the chapters marked "Coaching section", are advice added for this pack. They are suggestions, not sourced facts.',
      '**Spot the move** near the end has ten puzzles; the answers are on later pages.',
      '**The 14-day plan** tells you what to do each day in 15 to 25 minutes, and which file to open.'
    ]),
    h2('How to read the pictures'),
    ...bullets([
      'Red connects top to bottom. Blue connects left to right. A thick coloured line on the border of a picture is that player\'s edge.',
      'Cells are named by column letter, then row number: c2 is the third column, second row.',
      'A number on a stone is the order of play in that picture. A ring marks the last move.',
      'A dashed line between two stones is a bridge. Shaded cells are the cells the caption talks about.',
      'Small pictures are fragments of a larger board. If a side has no coloured line, the board simply continues there.'
    ]),
    ...coach('How to learn fast', ['Do not try to remember everything. For each idea: look at the picture, cover the caption, and say out loud what happens next. Then do the matching drill in the Dojo the same day. Ten minutes of recall beats an hour of reading.'])
  ];
}

function cheatSheet() {
  return [
    h1('Cheat sheet: Hex on one page'),
    ...box('COACHING SECTION  |  a summary written for this pack; the details and sources are in the chapters', [], GOLD, 'FFF6DC').slice(0, 1),
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 100, after: 60 }, children: [imageRun('cheat_strip', CONTENT_PX, 0.667, 330)] }),
    ...table(['When', 'What to do'], [
      ['Before the game', 'Check four settings: which game, board size, swap rule, clock. **No swap:** open in the centre. **Swap:** open with a modest move near the edge; as second player, swap anything central.'],
      ['Every move', 'Find the **weakest link**, yours and theirs. The best move repairs yours while sitting on theirs. Often it is the same cell.'],
      ['Building', '**Bridges, not chains.** A stone on row 2, 3 or 4 is already home if 2, 4 or 7 edge cells below it are free. Stay off your own edge. Play solid only once you are winning.'],
      ['Stopping', '**Never block adjacent.** Block from a distance, where their options overlap. Never block what is already connected.'],
      ['Ladders', '**No escape, no push.** Look to the end of the row first. The best weapon is the fork: one move that makes an escape and a second threat.'],
      ['Initiative', 'Give every move two purposes. Intrude only if the stone gains something. When in doubt, play elsewhere.'],
      ['Attitude', 'Offence is defence. Their key point is yours. Stones are for trading: do not defend the indefensible.']
    ], [1800, 7838], { boldFirst: true }),
    p('**Unconfirmed:** the board size, swap rule and clock of the Matiks hex game could not be confirmed. Check them first; the first row of this table depends on them.', { run: { size: 20 } })
  ];
}

function mistakes() {
  return [
    h1('Common beginner mistakes: wrong and right'),
    ...coachBanner('The positions and verdicts below come from the sources cited in the main chapters (mostly HexWiki). The wrong/right layout and the "cure" wording are coaching additions.'),
    p('Each of these mistakes is common and curable. Look at the red panel, find the same habit in your own games, then drill the green panel until it is automatic.'),
    h2('1. Leaning on the head of the chain'),
    ...figure('block_pair', 'Adjacent block against classic block (11x11). Left: Blue 1 and 3 touch the head of Red\'s chain and Red simply steps round with 2 and 4. Right: Blue blocks at f9 and has a reply ready whichever way Red turns.'),
    h2('2. Reconnecting the lazy way'),
    ...figure('minimax_pair', 'Passive reconnection against minimaxing. Left: after Blue 1, Red rejoins the edge directly at b5. HexWiki notes that this even hands Blue a free second-row ladder escape at b4 (e). Right: Red 2 at b3 is still connected through the green cells and is stronger towards the top.'),
    h2('3. Trusting links that share a cell'),
    ...figure('bridge_safe_pair', 'Overlapping bridges against separate bridges. Left: the U-turn; both bridges need x. Right: a chain of bridges in which every bridge has its own pair of cells (yellow).'),
    h2('The full list'),
    ...table(['Mistake', 'Why it loses', 'The cure', 'Picture'], [
      ['Blocking adjacent, again and again', 'The chain walks round each block', 'Block at a distance; on small boards use a two-move block', `${ref('block_pair')}, ${ref('adjacent_fails')}`],
      ['Reconnecting in the most direct way', 'Keeps the link but gives the opponent territory or an escape', 'Minimax: stay connected with the move that also faces the centre', ref('minimax_pair')],
      ['Trusting overlapping bridges or templates', 'One stone in the shared cell breaks one of them', 'Check that no single cell lies in all your threats', ref('bridge_safe_pair')],
      ['Pushing a ladder with no escape', 'Builds the defender a wall along the edge', 'Look to the end of the row before the first push', ref('ladder_noescape')],
      ['Pushing a ladder past the fork point', 'The ladder hits a blocker and the chance is gone', 'Stop and play the move that escapes and threatens', ref('fork_pair')],
      ['Playing the ladder escape before the ladder', 'HexWiki shows a position where the early escape loses', 'Push first when the ladder must be pushed, then escape', 'Text only (ladders chapter)'],
      ['Intruding on the wrong side of a bridge', 'The reply kills your stone', 'Intrude only where the stone stays alive and gains something', ref('intrusion_pair')],
      ['Blocking what is already connected', 'Wastes a move; described as often catastrophic', 'Learn the templates, then intrude from the outside or play elsewhere', `${ref('ziggurat')}, ${ref('intrusion_map')}`],
      ['Playing into dead cells', 'The stone can never matter', 'Spot the useless triangle before you play', ref('useless_triangle')],
      ['Playing on your own edge early', 'KataHex calls it one of the most common human mistakes', 'If the template is there, the edge is already yours', ref('template_widths')]
    ], [2300, 2600, 3038, 1700])
  ];
}

function plan() {
  const rows = [
    ['1', 'Rules and settings', 'Read "How to use this pack", the cheat sheet and the rules chapter. Open Matiks and write down the four settings (game, board size, swap, clock).', 'Masterclass'],
    ['2', 'The bridge', 'Study the bridge pictures. Do the bridge drills until the reply to an intrusion is instant. Do Puzzles 1 and 3.', 'Masterclass, Hex Dojo'],
    ['3', 'Edge templates', 'Rows 2 and 3 only. Draw the ziggurat from memory with both routes. Do Puzzle 2. Set up the 5x5 centre opening in the Dojo and defend it as Red.', 'Masterclass, Hex Dojo'],
    ['4', 'Ladders', 'Read the three-frame ladder and the no-escape ladder. Do the ladder drills. Do Puzzle 10. Say the rule aloud: no escape, no push.', 'Masterclass, Hex Dojo'],
    ['5', 'Blocking', 'Study the three blocks and the classic block. Do Puzzle 6. Then play two games with one rule only: never block adjacent.', 'Masterclass, then play'],
    ['6', 'Watch experts', 'Replay Game 1. Before each move, cover the notes and guess. Count how often your guess was a bridge or a distant block.', 'Grandmaster Games, Hex Dojo'],
    ['7', 'Rest and story', 'Read the Manga from start to finish. Afterwards write three sentences: what was each player trying to do?', 'Manga file'],
    ['8', 'Openings and swap', 'Read the swap chapter. Using your Matiks settings, write your plan as first player and as second player on one line each.', 'Masterclass'],
    ['9', 'Weakest link', 'Do Puzzle 4. Play two games saying questions 1 to 3 of the checklist before every move.', 'Masterclass, then play'],
    ['10', 'Row 4, intrusions, minimaxing', 'Study the row 4 template, the intrusion pictures and minimaxing. Do Puzzles 7 and 8.', 'Masterclass'],
    ['11', 'Fork and Tom\'s move', 'Study both. Do Puzzles 5 and 9. Replay Game 2 and mark every ladder: who had the escape?', 'Masterclass, Grandmaster Games'],
    ['12', 'Initiative', 'Play three games. After each, find one move of the opponent that you answered and could have ignored.', 'Play, then cheat sheet'],
    ['13', 'Guess the move', 'Replay Games 3 and 4, guessing every move of the winner. Score one point per match and note the ideas you missed.', 'Grandmaster Games, Hex Dojo'],
    ['14', 'Test day', 'Redo all ten puzzles without looking at the answers. Play three games. Check them against the mistakes table and pick the one habit to fix next.', 'Masterclass, then play']
  ];
  return [
    h1('Your 14-day training plan'),
    ...coachBanner('This plan is coaching advice. The sources give a list of errors but no published curriculum, so the order and the tasks are my own suggestion. Each day takes 15 to 25 minutes.'),
    p('The plan follows one loop: learn an idea, drill it the same day, watch it in an expert game, then try it in your own games. If a day feels too easy, repeat its drill faster. If it feels too hard, repeat the day before.'),
    ...table(['Day', 'Theme', 'Your task (15 to 25 minutes)', 'Open'], rows, [650, 1900, 5050, 2038], { boldFirst: true }),
    ...coach('After day 14', ['Keep three habits: the cheat sheet before you play, the seven questions during the game, and one lost game reviewed afterwards. In the review, look for the first move where one of the mistakes in the table happened. Then tell me the Matiks settings and the advice can be narrowed to your exact board.'])
  ];
}

function puzzleGrid(kind) {
  const half = Math.floor(CONTENT_DXA / 2);
  const cellFor = (z) => {
    if (!z) return new D.TableCell({ width: { size: half, type: D.WidthType.DXA }, borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder }, children: [new D.Paragraph('')] });
    const id = (kind === 'q' ? 'q' : 'a') + z.n; figNo++; figNum[id] = figNo;
    const kids = [
      new D.Paragraph({ spacing: { after: 60 }, children: [new D.TextRun({ text: `Puzzle ${z.n}: ${z.title}`, bold: true, size: 24, color: kind === 'q' ? RED : GREEN })] }),
      new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 60 }, children: [imageRun(id, 290, 0.5, 300)] })
    ];
    if (kind === 'q') kids.push(new D.Paragraph({ spacing: { after: 60, line: 264 }, children: inline(z.task, { size: 21 }) }));
    else {
      kids.push(new D.Paragraph({ spacing: { after: 60 }, children: [new D.TextRun({ text: 'Answer: ', bold: true, size: 21 }), new D.TextRun({ text: z.answer, bold: true, size: 21, color: GREEN })] }));
      kids.push(new D.Paragraph({ spacing: { after: 60, line: 264 }, children: inline(z.explain, { size: 20 }) }));
    }
    kids.push(new D.Paragraph({ style: 'FigCaption', alignment: D.AlignmentType.LEFT, children: [new D.TextRun({ text: `Figure ${figNo}` })] }));
    return new D.TableCell({ width: { size: half, type: D.WidthType.DXA }, margins: { top: 120, bottom: 120, left: 140, right: 140 }, borders: { top: thin, bottom: thin, left: thin, right: thin }, verticalAlign: D.VerticalAlign.TOP, children: kids });
  };
  const rows = [];
  for (let i = 0; i < figs.PUZ.length; i += 2) rows.push(new D.TableRow({ cantSplit: true, children: [cellFor(figs.PUZ[i]), cellFor(figs.PUZ[i + 1])] }));
  return [new D.Table({ width: { size: half * 2, type: D.WidthType.DXA }, columnWidths: [half, half], rows }), spacer(120)];
}
function puzzles() {
  return [
    h1('Spot the move: ten puzzles'),
    ...coachBanner('The puzzles are a coaching addition. Every position is taken from the sources used in the main chapters; the verdicts are the sources\'. Answers start on the page headed "Answers to the puzzles".'),
    p('Cover the answers. For each puzzle, decide on one cell and say why before you look. Red connects top to bottom and Blue left to right; a thick coloured line shows an edge, and in fragments the board continues where no line is drawn. A ring marks the last move.'),
    ...puzzleGrid('q'),
    ...coach('Score yourself', ['8 to 10 right: you own the basic patterns, so spend your time on the expert games. 5 to 7: repeat days 2 to 5 of the plan. Fewer: stay with the bridge, the ziggurat and the ladder until Puzzles 1, 2 and 10 feel obvious.'])
  ];
}
function answers() {
  return [h1('Answers to the puzzles'), p('Each answer shows the solution on the board. Numbers give the order of play.'), ...puzzleGrid('a')];
}

function sources() {
  const seen = new Map(); for (const [label, url] of links) if (!seen.has(url)) seen.set(url, label);
  const items = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  return [
    h1('Sources and reliability'),
    h2('What you can rely on, and what you cannot'),
    ...bullets([
      '**Matiks is unconfirmed.** No public source names a Hex game inside Matiks, and its board size, swap rule and clock could not be confirmed. Everything here teaches classic Hex and says where the advice changes with those settings.',
      '**The main text is the research report**, with its source links kept. Claims about what wins or loses in a position are the sources\' claims (mostly HexWiki and Seymour\'s book).',
      '**The pictures were drawn by a program** from coordinates given in the sources. For each picture the build script checks in code the adjacencies and bridges that the caption relies on, and that no two stones share a cell. The pictures were also inspected by eye. They were **not** verified with a Hex engine.',
      '**Two pictures are teaching sketches, not exact maps:** the 11x11 swap guide (the outline of the "central" zone is my drawing) and the corner-points picture (both 5-4 cells of each acute corner are marked because the notes do not say which is meant).',
      '**Engine numbers** quoted in the text (KataHex win rates) are self-play estimates, not proofs.',
      '**Coaching sections and yellow boxes** (how to use, cheat sheet, coach\'s notes, mistakes layout, 14-day plan, puzzles, scoring) are advice written for this pack, not sourced facts.',
      '**Fast clocks:** no source covers blitz Hex; that advice is inference.'
    ]),
    h2('Left out on purpose'),
    ...bullets([
      'The fifth-row edge template (V1a) is described but not drawn: HexWiki\'s text and its own diagram disagree about its size.',
      'The exact swap maps for small boards live in colour diagrams that did not survive text extraction; read them on the HexWiki Small boards page.',
      'The position for "playing the escape before the ladder" is described in the text but not drawn, because its key lines could not be checked from the notes alone.',
      'Corner joseki sequences are not drawn; their move orders were not recoverable from the sources.'
    ]),
    h2('Links used in this document'),
    ...items.map(([url, label]) => new D.Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 40 }, children: [new D.ExternalHyperlink({ link: url, children: [new D.TextRun({ text: label, style: 'Hyperlink', size: 20 })] }), new D.TextRun({ text: '  ' + url, size: 16, color: '777777' })] }))
  ];
}

// ======================================================================
//                         assemble the body
// ======================================================================
function buildBody() {
  figNo = 0; links = []; embedded = 0; for (const k in figNum) delete figNum[k];
  const usedAfter = new Set(), usedTables = new Set();
  const body = [];
  // title page
  body.push(
    new D.Paragraph({ spacing: { before: 1400, after: 0 }, alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: 'HEX MASTERY PACK', size: 26, bold: true, color: GOLD, characterSpacing: 60 })] }),
    new D.Paragraph({ spacing: { before: 200, after: 100 }, alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: 'Hex Masterclass', size: 88, bold: true, color: INK })] }),
    new D.Paragraph({ spacing: { after: 300 }, alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: 'Win by thinking in links, not stones', size: 36, color: RED })] }),
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 300 }, children: [imageRun('weakest_link', 520, 0.6, 430)] }),
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 100 }, children: [new D.TextRun({ text: 'An illustrated coaching guide: the ideas, a cheat sheet, a 14-day plan and ten puzzles', size: 24 })] }),
    new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 100 }, children: [new D.TextRun({ text: 'One cell decides this game. By the end of the course you will see it at a glance.', size: 22, italics: true, color: '555555' })] }),
    new D.Paragraph({ children: [new D.PageBreak()] }),
    new D.Paragraph({ spacing: { after: 200 }, children: [new D.TextRun({ text: 'Contents', bold: true, size: 40, color: INK })] }),
    new D.TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-3' }),
    new D.Paragraph({ spacing: { before: 200 }, children: [new D.TextRun({ text: 'If this list is empty or the page numbers look wrong, click inside it and press F9 (or right-click and choose Update Field). The Navigation pane (View, Navigation Pane) always shows the headings.', italics: true, size: 18, color: '666666' })] })
  );
  body.push(...howToUse(), ...cheatSheet());

  let codeIdx = 0, afterConclusion = false;
  for (const b of blocks) {
    if (b.t === 'h') {
      if (b.level === 1) { body.push(h1('The big idea: win Hex by thinking in links')); continue; }
      if (b.level === 2 && b.text === 'Conclusion') { body.push(...mistakes(), ...plan(), ...puzzles()); afterConclusion = true; }
      body.push(b.level === 2 ? h1(b.text) : h2(b.text));
    } else if (b.t === 'p') {
      if (SKIP_PARA.some(s => b.text.startsWith(s))) continue;
      body.push(p(b.text));
      for (const [prefix, fn] of AFTER) if (b.text.startsWith(prefix)) { usedAfter.add(prefix); body.push(...fn()); }
    } else if (b.t === 'table') {
      const n = b.head.length;
      const widths = n === 2 ? [2900, 6738] : b.head[0] === 'Step' ? [800, 5900, 2938] : [1500, 4069, 4069];
      body.push(...table(b.head, b.rows, widths, { boldFirst: true }));
      const f = AFTER_TABLE[b.head[0]]; if (f) { usedTables.add(b.head[0]); body.push(...f()); }
    } else if (b.t === 'code') {
      const f = CODE[codeIdx++]; if (!f) throw new Error('no replacement for code block ' + (codeIdx - 1));
      body.push(...f());
    }
  }
  if (codeIdx !== CODE.length) throw new Error(`expected ${CODE.length} code blocks in the report, found ${codeIdx}`);
  for (const [prefix] of AFTER) if (!usedAfter.has(prefix)) throw new Error('anchor paragraph not found: ' + prefix);
  for (const k in AFTER_TABLE) if (!usedTables.has(k)) throw new Error('anchor table not found: ' + k);
  if (!afterConclusion) throw new Error('Conclusion heading not found');
  body.push(...answers(), ...sources());
  return body;
}
buildBody();                       // pass 1: collect figure numbers for cross-references
figNumPrev = Object.assign({}, figNum);
const body = buildBody();          // pass 2: final
const usedIds = Object.keys(figNum);
const unused = Object.keys(R).filter(id => !usedIds.includes(id) && id !== 'cheat_strip');
if (unused.length) throw new Error('rendered but never placed: ' + unused);

const headingRun = (size, color) => ({ font: FONT, size, bold: true, color });
const doc = new D.Document({
  creator: 'Hex Mastery pack', title: 'Hex Masterclass', description: 'Illustrated coaching guide to the board game Hex',
  features: { updateFields: true },
  styles: {
    default: {
      document: { run: { font: FONT, size: 22, color: INK } },
      heading1: { run: headingRun(36, RED), paragraph: { spacing: { before: 0, after: 200 }, keepNext: true } },
      heading2: { run: headingRun(28, INK), paragraph: { spacing: { before: 320, after: 140 }, keepNext: true } },
      heading3: { run: headingRun(24, BLUE), paragraph: { spacing: { before: 240, after: 100 }, keepNext: true } },
      hyperlink: { run: { color: '0B5CAD', underline: { type: D.UnderlineType.SINGLE } } }
    },
    paragraphStyles: [
      { id: 'FigCaption', name: 'Figure Caption', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 19, italics: true, color: '444444' }, paragraph: { alignment: D.AlignmentType.CENTER, spacing: { after: 220, line: 260 } } }
    ]
  },
  numbering: {
    config: [
      { reference: 'bul', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 280 } } } }] },
      { reference: 'num', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 320 } } } }] }
    ]
  },
  sections: [{
    properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
    headers: { default: new D.Header({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ text: 'Hex Masterclass', size: 16, color: '888888' })] })] }) },
    footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: 'Page ', size: 18, color: '666666' }), new D.TextRun({ children: [D.PageNumber.CURRENT], size: 18, color: '666666' }), new D.TextRun({ text: ' of ', size: 18, color: '666666' }), new D.TextRun({ children: [D.PageNumber.TOTAL_PAGES], size: 18, color: '666666' })] })] }) },
    children: body
  }]
});

D.Packer.toBuffer(doc).then(buf => {
  fs.writeFileSync(OUT, buf);
  console.log(`wrote ${OUT} (${(buf.length / 1024).toFixed(0)} KB)`);
  console.log(`numbered figures: ${figNo}; distinct pictures placed: ${usedIds.length + 1}; images embedded: ${embedded}; links: ${new Set(links.map(l => l[1])).size} distinct`);
}).catch(e => { console.error(e); process.exit(1); });
