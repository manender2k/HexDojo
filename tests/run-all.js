#!/usr/bin/env node
/* run-all.js - runs every tests/test_*.js in its own Node process; exits non-zero if any fails. Extra args are passed through. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const dir = __dirname, files = fs.readdirSync(dir).filter(f => /^test_.*\.js$/.test(f)).sort();
let failed = [];
for (const f of files) {
  console.log(`\n=== ${f} ===`);
  const t0 = Date.now();
  const r = cp.spawnSync(process.execPath, [path.join(dir, f), ...process.argv.slice(2)], { stdio: 'inherit', cwd: path.resolve(dir, '..') });
  console.log(`--- ${f}: ${r.status === 0 ? 'ok' : 'FAILED (exit ' + r.status + ')'} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (r.status !== 0) failed.push(f);
}
console.log(`\n${files.length - failed.length}/${files.length} test files passed${failed.length ? ': FAILED ' + failed.join(', ') : ''}`);
process.exit(failed.length ? 1 : 0);
