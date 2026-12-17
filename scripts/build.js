#!/usr/bin/env node
/*
 * build.js - builds dist/index.html: one self-contained file (all JS/CSS/data inline) plus PWA files.
 *
 *   node scripts/build.js            build (verifies every lesson/drill, cached results reused)
 *   node scripts/build.js --fresh    re-verify every drill from scratch (slow)
 *
 * Modules are included in MODULE order if the file exists, so the build works while modules are being written.
 * The engine worker is created in the page from the text of WORKER_MODULES (see docs/CONTRACTS.md).
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const PUB = path.join(ROOT, 'public');

const MODULES = ['core.js', 'board.js', 'engine.js', 'net.js', 'sfx.js', 'persona.js', 'app.js', 'arena.js', 'review.js'];
const WORKER_MODULES = ['core.js', 'engine.js'];
const STYLES = ['style.css', 'arena.css', 'review.css'];
// [id, label]; a tab is shown only if its module exists (or it is one of app.js's own tabs)
const TABS = [['arena', 'Arena', 'arena.js'], ['review', 'Review', 'review.js'], ['learn', 'Learn'], ['drills', 'Drills'], ['replay', 'Replay']];
// The coach card is not a tab: it opens as a dialog from a quiet link at the right of the header (#fab).

const Core = require(path.join(SRC, 'core.js'));
const { verifyAll } = require(path.join(SRC, 'verify.js'));
const content = require(path.join(SRC, 'content.js'));
const has = (f) => fs.existsSync(path.join(SRC, f));
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function loadGames() {
  const dir = path.join(ROOT, 'games'), out = [];
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter(f => /^game\d+\.json$/i.test(f)).sort()) {
    let g; try { g = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
    if (!g || !Array.isArray(g.moves) || !g.result) continue;
    const clean = { size: g.size, swap: !!g.swap, red: g.red || 'Red', blue: g.blue || 'Blue', moves: [] };
    for (const mv of g.moves) { const m = String(mv.m).toLowerCase(); if (Core.illegalReason(clean, m)) break; clean.moves.push({ m, by: clean.moves.length % 2 ? 'blue' : 'red' }); }
    const pos = Core.positionAt(clean), w = Core.winner(pos.board, pos.n); if (w) clean.result = w === 1 ? 'red' : 'blue';
    let notes = null; const nf = path.join(dir, f.replace(/\.json$/i, '_notes.json'));
    if (fs.existsSync(nf)) { try { notes = JSON.parse(fs.readFileSync(nf, 'utf8')); } catch (e) { notes = null; } }
    out.push({ file: f, game: clean, notes });
  }
  return out;
}

function main() {
  const t0 = Date.now();
  const report = verifyAll(content, { fresh: process.argv.includes('--fresh'), log: () => {} });
  if (report.errors.length) { console.error('BUILD STOPPED: puzzles failed verification:\n  ' + report.errors.join('\n  ')); process.exit(1); }
  const strip = (pz) => { const o = {}; for (const k in pz) if (typeof pz[k] !== 'function' && !['goal', 'line', 'mcts', 'expect'].includes(k)) o[k] = pz[k]; return o; };
  const data = {
    built: new Date().toISOString(),
    lessons: content.lessons.map(l => ({ id: l.id, title: l.title, body: l.body, takeaway: l.takeaway, puzzle: strip(l.puzzle) })),
    drills: content.drills.map(strip), coach: content.coach, games: loadGames()
  };
  const BS = String.fromCharCode(92);
  const json = JSON.stringify(data).replace(/</g, BS + 'u003c').split(' ').join(BS + 'u2028').split(' ').join(BS + 'u2029');
  const mods = MODULES.filter(has), css = STYLES.filter(has).map(read).join('\n');
  for (const m of mods) if (/<\/script/i.test(read(m))) throw new Error(m + ' contains a closing script tag');
  const workerSrc = WORKER_MODULES.filter(has).map(read).join('\n;\n');
  const tabs = TABS.filter(t => !t[2] || has(t[2]));
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f5f2eb" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#181715" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Hex Dojo">
<meta name="description" content="Hex Dojo: learn, practise and master the board game Hex. Coached games against a bot, timed matches, online multiplayer and chess.com-style game review.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<title>Hex Dojo</title>
<style>
${css}
</style>
</head>
<body>
<header class="top"><div class="top-in">
  <div class="brand"><svg viewBox="0 0 26 26" aria-hidden="true"><polygon points="13,1 23.4,7 23.4,19 13,25 2.6,19 2.6,7" fill="var(--red)"/><polygon points="13,8 17.3,10.5 17.3,15.5 13,18 8.7,15.5 8.7,10.5" fill="var(--blue)"/></svg><span class="brand-name">Hex Dojo</span></div>
  <nav class="tabs" role="tablist">${tabs.map(t => `<button role="tab" data-tab="${t[0]}" aria-selected="false">${t[1]}</button>`).join('')}</nav>
  <button class="fab" id="fab" type="button" title="Seven questions and cheat sheet">Coach card</button>
</div></header>
<main>
${tabs.map(t => `<section class="tab" id="tab-${t[0]}" role="tabpanel"></section>`).join('\n')}
<noscript><div class="card">Hex Dojo needs JavaScript.</div></noscript>
</main>
<dialog class="coach" id="coachdlg"><div class="coach-head"><b>Coach card</b><button class="btn ghost" id="coachclose">Close</button></div><div class="coach-in" id="coachbody"></div></dialog>
<script type="text/plain" id="hex-worker-src">
${workerSrc}
</script>
<script>
window.DOJO = ${json};
</script>
${mods.map(m => `<script data-module="${m}">\n${read(m)}\n</script>`).join('\n')}
<script>
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () {});
</script>
</body>
</html>
`;
  fs.mkdirSync(DIST, { recursive: true });
  fs.writeFileSync(path.join(DIST, 'index.html'), html);
  // public/ -> dist/. sw.js gets a content hash of every shipped file stamped in, so each deploy busts the offline cache.
  if (fs.existsSync(PUB)) {
    const pub = fs.readdirSync(PUB).filter(f => fs.statSync(path.join(PUB, f)).isFile());
    for (const f of pub) if (f !== 'sw.js') fs.copyFileSync(path.join(PUB, f), path.join(DIST, f));
    if (pub.includes('sw.js')) {
      const hash = require('crypto').createHash('sha256').update(html);
      for (const f of pub.filter(f => f !== 'sw.js').sort()) hash.update(f).update(fs.readFileSync(path.join(PUB, f)));
      const version = hash.digest('hex').slice(0, 12), assets = ['./', 'index.html'].concat(pub.filter(f => f !== 'sw.js').sort());
      const sw = fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8').replace('__BUILD_VERSION__', version).replace('__ASSETS__', JSON.stringify(assets));
      fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
      console.log('Service worker cache version ' + version);
    }
  }
  console.log(`Built dist/index.html (${(html.length / 1024).toFixed(0)} KB): modules ${mods.join(', ')}; tabs ${tabs.map(t => t[0]).join(', ')}; ${data.games.length} games; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
main();
