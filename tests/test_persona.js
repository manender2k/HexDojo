#!/usr/bin/env node
/* test_persona.js - HexPersona (characters, lines, rate limiting) and HexSfx (loads safely in Node). */
const path = require('path');
const P = require(path.join(__dirname, '..', 'src', 'persona.js'));
const S = require(path.join(__dirname, '..', 'src', 'sfx.js'));

let fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  FAIL ' + msg); } }

const EVENTS = ['greet', 'swapOffer', 'swapped', 'playerBest', 'playerMistake', 'playerBlunder', 'botStrong',
  'botAhead', 'botBehind', 'comeback', 'lowtime', 'win', 'lose', 'timeout', 'resign', 'rematch'];
const NAMES = ['Pebble', 'Apprentice', 'Ronin', 'Sensei', 'Grandmaster'];
const ctxFull = { move: 'd5', better: 'e4', playerName: 'Mira', ply: 10, evalBot: 0.5, size: 11 };

ok(JSON.stringify(P.events()) === JSON.stringify(EVENTS), 'events() matches the contract list');
const names = new Set(), colours = new Set();
for (let l = 1; l <= 5; l++) {
  const p = P.get(l);
  ok(p.level === l && p.name === NAMES[l - 1], `level ${l} name is ${NAMES[l - 1]}`);
  for (const k of ['name', 'title', 'blurb', 'colour', 'style']) ok(typeof p[k] === 'string' && p[k].length > 0, `${p.name}.${k} present`);
  ok(/^#[0-9a-f]{6}$/i.test(p.colour), `${p.name} colour is hex`);
  ok(p.blurb.length <= 100, `${p.name} blurb short`);
  for (const k of ['bio', 'voice', 'humour']) ok(typeof p[k] === 'string' && p[k].length > 10 && p[k].length <= 110, `${p.name}.${k} present and short`);
  ok(Array.isArray(p.catchphrases) && p.catchphrases.length >= 2, `${p.name} has catchphrases`);
  ok(typeof P.remark(l, 'bridge', {}) === 'string', `${p.name} has a colour remark`);
  names.add(p.name); colours.add(p.colour);
  for (const size of [28, 96]) {
    const svg = p.avatar(size);
    ok(typeof svg === 'string' && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'), `${p.name} avatar(${size}) is an svg string`);
    ok(svg.includes(`width="${size}"`) && svg.includes('viewBox="0 0 100 100"'), `${p.name} avatar(${size}) sized`);
    ok(!/<text|<image|<script|href=/i.test(svg), `${p.name} avatar has no text/images/scripts`);
    const opens = (svg.match(/<(svg|g|defs|clipPath)\b/g) || []).length, closes = (svg.match(/<\/(svg|g|defs|clipPath)>/g) || []).length;
    ok(opens === closes, `${p.name} avatar tags balanced`);
  }
  const a1 = p.avatar(40), a2 = p.avatar(40);
  ok(a1.match(/clipPath id="([^"]+)"/)[1] !== a2.match(/clipPath id="([^"]+)"/)[1], `${p.name} avatar clip ids unique`);
  const lines = P._lines(l);
  for (const ev of EVENTS) {
    const pool = lines[ev];
    ok(Array.isArray(pool) && pool.length >= 4 && pool.length <= 8, `${p.name}.${ev} has 4-8 lines (${pool && pool.length})`);
    for (const s of pool || []) {
      ok(s.length <= 80, `${p.name}.${ev} line too long: "${s}"`);
      ok(!/\{(?!move\}|better\}|name\})/.test(s), `${p.name}.${ev} unknown placeholder: "${s}"`);
    }
    ok((pool || []).some(s => !/\{(move|better)\}/.test(s)), `${p.name}.${ev} has a line usable without move/better`);
  }
}
ok(names.size === 5 && colours.size === 5, 'names and colours distinct');
ok(P.get(0).level === 1 && P.get(9).level === 5, 'level is clamped');
ok(P.say(3, 'nope', {}) === null, 'unknown event -> null');

// placeholders are filled; lines needing a missing value are skipped
P._setRandom(() => 0);
for (let l = 1; l <= 5; l++) for (const ev of EVENTS) {
  P.reset();
  for (let i = 0; i < 12; i++) {
    const s = P.say(l, ev, Object.assign({}, ctxFull, { ply: i * 10 }));
    ok(s && !/[{}]/.test(s), `${l}.${ev} filled: ${s}`);
  }
  P.reset();
  for (let i = 0; i < 12; i++) {
    const s = P.say(l, ev, { ply: i * 10 });
    ok(s === null || !/[{}]/.test(s) && !/undefined/.test(s), `${l}.${ev} without ctx values stays clean: ${s}`);
  }
}
P.reset();
ok(/Mira/.test(['Hello {name}!'].map(x => x)[0].replace('{name}', 'Mira')), 'sanity');
let sawName = false;
for (let i = 0; i < 40 && !sawName; i++) { P._setRandom(Math.random); const s = P.say(1, 'win', { playerName: 'Mira' }); if (/Mira/.test(s)) sawName = true; }
ok(sawName, '{name} gets the player name');
P.reset(); P._setRandom(() => 0.999);
ok(/friend|.+/.test(P.say(2, 'greet', {})), 'greet works with no ctx');

// no immediate repeats for always-events
P.reset(); P._setRandom(Math.random);
for (let l = 1; l <= 5; l++) {
  let prev = null, rep = 0;
  for (let i = 0; i < 30; i++) { const s = P.say(l, 'win', ctxFull); if (s === prev) rep++; prev = s; }
  ok(rep === 0, `${NAMES[l - 1]} does not repeat the last line (${rep})`);
}

// always-events always answer, even back to back
P.reset();
P._setRandom(() => 0.999);
for (const ev of ['greet', 'win', 'lose', 'timeout', 'resign', 'rematch', 'swapOffer', 'swapped'])
  ok(typeof P.say(4, ev, { ply: 5 }) === 'string', `${ev} always answers`);

// chatty events: random gate and ply gap
P.reset(); P._setRandom(() => 0.999);
ok(P.say(3, 'botAhead', { ply: 20 }) === null, 'random gate can refuse');
P.reset(); P._setRandom(() => 0);
ok(typeof P.say(3, 'botAhead', { ply: 20 }) === 'string', 'first chatty line passes');
ok(P.say(3, 'playerMistake', { ply: 21, better: 'c3' }) === null, 'line one ply later is suppressed');
ok(P.say(3, 'playerMistake', { ply: 23, better: 'c3' }) === null, 'line three plies later is suppressed');
ok(typeof P.say(3, 'playerMistake', { ply: 24, better: 'c3' }) === 'string', 'line four plies later passes');
ok(typeof P.say(3, 'botAhead', { ply: 2 }) === 'string', 'ply going back (new game) resets the gap');
ok(typeof P.say(2, 'botAhead', { ply: 3 }) === 'string', 'rate limit is per persona');
// statistical rate
P.reset(); P._setRandom(Math.random);
let spoken = 0; const N = 4000;
for (let i = 0; i < N; i++) { P.reset(); if (P.say(5, 'botBehind', { ply: 1 })) spoken++; }
ok(spoken / N > 0.3 && spoken / N < 0.55, `chatty events speak ~35-50% (${(spoken / N).toFixed(2)})`);
P.reset();
let talk = 0;
for (let ply = 0; ply < 120; ply++) if (P.say(1, 'botAhead', { ply })) talk++;
ok(talk <= 30 && talk >= 5, `over 120 plies at most one line per 4 plies (${talk})`);

// HexSfx in Node: loads, safe no-ops
ok(typeof S.play === 'function' && typeof S.vibrate === 'function', 'HexSfx has play/vibrate');
ok(S.enabled() === true, 'sfx default on');
let threw = false;
try {
  for (const n of S.names()) S.play(n, { pitch: 0.5 });
  S.play('nope'); S.play(); S.play('place', { pitch: NaN }); S.vibrate('win'); S.vibrate('x');
  S.setEnabled(false); ok(S.enabled() === false, 'setEnabled(false)'); S.setEnabled(true);
  ok(Math.abs(S.volume() - 0.35) < 1e-9, 'default volume 0.35');
  S.volume(2); ok(S.volume() === 1, 'volume clamps');
  S.volume(0.35);
} catch (e) { threw = e; }
ok(!threw, 'HexSfx calls never throw in Node' + (threw ? ': ' + threw.message : ''));
const want = ['start', 'place', 'placeOpp', 'swap', 'bridge', 'threat', 'good', 'brilliant', 'mistake', 'blunder',
  'tick', 'lowtime', 'flag', 'win', 'lose', 'draw-near', 'click'];
ok(want.every(n => S.names().includes(n)), 'HexSfx knows every contract sound');

console.log(`${checks - fails}/${checks} persona/sfx checks passed`);
process.exit(fails ? 1 : 0);
