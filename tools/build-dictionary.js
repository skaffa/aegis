// Builds the word dictionary that v7 tokens use for text, and prints it as base64.
// The decompressed content (words and levels) is part of the token format: changing it
// changes how text decodes, so a new dictionary needs a new format version. The compressed
// bytes may differ between zlib versions; that does not matter, the page only inflates them.
//
// Source: FrequencyWords by Hermit Dave (OpenSubtitles 2018 word counts), content CC BY-SA 4.0:
//   https://github.com/hermitdave/FrequencyWords  (content/2018/nl/nl_50k.txt and en/en_50k.txt)
// Usage:  node tools/build-dictionary.js <folder with nl_50k.txt and en_50k.txt>
//
// Words: the 10,000 most frequent per language, folded to A-Z (accents removed, anything else
// dropped). Each word's chance is the average of its two languages' shares, where a share is
// sqrt(count) over the language's total. It is stored as a 4-bit level l (weight
// round(16 * 2^(l/2)), see DICT_WEIGHTS in the page): l = round(15 + 2 log2(p / p_max)), at least 0.
//
// Layout (then deflate-raw, then base64):
//   "<word count>\n"
//   one line per word, sorted: <shared prefix with the previous word, 0-9><rest of the word>\n
//   the levels, two per byte, high nibble first, in the same order
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PER_LANGUAGE = 10000;
const dir = process.argv[2] || '.';
const fold = w => w.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function read(file) {
  const merged = new Map();
  for (const line of fs.readFileSync(path.join(dir, file), 'utf8').trim().split('\n')) {
    const [raw, count] = line.split(' ');
    const w = fold(raw);
    if (/^[A-Z]+$/.test(w)) merged.set(w, (merged.get(w) || 0) + Number(count));
  }
  return [...merged];            // insertion order follows the file: most frequent first
}

const share = new Map();
for (const list of [read('nl_50k.txt'), read('en_50k.txt')]) {
  const top = list.slice(0, PER_LANGUAGE);
  const total = top.reduce((a, [, c]) => a + Math.sqrt(c), 0);
  for (const [w, c] of top) share.set(w, (share.get(w) || 0) + 0.5 * Math.sqrt(c) / total);
}
const pMax = Math.max(...share.values());
const words = [...share.keys()].sort();
const levels = words.map(w => Math.max(0, Math.min(15, Math.round(15 + 2 * Math.log2(share.get(w) / pMax)))));

let text = words.length + '\n', prev = '';
for (const w of words) {
  let k = 0;
  while (k < 9 && k < prev.length && k < w.length && prev[k] === w[k]) k++;
  text += k + w.slice(k) + '\n';
  prev = w;
}
const packed = Buffer.alloc(Math.ceil(levels.length / 2));
levels.forEach((l, i) => { packed[i >> 1] |= i & 1 ? l : l << 4; });
const raw = Buffer.concat([Buffer.from(text, 'latin1'), packed]);
process.stdout.write(zlib.deflateRawSync(raw, { level: 9 }).toString('base64') + '\n');
