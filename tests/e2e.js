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
// Older-format tokens made before v6 (seed fixture-seed-2026, index FIX0K5, forged 01-01-2027 03:25:45 UTC).
const OLD = {
  seed: 'fixture-seed-2026',
  v5sticker: '56A12EA9A8D7DFF56A3550C91D5253301F4E16D17909DB41905D374667F13BAB78309446D6814684B69D08583EED6AC2A8795144EFFBA40414F5CA5DA244ADB6834F4686A733E132956A4E62B1991D2F0CBE8AFDB184ECF307093AB52DB42E7F40DE23AD3D309F073E7A745A9F7FCE675754F5E2B7338B5688FC7889070D7DE94E8D72927B9C455C3DBD23A74DC98835FC2A94CA2800F3BE92F36A8FBDD589E8C93DE0890BBB734BD27C91E29BAAB7FA3ED090920B66E4B251632A',
  s1classic: '0EEBE4268EFE62D6C081ADB7729AE78BBA5260B0EF53F19C81B68A96915DFF886074009B052FA71B434959C28E745F2A',
  s1sticker: 'CD9E189D9E3F6D595EDBC6631686E767550D202DAA9CE44AC80256C40BE1BDCE24F09D414C559DCC5A3E51973B50376D37F3DC2E2C96D9591BF7E6D04F0F0473B6F551A385C09A8989BF'
};
// Fixed v6 vectors: the same inputs must always give exactly these tokens (format, coder and letter model).
const V6_VECTOR = {
  classic: 'DF67852D6D4EB51E2911F0153A8B606778B03C78B23CD95658F570DD6221E7FFE0BF21949978F6AB5ABE363B07DFFA81',
  sticker: '21D7C820F2676C33EE350E3D969F756D42AC70340A152EF10687944C749CD3A89A8E1534818B84B7420CB5259F9288A1F03001A65DF8CB1FDD9542C9F1A7C7B65B3952A37583ED9619096482B22F18E9C7DFAAACD1229ABDCE09DB72BE91A82BC2FE450521942E5559CEA0A70DCA1D3A6A6C4B593847C4D90186151EDADC0D0AC2031697832F6BBEAE2C0985FC183D8B7039394E293FB1D14D5A6F630CDC68D6492DD9E03345F2BFA99D2400FF214E5457B0F23947577643E2F493',
  modelSha: 'f53aa95e7e21f9f17c509bb72440314a3e6939972d2dc7ab432e00fb1401112e'
};
const V6_CRC_XOR = 0x0014;
const SEED = 'Correct Horse Battery';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  -> ' + extra : ''));
  if (!cond) failures++;
};
function crc16(a) { let c = 0xFFFF; for (const b of a) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; }
const crcXor = hex => { const b = Buffer.from(hex, 'hex'), n = b.length; return crc16(b.subarray(0, n - 2)) ^ ((b[n - 2] << 8) | b[n - 1]); };
// Change a byte and fix the checksum the way the token's own version computes it.
function tamper(hex, byteIdx, xor) {
  const k = crcXor(hex);
  const b = Buffer.from(hex, 'hex'); const n = b.length;
  b[byteIdx] ^= xor;
  const c = crc16(b.subarray(0, n - 2)) ^ k; b[n - 2] = c >> 8; b[n - 1] = c & 0xFF;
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
  const unit = await p.evaluate(async () => {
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
    const same = (a, b) => a.length === b.length && a.every((f, i) => f.field.code === b[i].field.code && String(f.value) === String(b[i].value));
    let mismatches = 0, runs = 0, costErrors = 0, fitErrors = 0, maxGap = 0;
    for (let t = 0; t < 4000; t++) {
      const profile = PROFILES[t % PROFILES.length], stealth = t % 3 === 0;
      const ts = V6.TIME_EPOCH + rnd(V6.TIME_RANGE);
      const c = { forgeDay: forgeDayOf(ts) };
      const pool = [...FIELDS].sort(() => Math.random() - 0.5).slice(0, rnd(16));
      let entries = [];
      for (const f of pool) {
        let v = samples[f.type](c.forgeDay);
        if (f.type === 'date' && (v < 0 || v > 65535)) v = 0;
        const next = [...entries, { field: f, value: v }];
        if (measureFields(next, c, profile, stealth).fits) entries = next;
      }
      const sorted = [...entries].sort((a, b) => a.field.code - b.field.code);
      const w = fieldsWriter(entries, c);
      // the coder loses nothing: the body is as big as the ideal cost of its symbols
      const gap = Math.abs(log2Big(w.value(LAST_SECOND) + 1n) - Math.log2(V6.TIME_RANGE) - w.bits);
      maxGap = Math.max(maxGap, gap);
      if (gap > 0.001) costErrors++;
      // a set that fits must fit in the real body at any second
      const idx = BigInt(rnd(2 ** 31));
      const real = stealth ? fieldsWriter(entries, c, idx).value(timeOffset(ts)) : w.value(timeOffset(ts));
      if (real >= (stealth ? 1n << BigInt(stealthPtBits(profile)) : v6N(profile))) fitErrors++;
      const r = new AnsReader(real);
      const idxBack = stealth ? r.digit(INDEX_LIMIT) : idx;
      const back = decodeBodyV6(r, V6.CATALOGUE); runs++;
      if (back.timestamp !== ts || !same(back.fields, sorted) || idxBack !== idx) mismatches++;
    }
    res.roundtrip = { runs, mismatches, costErrors, fitErrors, maxGap: maxGap.toExponential(1) };
    // field-set numbers: dense and reversible for every size
    let setBad = 0;
    for (let t = 0; t < 5000; t++) {
      const n = rnd(16);
      const codes = [...Array(23).keys()].sort(() => Math.random() - .5).slice(0, n).sort((a, b) => a - b);
      const rank = setRank(codes);
      if (rank >= binom(23, n) || setUnrank(rank, n, 23).join() !== codes.join()) setBad++;
    }
    res.setBad = setBad;
    // the largest possible field set must fit the sticker
    const F = n => FIELDS.find(f => f.name === n);
    const full = ch => (ch + '.').repeat(15) + ch;
    const biggest = [['Version', full('V')], ['Serial / Batch', full('S')], ['Name / Label', full('N')], ['Note', full('O')], ['Text A', full('A')], ['Text B', full('B')],
      ['Number A', -SINT_MAX], ['Number B', SINT_MAX], ['Number C', -SINT_MAX], ['Internal ID', UINT_MAX], ['Project Type', UINT_MAX], ['Location', UINT_MAX],
      ['Quantity', UINT_MAX], ['Level / Tier', UINT_MAX], ['Amount', -SINT_MAX]].map(([n, v]) => ({ field: F(n), value: v }));
    const bm = measureFields(biggest, { forgeDay: 0 }, PROFILES[1], false), bs = measureFields(biggest, { forgeDay: 0 }, PROFILES[1], true);
    res.biggest = [bm.fits, bs.fits, +bm.used.toFixed(1), +bm.cap.toFixed(1)];
    res.caps = PROFILES.map(p => [p.id, p.hexLen, +measureFields([], { forgeDay: 0 }, p, false).cap.toFixed(1), +measureFields([], { forgeDay: 0 }, p, true).cap.toFixed(1)]);
    res.modelSha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(TEXT_MODEL_B64)))].map(x => x.toString(16).padStart(2, '0')).join('');
    // fixed vectors
    const ts = 1798761600 + 12345, fd = forgeDayOf(ts);
    const all = [
      { field: F('Internal ID'), value: 4242n }, { field: F('Version'), value: '2.1' },
      { field: F('Expiry Date'), value: fd + 730 }, { field: F('Valid From'), value: 30000 },
      { field: F('Name / Label'), value: 'JAN DE VRIES' }, { field: F('Amount'), value: -125050n },
      { field: F('Flag 2'), value: true }, { field: F('Number A'), value: -7n }, { field: F('Note'), value: 'SPARE PARTS - BATCH 7/2026' }];
    const small = all.filter(e => ['Internal ID', 'Version', 'Expiry Date', 'Name / Label', 'Flag 2', 'Number A'].includes(e.field.name));
    res.vectors = [await buildToken({ seed: 'fixture-seed-2026', index: 'FIX0K5', timestamp: ts, entries: small, profile: PROFILES[0] }),
                   await buildToken({ seed: 'fixture-seed-2026', index: 'FIX0K5', timestamp: ts, entries: all, profile: PROFILES[1] })];
    res.formats = { amount: TYPES.amount.format(-123456789n), amount2: TYPES.amount.format(5n), maxDate: DATE_MAX_TEXT };
    res.dateErr = [TYPES.date.parse('31-02-2027').error, TYPES.date.parse('31-12-2024').error, TYPES.date.parse('01-01-2025').value];
    return res;
  });
  console.log('unit:', JSON.stringify(unit));
  check('CRC-16/CCITT-FALSE check value 29B1', unit.crcCheck === '29b1');
  check('4000 random field sets round-trip (standard and stealth), size within 0.001 bit of ideal, fit holds at any second', unit.roundtrip.mismatches === 0 && unit.roundtrip.costErrors === 0 && unit.roundtrip.fitErrors === 0, JSON.stringify(unit.roundtrip));
  check('field-set numbers reversible for every size', unit.setBad === 0);
  check('field space: classic 253.8 (stealth 237.8), sticker 1365.8 (stealth 1365.8)', JSON.stringify(unit.caps) === JSON.stringify([['classic', 96, 253.8, 237.8], ['sticker', 374, 1365.8, 1365.8]]), JSON.stringify(unit.caps));
  check('largest field combination fits the sticker, standard and stealth', unit.biggest[0] && unit.biggest[1], JSON.stringify(unit.biggest));
  check('letter model table unchanged', unit.modelSha === V6_VECTOR.modelSha, unit.modelSha);
  check('v6 MIFARE vector unchanged', unit.vectors[0] === V6_VECTOR.classic, unit.vectors[0]);
  check('v6 sticker vector unchanged', unit.vectors[1] === V6_VECTOR.sticker, unit.vectors[1]);
  // The v6 checksum constant: no single wrong character and no swapped neighbours turn a token of one version into a valid token of the other.
  {
    const crc0 = a => { let c = 0; for (const b of a) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; };
    let hits = 0;
    for (const n of [48, 187]) {
      const syn = E => crc0(E.subarray(0, n - 2)) ^ ((E[n - 2] << 8) | E[n - 1]);
      const flip = (E, i, x) => { E[i >> 1] ^= (i & 1) ? x : x << 4; };
      for (let i = 0; i < 2 * n; i++) for (let x = 1; x < 16; x++) {
        const E = new Uint8Array(n); flip(E, i, x); if (syn(E) === V6_CRC_XOR) hits++;
        if (i + 1 < 2 * n) { const G = new Uint8Array(n); flip(G, i, x); flip(G, i + 1, x); if (syn(G) === V6_CRC_XOR) hits++; }
      }
    }
    check('v6/v5 checksum constant survives every single typo and swap', hits === 0, String(hits));
  }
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
  const meterUsed = async () => parseFloat(await meter());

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

  check('default 4 fields use 53.5 of 253.8 bits', (await meter()).startsWith('53.5 / 253.8 bits'), await meter());

  let r = await verify(LEGACY.token, LEGACY.seed);
  check('legacy 44-char token still verifies', r.includes('Verified') && r.includes('Internal ID: 101') && r.includes('Legacy'), oneLine(r));
  r = await verify(OLD_V4, 'aegis-test-seed-2026');
  check('previous v4 format refused', r.includes('Unsupported token format (v4)'), r);
  if (CARD.token) {
    r = await verify(CARD.token, CARD.seed);
    check('token on the test card verifies', r.includes('Verified') && r.includes('Name / Label: TEST CARD'), oneLine(r));
  }
  const oldExpect = ['Internal ID: 4242', 'Expiry Date: 31-12-2028', 'Name / Label: JAN DE VRIES', 'Flag 2: Yes', 'Forged 01-01-2027 '];   // time of day depends on the browser's time zone
  r = await verify(OLD.v5sticker, OLD.seed);
  check('v5 sticker token still verifies', [...oldExpect, 'Version: 2.1', 'Valid From: 21-02-2107', 'Amount: -1.250,50', 'Number A: -7', 'Note: SPARE PARTS - BATCH 7/2026', '374 characters · NFC sticker'].every(x => r.includes(x)), oneLine(r));
  r = await verify(OLD.s1classic, OLD.seed);
  check('stealth v1 MIFARE token still verifies', [...oldExpect, 'Key index: FIX0K5', '96 characters · stealth'].every(x => r.includes(x)), oneLine(r));
  r = await verify(OLD.s1sticker, OLD.seed);
  check('stealth v1 sticker token still verifies', [...oldExpect, 'Note: SPARE PARTS - BATCH 7/2026', 'Key index: FIX0K5'].every(x => r.includes(x)), oneLine(r));
  r = await verify(V6_VECTOR.classic, OLD.seed);
  check('v6 vector verifies with its fields', [...oldExpect, 'Version: 2.1', 'Number A: -7', '96 characters · MIFARE Classic sector'].every(x => r.includes(x)), oneLine(r));

  await p.fill('#genKey', SEED);
  let tok = await forge();
  check('token: 96 hex with the v6 checksum', /^[0-9A-F]{96}$/.test(tok) && crcXor(tok) === V6_CRC_XOR, tok);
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
  check('stealth switch on, MIFARE field space 237.8', await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true' && (await meter()).startsWith('53.5 / 237.8'), await meter());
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
  check('stealth sticker field space 1365.8', (await meter()).includes('/ 1365.8 bits'), await meter());
  const stLens = new Set();
  for (let i = 0; i < 5; i++) stLens.add((await forge()).length);
  const sst = await p.evaluate(() => currentToken);
  check('stealth sticker length varies, never the standard 374', stLens.size > 1 && ![...stLens].includes(374) && [...stLens].every(l => l >= 38 && l % 2 === 0), [...stLens].join(','));
  r = await verify(sst, SEED);
  check('stealth sticker token verifies', r.includes('Verified') && r.includes(`${sst.length} characters · stealth`), oneLine(r));
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  await p.click('#stealthBtn');
  tok = await forge();
  check('stealth off: standard v6 token again', /^[0-9A-F]{96}$/.test(tok) && crcXor(tok) === V6_CRC_XOR && (await meter()).startsWith('53.5 / 253.8'), tok);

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
  check('sticker selected, meter max 1365.8', (await meter()).includes('/ 1365.8 bits'), await meter());
  while (await p.$('.field-row')) await p.click('.field-row .field-remove');
  const fullText = ch => (ch + '.').repeat(15) + ch;          // 31 chars, forces the full alphabet
  for (const [n, v] of [['Version', fullText('V')], ['Serial / Batch', fullText('S')], ['Name / Label', fullText('N')], ['Note', fullText('O')], ['Text A', fullText('A')], ['Text B', fullText('B')],
                        ['Number A', '-2147483647'], ['Number B', '2147483647'], ['Number C', '-2147483647'], ['Internal ID', '4294967294'], ['Project Type', '4294967294'], ['Location', '4294967294'],
                        ['Quantity', '4294967294'], ['Level / Tier', '4294967294'], ['Amount', '-21474836,47']]) await add(n, v);
  check('largest possible fields fill 1362.6 / 1365.8', (await meter()).startsWith('1362.6 / 1365.8'), await meter());
  tok = await forge();
  check('sticker token is 374 hex with the v6 checksum', /^[0-9A-F]{374}$/.test(tok) && crcXor(tok) === V6_CRC_XOR, String(tok.length));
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
