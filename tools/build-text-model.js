// Builds the letter model that v6 tokens use for text ("model" mode), and prints it as base64.
// The output is part of the token format: changing it changes how text decodes, so a new
// table needs a new format version.
//
// Source: FrequencyWords by Hermit Dave (OpenSubtitles 2018 word counts), content CC BY-SA 4.0:
//   https://github.com/hermitdave/FrequencyWords  (content/2018/nl/nl_50k.txt and en/en_50k.txt)
// Usage:  node tools/build-text-model.js <folder with nl_50k.txt and en_50k.txt>
//
// Layout of the result: 4-bit levels (high nibble first). A level l means weight 2^l; the page
// turns a row of levels into integer frequencies that add up to 2^14 (levelsToTable).
//   40 rows x 40 levels  order-1: next symbol given the previous symbol
//   702 rows x 27 levels order-2: next letter or space given the previous two symbols, for a
//                        letter preceded by a letter or space (27 x 26 contexts). Its levels for
//                        digits and . - / are copied from the order-1 row of the previous letter.
const fs = require('fs');
const path = require('path');
const A = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-/';
const L = A.slice(0, 27);
const idx = c => A.indexOf(c);
const fold = w => w.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dir = process.argv[2] || '.';
const read = f => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n')
  .map(l => { const [w, c] = l.split(' '); return [fold(w), +c]; }).filter(([w]) => /^[A-Z]+$/.test(w));

// Counts: each word weighted by sqrt(frequency), each language normalised to the same total.
const o1 = Array.from({ length: 40 }, () => new Float64Array(40));
const o2 = new Map();
for (const list of [read('nl_50k.txt'), read('en_50k.txt')]) {
  const tot = list.reduce((a, [, c]) => a + Math.sqrt(c), 0);
  for (const [w, c] of list) {
    const wt = Math.sqrt(c) / tot, s = ' ' + w + ' ';
    for (let i = 1; i < s.length; i++) {
      o1[idx(s[i - 1])][idx(s[i])] += wt;
      if (s[i - 1] !== ' ') { const k = (i >= 2 ? s[i - 2] : ' ') + s[i - 1]; if (!o2.has(k)) o2.set(k, new Float64Array(40)); o2.get(k)[idx(s[i])] += wt; }
    }
  }
}
// Digits and . - / do not occur in the word lists: fixed shares by context.
const norm = r => { const s = r.reduce((a, b) => a + b, 0); return r.map(v => v / (s || 1)); };
function withPrior(r, ctx) {
  const p = norm(r), out = new Float64Array(40);
  const mix = ctx === ' ' ? [0.93, 0.05, 0.004, 0.012, 0.004] : [0.975, 0.01, 0.008, 0.005, 0.002];
  for (let i = 0; i < 27; i++) out[i] = p[i] * mix[0];
  for (let d = 0; d < 10; d++) out[27 + d] = mix[1] / 10;
  out[37] = mix[2]; out[38] = mix[3]; out[39] = mix[4];
  return out;
}
function digitRow() { const o = new Float64Array(40); for (let d = 0; d < 10; d++) o[27 + d] = 0.07; o[0] = 0.12; o[37] = 0.06; o[38] = 0.05; o[39] = 0.05; for (let i = 1; i < 27; i++) o[i] = 0.02 / 26; return o; }
function punctRow() { const o = new Float64Array(40); for (let d = 0; d < 10; d++) o[27 + d] = 0.045; o[0] = 0.25; for (let i = 1; i < 27; i++) o[i] = 0.30 / 26; return o; }
const K = 0.005;   // add-k smoothing, chosen by cross-entropy on held-out words
const smooth = r => { const s = r.reduce((a, b) => a + b, 0); return r.map(v => (v / s + K / 40) / (1 + K)); };
const levels = r => { const mx = Math.max(...r); return Array.from(r, p => Math.max(0, Math.min(15, Math.round(15 + Math.log2(p / mx))))); };

const LV1 = A.split('').map((c, i) => levels(smooth(L.includes(c) ? withPrior(o1[i], c) : c >= '0' && c <= '9' ? digitRow() : punctRow())));
const nibbles = LV1.flat();
for (const a of L) for (const b of L.slice(1)) {
  const r = o2.get(a + b);
  nibbles.push(...(r ? levels(smooth(withPrior(r, b))) : LV1[idx(b)]).slice(0, 27));
}
const bytes = Buffer.alloc(Math.ceil(nibbles.length / 2));
nibbles.forEach((n, i) => { bytes[i >> 1] |= i & 1 ? n : n << 4; });
console.log(bytes.toString('base64'));
