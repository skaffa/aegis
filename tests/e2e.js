// End-to-end test for index.html. Run from the repo root:  node tests/e2e.js
// Needs Playwright with Chromium (npm install --no-save playwright && npx playwright install chromium).
// Set SHOT_DIR=<folder> to also save desktop and phone screenshots.
const path = require('path');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html');
// Made by the original (pre-rework) page with seed "legacy-seed", defaults (ID 101, ver 1.0, type 10, loc 1).
const LEGACY = { token: 'EB98E899E99E5235178060F38CF91DA411C4D28ADF26', seed: 'legacy-seed' };
// A v4 token (previous format, never issued): must be refused as unsupported.
const OLD_V4 = '4C3D7BB2A85B11B6ED12CA7EB812505BDCA39F46282F59409D79930DAEC3A3DE55194E8BE6E74C80893584E2779C22BF';
// The v5 test token written to sector 15 of the test MIFARE card (seed aegis-test-seed-2026, index TEST01).
const CARD = { token: '565F644427015E623576E846A7303AD85CD59D646301403F6D6A004727625E941DA684A30DA2EE33D1A34A667FF37CF4', seed: 'aegis-test-seed-2026' };
const SEED = 'Correct Horse Battery';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  -> ' + extra : ''));
  if (!cond) failures++;
};
function crc16(a) { let c = 0xFFFF; for (const b of a) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; }
function tamper(hex, byteIdx, xor) {
  const b = Buffer.from(hex, 'hex'); const n = b.length;
  b[byteIdx] ^= xor;
  const c = crc16(b.subarray(0, n - 2)); b[n - 2] = c >> 8; b[n - 1] = c & 0xFF;
  return b.toString('hex').toUpperCase();
}
const oneLine = s => s.replace(/\n/g, ' | ');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const nativeDialogs = []; p.on('dialog', d => { nativeDialogs.push(d.type()); d.dismiss(); });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(PAGE);

  // ---------------- unit checks inside the page ----------------
  const unit = await p.evaluate(() => {
    const res = {};
    res.crcCheck = calcCRC16(new TextEncoder().encode('123456789')).toString(16);
    const rnd = n => Math.floor(Math.random() * n);
    const randText = () => {
      const pools = [TEXT_MODES[0], TEXT_MODES[1], TEXT_MODES[2], TEXT_ALPHABET];
      const pool = pools[rnd(4)]; const len = 1 + rnd(31);
      let s = ''; for (let i = 0; i < len; i++) s += pool[rnd(pool.length)];
      return s.trim() || 'A';
    };
    const samples = {
      uint: () => [0n, 15n, 16n, 271n, 272n, 65807n, 65808n, UINT_MAX, BigInt(rnd(2 ** 31))][rnd(9)],
      sint: () => [0n, -1n, 1n, SINT_MAX, -SINT_MAX, BigInt(rnd(2 ** 31)) - SINT_MAX][rnd(6)],
      amount: () => [0n, -1250n, 1n, SINT_MAX, -SINT_MAX][rnd(5)],
      date: forgeDay => [0, 65535, rnd(65536), Math.max(0, forgeDay - 256), forgeDay - 257, forgeDay + 3839, forgeDay + 3840, forgeDay][rnd(8)],
      text: randText, flag: () => true
    };
    let mismatches = 0, runs = 0, bitErrors = 0;
    for (let t = 0; t < 4000; t++) {
      const profile = PROFILES[t % PROFILES.length];
      const ts = 1735689600 + rnd(2 ** 31);               // from 2025 on
      const c = { forgeDay: forgeDayOf(ts) };
      const pool = [...FIELDS].sort(() => Math.random() - 0.5).slice(0, rnd(16));
      let entries = [];
      for (const f of pool) {
        let v = samples[f.type](c.forgeDay);
        if (f.type === 'date' && (v < 0 || v > 65535)) v = 0;
        const next = [...entries, { field: f, value: v }];
        if (fieldsBits(next, c) <= profile.fieldBits) entries = next;
      }
      // bit accounting must match what is actually written
      const sorted = [...entries].sort((a, b) => a.field.code - b.field.code);
      const w = new BitWriter();
      w.write(setRank(sorted.map(e => e.field.code)), setBits(sorted.length, FIELDS.length));
      for (const e of sorted) TYPES[e.field.type].write(w, e.value, c);
      if (w.bits !== fieldsBits(entries, c)) bitErrors++;
      const back = decodeFields(encodeFields(ts, entries, profile), profile); runs++;
      const same = back.timestamp === ts && back.fields.length === sorted.length &&
        back.fields.every((f, i) => f.field.code === sorted[i].field.code && String(f.value) === String(sorted[i].value));
      if (!same) mismatches++;
    }
    res.roundtrip = { runs, mismatches, bitErrors };
    // field-set numbers: dense and reversible for every size
    let setBad = 0;
    for (let t = 0; t < 5000; t++) {
      const n = rnd(16);
      const codes = [...Array(23).keys()].sort(() => Math.random() - .5).slice(0, n).sort((a, b) => a - b);
      const rank = setRank(codes);
      if (rank >= binom(23, n) || setUnrank(rank, n, 23).join() !== codes.join()) setBad++;
    }
    res.setBad = setBad;
    // largest possible field set must fit the sticker exactly as designed
    const maxCost = { uint: 34, sint: 34, amount: 34, date: 17, text: textBits('A.'.repeat(15) + 'A'), flag: 0 };
    let maxBits = 0;
    for (let n = 0; n <= 15; n++) {
      const costs = FIELDS.map(f => maxCost[f.type]).sort((a, b) => b - a);
      maxBits = Math.max(maxBits, setBits(n, 23) + costs.slice(0, n).reduce((a, b) => a + b, 0));
    }
    res.maxFieldBits = maxBits;
    res.profiles = PROFILES.map(p => [p.id, p.hexLen, p.fieldBits]);
    res.formats = { amount: TYPES.amount.format(-123456789n), amount2: TYPES.amount.format(5n), maxDate: DATE_MAX_TEXT };
    res.dateErr = [TYPES.date.parse('31-02-2027').error, TYPES.date.parse('31-12-2024').error, TYPES.date.parse('01-01-2025').value];
    return res;
  });
  console.log('unit:', JSON.stringify(unit));
  check('CRC-16/CCITT-FALSE check value 29B1', unit.crcCheck === '29b1');
  check('4000 random field sets round-trip, bit counts exact', unit.roundtrip.mismatches === 0 && unit.roundtrip.bitErrors === 0, JSON.stringify(unit.roundtrip));
  check('field-set numbers reversible for every size', unit.setBad === 0);
  check('profiles: classic 96/248, sticker 374/1360', JSON.stringify(unit.profiles) === JSON.stringify([['classic', 96, 248], ['sticker', 374, 1360]]), JSON.stringify(unit.profiles));
  check('largest field combination (1357 bits) fits the sticker, 1 byte less would not', unit.maxFieldBits === 1357 && 1357 > 1360 - 8, String(unit.maxFieldBits));
  check('Dutch amount format', unit.formats.amount === '-1.234.567,89' && unit.formats.amount2 === '0,05');
  check('date validation', unit.dateErr[0] === 'not a real date' && /range/.test(unit.dateErr[1]) && unit.dateErr[2] === 0);

  // ---------------- UI ----------------
  // The result panel as plain lines: status title and text, notes, "Field: value" rows, meta line.
  const out = () => p.evaluate(() => {
    const o = document.getElementById('verOutput');
    return [...o.querySelectorAll('.status strong, .status span, .note, .record div, .meta, .legacy')]
      .map(n => n.matches('.record div') ? `${n.querySelector('dt').textContent}: ${n.querySelector('dd').textContent}` : n.textContent).join('\n');
  });
  // Verifying happens in the Decode view; afterwards we go back to Encode, where the rest of the test works.
  async function verify(token, seed) {
    await p.click('#tabDecode');
    await p.fill('#verInput', token); await p.fill('#verKey', seed); await p.click('#verBtn');
    await p.waitForFunction(() => !document.getElementById('verBtn').disabled); await p.waitForTimeout(30);
    const text = await out();
    await p.click('#tabEncode');
    return text;
  }
  async function forge() {
    await p.click('#genBtn'); await p.waitForFunction(() => !document.getElementById('genBtn').disabled);
    return p.evaluate(() => currentToken);
  }
  async function add(name, value) {
    await p.click('#addFieldBtn');
    await p.click(`#addFieldMenu [role=menuitem]:has-text("${name}")`);
    if (value !== undefined) await p.keyboard.type(value);
  }
  const removeField = name => p.click(`.field-remove[aria-label="Remove ${name}"]`);
  const inputOf = name => p.locator(`.field-row:has(.field-name:text-is("${name}")) input, .field-row:has(label:has-text("${name}")) input`).first();
  const meter = () => p.innerText('#meterText');
  const meterUsed = async () => parseInt(await meter(), 10);

  // Encode / Decode tabs
  const visible = () => p.evaluate(() => ['genSection', 'verSection'].filter(id => !document.getElementById(id).hidden).join());
  check('starts in Encode view, Decode hidden', await visible() === 'genSection');
  await p.click('#tabDecode');
  check('Decode tab shows only the verifier', await visible() === 'verSection' && await p.evaluate(() => location.hash) === '#decode');
  await p.keyboard.press('ArrowLeft');
  check('arrow key switches tabs and moves focus', await visible() === 'genSection' && await p.evaluate(() => document.activeElement.id) === 'tabEncode');
  await p.click('#tabDecode'); await p.reload();
  check('reload keeps the Decode view', await visible() === 'verSection');
  await p.click('#tabEncode');

  // Theme: dark by default, light toggle remembered across reloads
  const scheme = () => p.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  check('dark mode by default', await scheme() === 'dark');
  await p.click('#themeBtn');
  check('toggle switches to light', await scheme() === 'light' && await p.getAttribute('#themeBtn', 'aria-label') === 'Switch to dark mode');
  await p.reload();
  check('light mode remembered after reload', await scheme() === 'light');
  await p.click('#themeBtn');
  check('toggle back to dark', await scheme() === 'dark' && await p.evaluate(() => localStorage.getItem('aegis-theme')) === null);

  check('default 4 fields use 55 bits', (await meter()).startsWith('55 / 248'), await meter());

  let r = await verify(LEGACY.token, LEGACY.seed);
  check('legacy 44-char token still verifies', r.includes('Verified') && r.includes('Internal ID: 101') && r.includes('Legacy'), oneLine(r));
  r = await verify(OLD_V4, 'aegis-test-seed-2026');
  check('previous v4 format refused', r.includes('Unsupported token format (v4)'), r);
  if (CARD.token) {
    r = await verify(CARD.token, CARD.seed);
    check('token on the test card verifies', r.includes('Verified') && r.includes('Name / Label: TEST CARD'), oneLine(r));
  }

  await p.fill('#genKey', SEED);
  let tok = await forge();
  check('token: 96 hex, starts with 5', /^5[0-9A-F]{95}$/.test(tok), tok);
  check('token shown 6 groups per line (4 lines)', await p.$$eval('#genOutput .token-group', g => new Set(g.map(x => x.offsetTop)).size) === 4);
  r = await verify(tok, SEED);
  check('default fields verify', ['Internal ID: 101', 'Version: 1.0', 'Project Type: 10', 'Location: 1', '96 characters · MIFARE Classic sector'].every(s => r.includes(s)), oneLine(r));

  // Reminder to forge again after changes
  const stale = () => p.evaluate(() => document.getElementById('tokenCard').classList.contains('stale'));
  const genLabel = () => p.innerText('#genBtn');
  check('fresh token is not marked out of date', !(await stale()) && await genLabel() === 'Forge token');
  const tokenTop = () => p.evaluate(() => document.getElementById('genOutput').getBoundingClientRect().top);
  const topBefore = await tokenTop();
  await inputOf('Location').fill('2');
  check('changing a value marks the token out of date', await stale() && await genLabel() === 'Forge again' && (await p.innerText('#staleTag')) === 'Changed since forging');
  check('the out-of-date label does not move the token', await tokenTop() === topBefore);
  check('header tooltips open below the button', await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('themeBtn'), '::after').top) > document.getElementById('themeBtn').offsetHeight));
  await inputOf('Location').fill('1');
  check('changing it back clears the mark', !(await stale()) && await genLabel() === 'Forge token');
  await p.click('#stealthBtn');
  check('stealth switch marks it out of date', await stale());
  await p.click('#stealthBtn');
  check('stealth off again clears it', !(await stale()));
  await p.fill('#genKeyIdx', 'ZZZ999');
  check('key index change marks it out of date', await stale());
  await p.fill('#genKeyIdx', 'A2B3C4');
  await add('Flag 1');
  check('adding a field marks it out of date', await stale());
  await removeField('Flag 1');
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  check('card type change marks it out of date', await stale());
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  await p.fill('#genKey', SEED + '!');
  check('seed change marks it out of date', await stale());
  await forge();
  check('forging again clears the mark', !(await stale()) && await genLabel() === 'Forge token');
  await p.fill('#genKey', SEED); await forge();
  check('index detected', (await p.innerText('#detIdxText')) === 'A2B3C4');

  // ---------------- stealth mode ----------------
  const flipHex = (t, i) => t.slice(0, i) + (parseInt(t[i], 16) ^ 6).toString(16).toUpperCase() + t.slice(i + 1);
  await p.click('#stealthBtn');
  check('stealth switch on, MIFARE field space 236', await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true' && (await meter()).startsWith('55 / 236'), await meter());
  const st1 = await forge(), st2 = await forge();
  check('stealth token: 96 hex, differs every time', /^[0-9A-F]{96}$/.test(st1) && st1 !== st2);
  check('write hint says stealth', (await p.innerText('#writeHint')).includes('stealth'));
  await p.click('#tabDecode'); await p.fill('#verKey', ''); await p.fill('#verInput', st1); await p.waitForTimeout(100);
  const stIdxBefore = await p.innerText('#detIdxText');
  await p.click('#verBtn'); await p.waitForTimeout(50);
  const stNoSeed = await out(); await p.click('#tabEncode');
  check('stealth: no index and no verdict without the seed', stIdxBefore === '—' && stNoSeed.includes('only be checked with the seed'), stNoSeed);
  r = await verify(st1, SEED);
  check('stealth token verifies with the seed', ['Verified', 'Internal ID: 101', 'Location: 1', 'Key index: A2B3C4', '96 characters · stealth'].every(x => r.includes(x)) && !r.includes('Typo'), oneLine(r));
  r = await verify(flipHex(st1, 40), SEED);
  check('stealth typo repaired and reported', r.includes('Verified') && r.includes('Typo fixed: character 41'), oneLine(r));
  check('stealth typo in salt not repaired', (await verify(flipHex(st1, 2), SEED)).includes('wrong seed'));
  check('stealth wrong seed fails', (await verify(st1, 'wrong seed')).includes('wrong seed'));
  check('stealth two typos fail', (await verify(flipHex(flipHex(st1, 30), 70), SEED)).includes('wrong seed'));
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  check('stealth sticker field space 1364', (await meter()).includes('/ 1364 bits'), await meter());
  const stLens = new Set();
  for (let i = 0; i < 5; i++) stLens.add((await forge()).length);
  const sst = await p.evaluate(() => currentToken);
  check('stealth sticker length varies, never the standard 374', stLens.size > 1 && ![...stLens].includes(374) && [...stLens].every(l => l >= 38 && l % 2 === 0), [...stLens].join(','));
  r = await verify(sst, SEED);
  check('stealth sticker token verifies', r.includes('Verified') && r.includes(`${sst.length} characters · stealth`), oneLine(r));
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  await p.click('#stealthBtn');
  check('stealth off: standard token again', /^5[0-9A-F]{95}$/.test(await forge()) && (await meter()).startsWith('55 / 248'));

  // custom menu
  await p.click('#addFieldBtn');
  check('menu lists the 19 unused fields', await p.$eval('#addFieldMenu', m => !m.hidden && m.querySelectorAll('[role=menuitem]').length === 19));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Escape');
  check('Escape closes menu, focus returns', await p.evaluate(() => document.getElementById('addFieldMenu').hidden && document.activeElement.id === 'addFieldBtn'));

  await add('Number A', '-42');
  await add('Expiry Date', '31-12-2030');
  await add('Amount', '-12.5');
  await add('Flag 1');
  await add('Name / Label', 'jan de Vries!');
  check('rows kept in list order', JSON.stringify(await p.$$eval('.field-row .field-name', n => n.map(x => x.firstChild.textContent))) ===
    JSON.stringify(['Internal ID', 'Version', 'Project Type', 'Location', 'Expiry Date', 'Name / Label', 'Amount', 'Flag 1', 'Number A']));
  check('text uppercased and filtered', (await inputOf('Name / Label').inputValue()) === 'JAN DE VRIES');
  check('amount dot becomes comma', (await inputOf('Amount').inputValue()) === '-12,5');
  tok = await forge();
  r = await verify(tok, SEED);
  check('all field types verify', ['Expiry Date: 31-12-2030', 'Amount: -12,50', 'Flag 1: Yes', 'Number A: -42', 'Name / Label: JAN DE VRIES', 'Internal ID: 101'].every(s => r.includes(s)), oneLine(r));
  check('Forged in Dutch format', /Forged \d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}/.test(r));
  check('grouped multi-line lowercase paste verifies', (await verify(tok.match(/.{24}/g).map(l => l.match(/.{4}/g).join(' ')).join('\n').toLowerCase(), SEED)).includes('Verified'));

  // tampering / typos
  check('wrong seed fails', (await verify(tok, 'wrong seed')).includes('Wrong seed'));
  for (const [i, x] of [[1, 0x01], [3, 0x20], [20, 0x08], [40, 0x80], [45, 0x01]]) {
    r = await verify(tamper(tok, i, x), SEED);
    check(`tamper byte ${i} (CRC fixed) rejected`, /Not verified/.test(r), r);
  }
  check('typo caught by CRC-16', (await verify(tok.slice(0, 50) + (tok[50] === 'A' ? 'B' : 'A') + tok.slice(51), 'x')).includes('Checksum failed'));
  if (tok[30] !== tok[31]) check('adjacent swap caught by CRC-16', (await verify(tok.slice(0, 30) + tok[31] + tok[30] + tok.slice(32), 'x')).includes('Checksum failed'));
  check('length error', (await verify(tok.slice(0, 90), 'x')).includes('this one has 90'));
  check('non-hex error', (await verify(tok.slice(0, 95) + 'Z', 'x')).includes('Only 0–9 and A–F'));

  // validation + overflow
  await inputOf('Expiry Date').fill('31-02-2031');
  await p.click('#genBtn');
  check('invalid date blocked inline', (await p.innerText('#genError')).includes('Expiry Date: not a real date'));
  await inputOf('Expiry Date').fill('31-12-2030');
  await add('Note', 'X'.repeat(31)); await add('Text A', 'Y.'.repeat(15) + 'Y');
  check('meter flags overflow', await p.$eval('#meter', m => m.classList.contains('over')), await meter());
  await p.click('#genBtn');
  check('overflow blocks forging', (await p.innerText('#genError')).includes('Remove or shorten a field'));
  await removeField('Text A'); await removeField('Note');
  await add('Note', 'ABCDEFG');
  check('back under the limit after removing', !(await p.$eval('#meter', m => m.classList.contains('over'))), await meter());
  tok = await forge();
  r = await verify(tok, SEED);
  check('10-field token verifies', r.includes('Note: ABCDEFG') && r.includes('Name / Label: JAN DE VRIES'), oneLine(r));

  // 15 fields, incl. a date far in the past (absolute encoding) and a hex-mode text
  await removeField('Note'); await removeField('Name / Label');
  for (const [n, v] of [['Flag 2'], ['Flag 3'], ['Flag 4'], ['Valid From', '01-01-2025'], ['Quantity', '5'], ['Level / Tier', '3'], ['Serial / Batch', 'A1B2']]) await add(n, v);
  const count = await p.$$eval('.field-row', x => x.length);
  check('add button disabled at 15 fields', count === 15 && await p.$eval('#addFieldBtn', b => b.disabled), `${count} ${await meter()}`);
  tok = await forge();
  r = await verify(tok, SEED);
  check('15-field token verifies', ['Flag 4: Yes', 'Quantity: 5', 'Valid From: 01-01-2025', 'Serial / Batch: A1B2', 'Level / Tier: 3', 'Amount: -12,50', 'Expiry Date: 31-12-2030'].every(x => r.includes(x)), oneLine(r));

  // ---------------- sticker size ----------------
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  check('sticker selected, meter max 1360', (await meter()).includes('/ 1360 bits'), await meter());
  while (await p.$('.field-row')) await p.click('.field-row .field-remove');
  const fullText = ch => (ch + '.').repeat(15) + ch;          // 31 chars, forces the full alphabet
  for (const [n, v] of [['Version', fullText('V')], ['Serial / Batch', fullText('S')], ['Name / Label', fullText('N')], ['Note', fullText('O')], ['Text A', fullText('A')], ['Text B', fullText('B')],
                        ['Number A', '-2147483647'], ['Number B', '2147483647'], ['Number C', '-2147483647'], ['Internal ID', '4294967294'], ['Project Type', '4294967294'], ['Location', '4294967294'],
                        ['Quantity', '4294967294'], ['Level / Tier', '4294967294'], ['Amount', '-21474836,47']]) await add(n, v);
  check('largest possible fields fill 1357 / 1360', (await meter()).startsWith('1357 / 1360'), await meter());
  tok = await forge();
  check('sticker token is 374 hex, starts with 5', /^5[0-9A-F]{373}$/.test(tok), String(tok.length));
  check('write hint says NDEF Text record', (await p.innerText('#writeHint')).includes('NDEF Text record'));
  r = await verify(tok, SEED);
  check('maximal sticker token verifies', r.includes('Note: ' + fullText('O')) && r.includes('Number A: -2147483647') && r.includes('Amount: -21.474.836,47') && r.includes('374 characters · NFC sticker'), oneLine(r));
  for (const [i, x] of [[2, 0x10], [100, 0x01], [180, 0x80]]) check(`sticker tamper byte ${i} rejected`, /Not verified/.test(await verify(tamper(tok, i, x), SEED)));
  check('sticker typo caught by CRC', (await verify(tok.slice(0, 200) + (tok[200] === 'A' ? 'B' : 'A') + tok.slice(201), 'x')).includes('Checksum failed'));
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  check('back to classic shows overflow', await p.$eval('#meter', m => m.classList.contains('over')));
  await p.click('#genBtn');
  check('overflow message suggests larger card type', (await p.innerText('#genError')).includes('larger card type'));
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  await forge();

  await p.click('#copyBtn');
  check('copy gives 374 chars, no spaces', /^[0-9A-F]{374}$/.test(await p.evaluate(() => navigator.clipboard.readText())));
  check('copy shows custom toast', (await p.innerText('#toast')).includes('copied'));
  await p.fill('#genKey', 'enter'); await p.press('.field-row input >> nth=0', 'Enter');
  await p.waitForFunction(() => !document.getElementById('genBtn').disabled);
  check('Enter in a field input forges', true);
  check('all inputs labelled', await p.$$eval('input, textarea', ins => ins.every(i => document.querySelector(`label[for="${i.id}"]`))));

  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/desktop.png', fullPage: true });
  await p.setViewportSize({ width: 375, height: 800 });
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/mobile.png', fullPage: true });
  check('mobile: no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= 375));
  check('no native dialogs', nativeDialogs.length === 0, nativeDialogs.join(','));
  check('no page errors', errors.length === 0, errors.join(';'));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})();
