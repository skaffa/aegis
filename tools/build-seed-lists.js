// Builds the word lists of the seed strength estimate and the passphrase generator, and prints
// them as base64 (SEED_LISTS_B64 in index.html). They are not part of any token format: changing
// them changes only the strength shown and the phrases generated.
//
// Sources:
//   Common passwords: the "passwords" frequency list of zxcvbn (30,000 passwords, most common
//     first). zxcvbn: Copyright (c) 2012-2016 Dan Wheeler and Dropbox, Inc., MIT license. Read
//     here from its Python port on PyPI, zxcvbn 4.5.0 (Copyright (c) 2016 Daniel Wolf, MIT
//     license), file zxcvbn/frequency_lists.py.
//   Passphrase words: EFF's short wordlist #1 (1,296 words of 3 to 5 letters, one of them "yo-yo"; Electronic Frontier
//     Foundation, 2016, Creative Commons Attribution license, https://www.eff.org/dice), one word
//     per line, for example xkcdpass's xkcdpass/static/eff-short.
// Usage:  node tools/build-seed-lists.js <frequency_lists.py> <EFF short wordlist file>
//
// Passwords kept: of the 10,000 most common, the first 1,000 (so that they are named as common
// passwords) and those that the page's own estimate rates at 24 bits or more without this list.
// It already rates the others very weak, from their words, keyboard runs, sequences, repeats and
// dates. Each is stored with its rank as a level
// l = floor(log2(rank)) (rank 1 is level 0, ranks 8,192 to 10,000 level 13); the page counts it as
// 2^(l + 0.5) guesses. The estimate is read from index.html: build again after changing it.
//
// Layout (then deflate-raw, then base64):
//   "<password count>\n", one line per password, sorted: <shared prefix with the previous
//   password, 0-9><rest>\n (as in the text dictionary), then the levels, two per byte, high
//   nibble first; then "<word count>\n" and the EFF words, front-coded the same way.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const TOP = 10000, KEEP_TOP = 1000, KEEP_FROM_BITS = 24;
const [listsFile, effFile] = process.argv.slice(2);
if (!listsFile || !effFile) {
  console.error('Usage: node tools/build-seed-lists.js <frequency_lists.py> <EFF short wordlist file>');
  process.exit(1);
}

// The passwords list is one comma-separated string in the Python file.
const py = fs.readFileSync(listsFile, 'utf8');
const m = /"passwords":\s*"([^"]*)"/.exec(py);
if (!m) throw new Error('No passwords list in ' + listsFile);
const passwords = m[1].split(',').slice(0, TOP);
const eff = fs.readFileSync(effFile, 'utf8').split(/\r?\n/).map(w => w.trim()).filter(Boolean);
if (eff.length !== 1296 || eff.some(w => !/^[a-z][a-z-]{1,3}[a-z]$/.test(w))) throw new Error('Expected 1,296 words of 3 to 5 letters');
if (passwords.some(p => !/^[\x21-\x7e]{1,20}$/.test(p))) throw new Error('Unexpected characters in the passwords');

// The page's dictionary and estimate, run here as they run in the page.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('Not found in index.html: ' + a); return html.slice(i, j); };
const source = html.match(/const TEXT_DICT_B64 = '[^']*';/)[0] + '\n' + html.match(/const DICT_WEIGHTS = \[[^\]]*\];/)[0] +
  '\nlet DICT = null;\n' + cut('async function loadDictionary()', 'const TEXT_READY') +
  cut('/* ---------------- Seed strength', '/* ---------------- UI helpers');
const page = new Function(source + '\nreturn { loadDictionary, getDict: () => DICT, rankSeedWords, estimateSeed, setRanked: r => { seedRanked = r; } };')();

(async () => {
  await page.loadDictionary();
  page.setRanked(page.rankSeedWords(page.getDict(), [], eff));
  const kept = passwords.map((p, i) => [p, i + 1]).filter(([p, rank]) => rank <= KEEP_TOP || page.estimateSeed(p).bits >= KEEP_FROM_BITS);
  kept.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

  const frontCoded = words => {
    let text = words.length + '\n', prev = '';
    for (const w of words) {
      let k = 0;
      while (k < 9 && k < prev.length && k < w.length && prev[k] === w[k]) k++;
      text += k + w.slice(k) + '\n';
      prev = w;
    }
    return Buffer.from(text, 'latin1');
  };
  const levels = Buffer.alloc(Math.ceil(kept.length / 2));
  kept.forEach(([, rank], i) => { levels[i >> 1] |= Math.floor(Math.log2(rank)) << (i & 1 ? 0 : 4); });
  const raw = Buffer.concat([frontCoded(kept.map(k => k[0])), levels, frontCoded(eff)]);
  process.stdout.write(zlib.deflateRawSync(raw, { level: 9 }).toString('base64') + '\n');
  console.error(`${kept.length} of the ${TOP} most common passwords kept, ${eff.length} EFF words`);
})();
