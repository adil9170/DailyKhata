// The QR code for the printed menu: opens Khao Adda on Google Maps, exactly like the one on the site.
//
//   node tools/qr.mjs      writes print/menu-qr.svg (for the designer) and print/menu-qr.png. Needs ImageMagick for the PNG.
//
// Print it at least 2 cm wide, black on white, and leave the white margin around it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { site } from '../src/content.js';
import { qr } from '../src/page.js';

const out = new URL('../print/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const svg = qr(site.maps.listing, { edge: 4, round: 0, ink: '#000', paper: '#fff' }).replace('<svg class="qr"', '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="40mm"');
writeFileSync(`${out}menu-qr.svg`, `${svg}\n`);

// the same squares as a bitmap, 40 dots each, so that nothing gets blurred on the way
const n = Number(svg.match(/viewBox="-4 -4 (\d+)/)[1]);
const dark = Array.from({ length: n }, () => new Uint8Array(n));
for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) dark[+y + 4].fill(1, +x + 4, +x + 4 + +w);
const k = 40;
const rows = dark.flatMap((row) => { const line = [...row].map((v) => `${v} `.repeat(k)).join(''); return Array(k).fill(line); });
execFileSync('convert', ['pbm:-', '-units', 'PixelsPerInch', '-density', '1200', `${out}menu-qr.png`], { input: `P1\n${n * k} ${n * k}\n${rows.join('\n')}\n` });
console.log(`print/menu-qr.svg and .png: ${site.maps.listing}`);
