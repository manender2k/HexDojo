#!/usr/bin/env node
/* icons.js - renders public/icon-192.png, icon-512.png and icon-maskable-512.png from public/icon.svg.
 * Needs @resvg/resvg-js (npm i -D @resvg/resvg-js). The PNGs are committed, so this only runs when the logo changes. */
const fs = require('fs'), path = require('path');
const PUB = path.resolve(__dirname, '..', 'public');
let Resvg;
for (const p of ['@resvg/resvg-js', path.resolve(__dirname, '..', '..', 'tools', 'node_modules', '@resvg', 'resvg-js')]) { try { ({ Resvg } = require(p)); break; } catch (e) { /* try next */ } }
if (!Resvg) { console.error('icons.js: @resvg/resvg-js not found. Run: npm i -D @resvg/resvg-js'); process.exit(1); }
const svg = fs.readFileSync(path.join(PUB, 'icon.svg'), 'utf8');
// maskable: full-bleed square background, logo shrunk into the 80% safe zone
const inner = svg.replace(/^[\s\S]*?<\/defs>/, '').replace(/<rect[^>]*\/>/, '').replace('</svg>', '');
const defs = (svg.match(/<defs>[\s\S]*?<\/defs>/) || [''])[0];
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}<rect width="512" height="512" fill="url(#bg)"/><g transform="translate(256 256) scale(.78) translate(-256 -256)">${inner}</g></svg>`;
const render = (src, size, out) => { fs.writeFileSync(path.join(PUB, out), new Resvg(src, { fitTo: { mode: 'width', value: size } }).render().asPng()); console.log('wrote public/' + out); };
render(svg, 192, 'icon-192.png');
render(svg, 512, 'icon-512.png');
render(maskable, 512, 'icon-maskable-512.png');
render(svg, 180, 'apple-touch-icon.png');
