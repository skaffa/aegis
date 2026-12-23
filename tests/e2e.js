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
// Sector 15 of the test MIFARE card (seed aegis-test-seed-2026, index TEST01): the v7 token written on 23-12-2026,
// read back from the card, and the v5 token it held before (same fields).
const CARD = { token: 'B2E208ED80A9E0CF475B52037CD61C40D9E1508641E1F248E0C39365A040926B531E6638EB5F9F4117D04A1F3A0AB857', seed: 'aegis-test-seed-2026' };
const CARD_V5 = '565F644427015E623576E846A7303AD85CD59D646301403F6D6A004727625E941DA684A30DA2EE33D1A34A667FF37CF4';
const CARD_FIELDS = ['Internal ID: 101', 'Version: 1.0', 'Project Type: 10', 'Location: 1', 'Expiry Date: 31-12-2027', 'Name / Label: TEST CARD'];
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
// Fixed v7 vectors: same inputs as V6_VECTOR; any change to the format, coder, text model or dictionary shows here.
const V7_VECTOR = {
  classic: '1A5D368FD6AFCFE8A528D12DD80EDE4364DFE5ADBD93408E7D58777964FD35F50405415CBA991575D6B5B3BA586BB7E1',
  sticker: 'EBA2BD2635CE0516BD1CFEBA0405AEF4D337DEBF73208F6346434E9B13C01EDCECB2C99C0498DA6D20BDC334B94A22682D595670DB84FA8F1F61EEBE9BBB3025D285BFA68B7062562F1A8B96AF521792E75789204C582606FDA064349CBC6657B280B4CB09B7B5047F9A25ECBDF54BEC81A52F998297609B4AC69E28166C27A8A88ABB49902165C71DFA809D62DBD8FCD476CCB2B0ED8BE555600DBE1933069F398E82498B429FF4C82B31B769EC8567E044054DD803B79A3368DA',
  dictSha: '656b5970f716c940b9310fa85f2514030ddc1715ad5e32b6b4cf6aae300ad910'
};
const V7_CHECK = { 96: [5071n, 18n], 374: [13305n, 25n] };      // hex length: modulus, remainder
// Fixed v8 vectors (changed advanced settings): same seed, time and fields as V7_VECTOR (small: MIFARE, all: sticker).
const V8_VECTOR = [
  { profile: 'classic', settings: { kdf: 2, ec: 0, seal: 1, idx: 1 }, index: 'FX0K',
    token: '7FEBD739B25C3AAAAB79FD611DACCAA25C93C76DB7FDA17824CA38A92749DB30A1DCEB01CBF326FD5C6793229A04B535' },
  { profile: 'classic', settings: { kdf: 0, ec: 1, seal: 0, idx: 0 }, index: 'FIX0K5',
    token: '0256D6687FFBB23C2ABE4145402BFFFADCE953CF7BDEBB0D4DA3F2A4869A857DBF1A36355BA509753C5BBCE752F04306' },
  { profile: 'sticker', settings: { kdf: 1, ec: 1, seal: 2, idx: 2 }, index: 'FIX0K5AB',
    token: '63F346405092743109F8D324CEC9363E8F94A38A0387BEA85E789F4B7487F581C43F8AB79DDF7FFDE51CED89CA32FF5288198C4CB05700703AF6E86AD9AB7714274480D0A23E978C51D653DFC97697835756076D87AB66856E9D147093F39A1CF8E38588AF262B0DF8FE59BF9B4312CF97F930903188C243ECB3CEE4D0CBBE2EA256C5090EA8EC757AAFE78F17153127CB14A4AFE74C94E6310B21855CFCE70B237A332780121DF3B05A9B263E40F87A746E3EAD6D4E1DA88A7692' },
  { profile: 'sticker', settings: { kdf: 0, ec: 0, seal: 2, idx: 0 }, index: 'FIX0K5',
    token: '20293CBB6CAC12002948D994F0B411F8243BADF51A01034AF47E2FC30C283B6EAE675017FF988A93164C6CD6EA02CC9C5EEB8509343D5AC314D20CF07B7C7938424DAE854C5CBB691C98BB16B3CC270653642DC175008518D485CE8FD3D7A1E2584ADDB7C26FB2EC1E14BD686FFD6850C6C787308748BE92C918D656DF9179AB08C642DE3761F5B6EAE10984F9B1F8276C5767011DF98BC6624DBD0F065AD0064FF20375845BEC7DE026F49928B40C161B5CA9F8D00C1853A86D16' },
  { profile: 'classic', settings: { kdf: 3, ec: 0, seal: 0, idx: 0 }, index: 'FIX0K5',
    token: '9945B30795C5FC198585A1181BB5D630E4D9774B757BF4D1997900F3F8483BCDCD066E7EA4B50A3B2435F1B7A1F631F7' },
  { profile: 'sticker', settings: { kdf: 4, ec: 1, seal: 0, idx: 1 }, index: 'FX0K',
    token: 'D7DE14B566FFE7D88C5C072541C4AF5EC1E015F3CD6E8F9616E00F591D75B6B796D7DED6C76BED6446DD266000CBA7B4920422CF3B038E8312949EFE7ECEFD809C0CBD6587EECC87CE48F20CE094F2F491DB00D340C02F59DA8845710E052ED179702F507A49B8A7FDA7DEA568FA8D4AC4EFD9003ECD8F0367947F35B43C524FF68315A977D1346D4696951D14E31AE65702113412B37CD7C09F53F5FB8A4C6107E3BFEEE1E500F58311E25FD027EAD77D0A7FE891BA1CD4D779FE' }
];
const V8_R = { 96: 36n, 374: 51n };                             // v8 standard error correction: same modulus, this remainder
const SEED = 'Correct Horse Battery';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  -> ' + extra : ''));
  if (!cond) failures++;
};
function crc16(a) { let c = 0xFFFF; for (const b of a) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; }
const crcXor = hex => { const b = Buffer.from(hex, 'hex'), n = b.length; return crc16(b.subarray(0, n - 2)) ^ ((b[n - 2] << 8) | b[n - 1]); };
const v7Ok = hex => { const [m, r] = V7_CHECK[hex.length]; return BigInt('0x' + hex) % m === r; };
const v8Ok = hex => BigInt('0x' + hex) % V7_CHECK[hex.length][0] === V8_R[hex.length];
// Change one bit of Y and rebuild X = m * Y + r, so the checksum still passes (a forger who knows the format).
// Would a standard check (v7, v6 or v5) accept this hex? Random data: MIFARE about 1 in 5,000.
const passesStandard = hex => (hex.length in V7_CHECK && v7Ok(hex)) || [0, V6_CRC_XOR].includes(crcXor(hex));
function tamper7(hex, bit) {
  const [m, r] = V7_CHECK[hex.length];
  const X = ((BigInt('0x' + hex) - r) / m ^ (1n << BigInt(bit))) * m + r;
  if (X >> BigInt(hex.length * 4)) throw new Error('tamper7: bit too high');
  return X.toString(16).toUpperCase().padStart(hex.length, '0');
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
  const unit = await p.evaluate(async ({ V6_VECTOR, V7_VECTOR, OLD_SEED }) => {
    await TEXT_READY;
    const res = {};
    res.crcCheck = calcCRC16(new TextEncoder().encode('123456789')).toString(16);
    const rnd = n => Math.floor(Math.random() * n);
    const words = ['JAN', 'DE', 'VRIES', 'SPARE', 'PARTS', 'BATCH', 'MAGAZIJN', 'NOORD', 'THE', 'AND', 'V1.0', '2026', 'A7X-99K2', 'SN', 'LOT', 'QXZJ'];
    const randText = () => {        // random characters from one alphabet, or random words
      const mode = rnd(5);
      if (mode === 4) { let s = ''; const len = 1 + rnd(31); while (s.length < len) s += (s ? ' ' : '') + words[rnd(words.length)]; return s.slice(0, 31).trim(); }
      const pool = [TEXT_MODES[0], TEXT_MODES[1], TEXT_MODES[2], TEXT_ALPHABET][mode]; const len = 1 + rnd(31);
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
    for (let t = 0; t < 2000; t++) {
      const profile = PROFILES[t % PROFILES.length], stealth = t % 3 === 0;
      const ts = V6.TIME_EPOCH + rnd(V6.TIME_RANGE);
      const c = { forgeDay: forgeDayOf(ts) };
      let entries = [...FIELDS].sort(() => Math.random() - 0.5).slice(0, rnd(16)).map(f => {
        let v = samples[f.type](c.forgeDay);
        if (f.type === 'date' && (v < 0 || v > 65535)) v = 0;
        return { field: f, value: v };
      });
      while (!measureFields(entries, c, profile, stealth).fits) entries = entries.slice(0, -1);
      const sorted = [...entries].sort((a, b) => a.field.code - b.field.code);
      const w = fieldsWriter(entries, c);
      // the coder loses nothing: the body is as big as the ideal cost of its symbols
      const gap = Math.abs(log2Big(w.value(LAST_SECOND) + 1n) - Math.log2(V6.TIME_RANGE) - w.bits);
      maxGap = Math.max(maxGap, gap);
      if (gap > 0.001) costErrors++;
      // a set that fits must fit in the real body at any second
      const idx = BigInt(rnd(2 ** 31));
      const real = stealth ? fieldsWriter(entries, c, [[idx, INDEX_LIMIT]]).value(timeOffset(ts)) : w.value(timeOffset(ts));
      if (real >= (stealth ? 1n << BigInt(stealthPtBits(profile)) : v7N(profile))) fitErrors++;
      const r = new AnsReader(real);
      const idxBack = stealth ? r.digit(INDEX_LIMIT) : idx;
      const back = decodeBodyV7(r); runs++;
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
    // v7 field-set coding: every set comes back, and no set costs more than 1 bit (plus rounding) above v6
    let set7Bad = 0, set7Over = 0;
    for (let t = 0; t < 3000; t++) {
      const n = rnd(16);
      const codes = [...Array(23).keys()].sort(() => Math.random() - .5).slice(0, n).sort((a, b) => a - b);
      const w = new AnsWriter(); pushFieldSet(w, codes);
      const r = new AnsReader(w.value(7n));
      if (popFieldSet(r).join() !== codes.join() || r.x !== 7n) set7Bad++;
      if (w.bits > 1 + Math.log2(16 * binom(23, n)) + 0.01) set7Over++;
    }
    res.set7 = { bad: set7Bad, over: set7Over, defaults: +fieldSetBits([0, 1, 2, 3]).toFixed(2) };
    // Worst case. Any text costs at most log2(256/3) + log2(39) + 30 log2(41) bits (+ rounding): the flat
    // full alphabet keeps 3 of 256 shares of every text model. The costliest texts found (least likely
    // character at every step), with the largest numbers, must fit the sticker, standard and stealth.
    const F = n => FIELDS.find(f => f.name === n);
    const hostile = kind => {
      let st = textStart(kind), s = '';
      for (let i = 0; i < TEXT_MAX; i++) {
        const d = textDist(st); let best = -1;
        for (let x = 0; x < EOT; x++) if (d.table.freq[x] && !(i === TEXT_MAX - 1 && x === 0) && (best < 0 || d.table.freq[x] < d.table.freq[best])) best = x;
        s += TEXT_ALPHABET[best]; st = textNext(st, d, best);
      }
      return s;
    };
    const textBound = Math.log2(256 / 3) + Math.log2(39) + 30 * Math.log2(41) + 0.01;
    const worst = Object.fromEntries(['version', 'serial', 'name', 'note', 'text'].map(k => [k, hostile(k)]));
    const textField = { version: 'Version', serial: 'Serial / Batch', name: 'Name / Label', note: 'Note', text: 'Text A' };
    res.worstText = Object.fromEntries(Object.entries(worst).map(([k, s]) => [k, [s, +valueBits(F(textField[k]), s, { forgeDay: 0 }).toFixed(3)]]));
    res.textBound = +textBound.toFixed(3);
    const numMax = Math.max(...[['Internal ID', UINT_MAX], ['Number A', -SINT_MAX], ['Number B', SINT_MAX], ['Amount', -SINT_MAX], ['Amount', SINT_MAX]].map(([n, v]) => valueBits(F(n), v, { forgeDay: 0 })));
    const biggest = [['Version', worst.version], ['Serial / Batch', worst.serial], ['Name / Label', worst.name], ['Note', worst.note], ['Text A', worst.text], ['Text B', worst.text],
      ['Number A', -SINT_MAX], ['Number B', SINT_MAX], ['Number C', -SINT_MAX], ['Internal ID', UINT_MAX], ['Project Type', UINT_MAX], ['Location', UINT_MAX],
      ['Quantity', UINT_MAX], ['Level / Tier', UINT_MAX], ['Amount', -SINT_MAX]].map(([n, v]) => ({ field: F(n), value: v }));
    const bm = measureFields(biggest, { forgeDay: 0 }, PROFILES[1], false), bs = measureFields(biggest, { forgeDay: 0 }, PROFILES[1], true);
    res.biggest = [bm.fits, bs.fits, ...bitsText(bm)];           // as the meter shows it: used rounded up, room down
    // ... and so must the bound itself: 6 texts at the bound, 9 numbers at their largest, the costliest set of 15
    res.boundFits = [numMax <= 34, 6 * textBound + 9 * 34 + 1 + Math.log2(16 * binom(23, 15)) + 0.01 <= bs.cap, +(6 * textBound + 9 * 34 + 1 + Math.log2(16 * binom(23, 15))).toFixed(1)];
    // stealth sticker tokens with changed settings are sized for that bound plus the timestamp (WORST_BODY_BITS)
    const bound = 6 * textBound + 9 * 34 + 1 + Math.log2(16 * binom(23, 15)) + 0.01;
    const v4Settings = [];
    for (let c = 1; c < COMBOS; c++) v4Settings.push(settingsOfCombo(c, 0));
    res.worstBody = [bound + TIME_BITS <= WORST_BODY_BITS, v4Settings.every(st => measureFields(biggest, { forgeDay: 0 }, PROFILES[1], true, st).fits),
      v4Settings.every(st => bound <= measureFields([], { forgeDay: 0 }, PROFILES[1], true, st).cap)];
    res.caps = PROFILES.map(p => [p.id, p.hexLen, +measureFields([], { forgeDay: 0 }, p, false).cap.toFixed(1), +measureFields([], { forgeDay: 0 }, p, true).cap.toFixed(1)]);
    const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
    res.modelSha = await sha(TEXT_MODEL_B64);
    res.dictSha = await sha(DICT.words.join(' ') + '|' + DICT.cum.join(','));
    res.dictWords = DICT.words.length;
    // text costs (bits) for a few typical values, v7 text model
    res.textCost = Object.fromEntries([['Version', '1.0'], ['Name / Label', 'JAN DE VRIES'], ['Note', 'SPARE PARTS - BATCH 7/2026'], ['Serial / Batch', 'A7X-99K2']].map(([n, v]) => [v, +valueBits(F(n), v, { forgeDay: 0 }).toFixed(1)]));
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
    // typo search: a single typo anywhere (every position on MIFARE, every 7th on the sticker) is found, as the only v7 fix
    res.fixes = { runs: 0, bad: 0 };
    for (const [tok, profile, step] of [[V7_VECTOR.classic, PROFILES[0], 1], [V7_VECTOR.sticker, PROFILES[1], 7]]) {
      for (let pos = 0; pos < tok.length; pos += step) {
        const from = parseInt(tok[pos], 16), to = (from + 1 + rnd(15)) % 16;
        const v7 = (await findFixes(hexToBytes(tok.slice(0, pos) + to.toString(16).toUpperCase() + tok.slice(pos + 1)), profile)).filter(f => f.parsed.version === 7);
        res.fixes.runs++;
        if (v7.length !== 1 || v7[0].changes.length !== 1 || v7[0].changes[0].pos !== pos || v7[0].changes[0].to !== from || v7[0].parsed.index !== 'FIX0K5') res.fixes.bad++;
      }
    }
    // the pinned v7 vectors and the v6 vectors verify, with all their fields
    res.v7 = [];
    for (const [hex, profile] of [[V7_VECTOR.classic, PROFILES[0]], [V7_VECTOR.sticker, PROFILES[1]]]) {
      const cands = await parseCandidates(hexToBytes(hex), profile);
      const out = cands[0] && await verifyToken(cands[0], OLD_SEED);
      res.v7.push([cands.map(c => c.version).join(), cands[0] && cands[0].index, out ? out.timestamp === ts && out.fields.map(f => TYPES[f.field.type].format(f.value)).join('|') : null]);
    }
    res.v6 = [];
    for (const [hex, profile] of [[V6_VECTOR.classic, PROFILES[0]], [V6_VECTOR.sticker, PROFILES[1]]]) {
      const cands = await parseCandidates(hexToBytes(hex), profile);
      const c6 = cands.find(c => c.version === 6);
      const out = c6 && await verifyToken(c6, OLD_SEED);
      res.v6.push([cands.map(c => c.version).join(), out ? out.timestamp === ts && out.fields.map(f => TYPES[f.field.type].format(f.value)).join('|') : null]);
    }
    res.formats = { amount: TYPES.amount.format(-123456789n), amount2: TYPES.amount.format(5n), maxDate: DATE_MAX_TEXT };
    res.dateErr = [TYPES.date.parse('31-02-2027').error, TYPES.date.parse('31-12-2024').error, TYPES.date.parse('01-01-2025').value];
    return res;
  }, { V6_VECTOR, V7_VECTOR, OLD_SEED: OLD.seed });
  console.log('unit:', JSON.stringify(unit));
  check('CRC-16/CCITT-FALSE check value 29B1', unit.crcCheck === '29b1');
  check('2000 random field sets round-trip (standard and stealth), size within 0.001 bit of ideal, fit holds at any second', unit.roundtrip.mismatches === 0 && unit.roundtrip.costErrors === 0 && unit.roundtrip.fitErrors === 0, JSON.stringify(unit.roundtrip));
  check('v6 field-set numbers reversible for every size', unit.setBad === 0);
  check('v7 field sets round-trip, never more than 1 bit above v6, starting set about 7 bits', unit.set7.bad === 0 && unit.set7.over === 0 && unit.set7.defaults < 7.5, JSON.stringify(unit.set7));
  check('field space: classic 261.5 (stealth 241.8), sticker 1372.1 (stealth 1369.8)', JSON.stringify(unit.caps) === JSON.stringify([['classic', 96, 261.5, 241.8], ['sticker', 374, 1372.1, 1369.8]]), JSON.stringify(unit.caps));
  check('costliest texts found stay under the text bound', Object.values(unit.worstText).every(([s, b]) => s.length === 31 && b <= unit.textBound && b > unit.textBound - 1), JSON.stringify(unit.worstText));
  check('largest field combination fits the sticker, standard and stealth', unit.biggest[0] && unit.biggest[1], JSON.stringify(unit.biggest));
  check('worst case by bound (6 texts, 9 numbers, 15-field set) fits the stealth sticker', unit.boundFits[0] && unit.boundFits[1], JSON.stringify(unit.boundFits));
  check('... with any advanced setting too (stealth sticker sized for the worst body)', unit.worstBody.every(Boolean), JSON.stringify(unit.worstBody));
  check('letter model table unchanged', unit.modelSha === V6_VECTOR.modelSha, unit.modelSha);
  check('dictionary unchanged (17,717 words)', unit.dictSha === V7_VECTOR.dictSha && unit.dictWords === 17717, unit.dictSha);
  check('typical texts cost less than in v6', unit.textCost['1.0'] < 8 && unit.textCost['JAN DE VRIES'] < 44 && unit.textCost['SPARE PARTS - BATCH 7/2026'] < 92, JSON.stringify(unit.textCost));
  check('v7 MIFARE vector unchanged', unit.vectors[0] === V7_VECTOR.classic, unit.vectors[0]);
  check('v7 sticker vector unchanged', unit.vectors[1] === V7_VECTOR.sticker, unit.vectors[1]);
  check('v7 vectors pass the v7 checksum', unit.vectors.every(v7Ok));
  check('typo search finds every single typo as the only v7 fix (150 typos, MIFARE and sticker)', unit.fixes.runs === 150 && unit.fixes.bad === 0, JSON.stringify(unit.fixes));
  check('pinned v7 vectors verify with all fields', JSON.stringify(unit.v7) === JSON.stringify([['7', 'FIX0K5', '4242|2.1|31-12-2028|JAN DE VRIES|Yes|-7'],
    ['7', 'FIX0K5', '4242|2.1|31-12-2028|21-02-2107|JAN DE VRIES|-1.250,50|SPARE PARTS - BATCH 7/2026|Yes|-7']]), JSON.stringify(unit.v7));
  check('v6 vectors still verify with all fields', unit.v6.every(([v, f]) => v === '6' && f && f.includes('JAN DE VRIES') && f.includes('2.1')) && unit.v6[1][1].includes('SPARE PARTS - BATCH 7/2026'), JSON.stringify(unit.v6));
  // The v7 checksum: every wrong character and every pair of wrong characters, anywhere, changes X mod m
  // (all 15 x 15 changes per pair, more than real hex digits allow); blank and older tokens fail it.
  {
    let missed = 0;
    for (const [len, [m]] of Object.entries(V7_CHECK)) {
      const M = Number(m), L = Number(len), pw = [1];
      for (let i = 1; i < L; i++) pw.push(pw[i - 1] * 16 % M);
      const errs = pw.map(q => { const a = []; for (let e = 1; e <= 15; e++) a.push(e * q % M, (M - e * q % M) % M); return a; });
      for (let i = 0; i < L; i++) {
        for (const a of errs[i]) if (a === 0) missed++;
        for (let j = i + 1; j < L; j++) for (const a of errs[i]) for (const b of errs[j]) if ((a + b) % M === 0) missed++;
      }
    }
    check('v7 checksum catches every 1- and 2-character typo, MIFARE and sticker', missed === 0, String(missed));
    check('v7 checksum catches any run of up to 3 wrong characters (modulus above 4095, odd)', Object.values(V7_CHECK).every(([m]) => m > 4095n && m % 2n === 1n));
    const blanks = [];
    for (const len of [96, 374]) for (let per = 1; per <= 3; per++) for (let v = 0; v < 16 ** per; v++) {
      const unit = v.toString(16).toUpperCase().padStart(per, '0');
      blanks.push(unit.repeat(Math.ceil(len / per)).slice(0, len));
    }
    for (const len of [96, 374]) for (const c of '0F') for (let i = 0; i < len; i++) for (const d of '0123456789ABCDEF') if (d !== c) blanks.push(c.repeat(i) + d + c.repeat(len - i - 1));
    check('blank, repeating and near-blank data never pass the v7 checksum', blanks.every(h => !v7Ok(h)), String(blanks.filter(v7Ok).length));
    const older = [OLD_V4, CARD_V5, OLD.s1classic, OLD.v5sticker, V6_VECTOR.classic, V6_VECTOR.sticker];
    check('tokens made before v7 never pass the v7 checksum', older.every(h => !v7Ok(h)));
    // v8 with standard error correction: another remainder, never one typo away from v7's
    let crossings = 0;
    for (const [len, [m, r]] of Object.entries(V7_CHECK)) {
      const M = Number(m), d = Number(((V8_R[len] - r) % m + m) % m);
      for (let i = 0, q = 1; i < Number(len); i++, q = q * 16 % M) for (let e = 1; e <= 15; e++) if (e * q % M === d || (M - e * q % M) % M === d) crossings++;
    }
    check('one typo never turns a v7 token into a v8 one or back', crossings === 0, String(crossings));
    check('blank, repeating and near-blank data and older tokens never pass the v8 checksum', [...blanks, ...older, CARD.token, V7_VECTOR.classic, V7_VECTOR.sticker].every(h => !v8Ok(h)));
  }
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

  // ---------------- v8: advanced settings (unit checks inside the page) ----------------
  const SCRYPT_CASES = [['password', 'NaCl', 1024, 8, 16], ['pleaseletmein', 'SodiumChloride', 16384, 8, 1], ['Correct Horse Battery', 'aegis', 32768, 8, 1]];
  const OLDER = [OLD_V4, CARD.token, CARD_V5, OLD.s1classic, OLD.v5sticker, V6_VECTOR.classic, V6_VECTOR.sticker, V7_VECTOR.classic, V7_VECTOR.sticker];
  const STANDARD = [...OLDER.filter(t => t !== OLD.s1classic), ...V8_VECTOR.map(v => v.token)];     // tokens that pass a standard check
  const u8 = await p.evaluate(async ({ V8_VECTOR, SCRYPT_CASES, OLDER, STANDARD, OLD_SEED, LEGACY_TOKEN }) => {
    const res = {};
    const rnd = n => Math.floor(Math.random() * n);
    const toHex = buf => Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, '0')).join('');
    res.scrypt = [];
    for (const [pw, salt, N, r, pp] of SCRYPT_CASES) res.scrypt.push(toHex(await scrypt(new TextEncoder().encode(pw), new TextEncoder().encode(salt), { N, r, p: pp }, 64)));
    // BCH code: every single wrong character and random pairs are corrected exactly; blank data and
    // anything one character from it is not within 2 of a valid token; repeating data and older tokens are not valid.
    const set = (h, i, d) => h.slice(0, i) + d.toString(16).toUpperCase() + h.slice(i + 1);
    res.bch = {};
    for (const profile of PROFILES) {
      const C = BCH[profile.id], L = profile.hexLen;
      const data = () => { let v = 0n; for (let i = 0; i < L - C.r; i++) v = v * 16n + BigInt(rnd(16)); return v; };
      let bad = 0, runs = 0;
      const word = C.encode(data());
      if (!C.valid(word) || word.length !== L || C.correct(word).length) bad++;
      for (let i = 0; i < L; i++) for (let e = 1; e < 16; e++) {
        const from = parseInt(word[i], 16), fx = C.correct(set(word, i, from ^ e)); runs++;
        if (!fx || fx.length !== 1 || fx[0].pos !== i || fx[0].to !== from) bad++;
      }
      for (let t = 0; t < 2000; t++) {
        const w = C.encode(data()), i = rnd(L); let j = rnd(L - 1); if (j >= i) j++;
        const a = parseInt(w[i], 16), b = parseInt(w[j], 16);
        const fx = C.correct(set(set(w, i, a ^ (1 + rnd(15))), j, b ^ (1 + rnd(15)))); runs++;
        const want = [[i, a], [j, b]].sort((x, y) => x[0] - y[0]).join();
        if (!fx || fx.length !== 2 || fx.map(f => [f.pos, f.to]).sort((x, y) => x[0] - y[0]).join() !== want) bad++;
      }
      let blankHits = 0, patternHits = 0;
      for (const c of '0F') {
        const blank = c.repeat(L);
        if (C.correct(blank) !== null) blankHits++;
        for (let i = 0; i < L; i++) for (const d of '0123456789ABCDEF') if (d !== c && C.correct(blank.slice(0, i) + d + blank.slice(i + 1)) !== null) blankHits++;
      }
      for (let per = 1; per <= 3; per++) for (let v = 0; v < 16 ** per; v++) {
        const unit = v.toString(16).toUpperCase().padStart(per, '0');
        if (C.valid(unit.repeat(Math.ceil(L / per)).slice(0, L))) patternHits++;
      }
      const olderHits = OLDER.filter(t => t.length === L && C.valid(t)).length;
      res.bch[profile.id] = { checkChars: C.r, runs, bad, blankHits, patternHits, olderHits };
    }
    // Round trips: every setting with the standard stretch, and a few with the slower ones, on both card types.
    const F = n => FIELDS.find(f => f.name === n);
    const ts = 1798761600 + 12345, fd = forgeDayOf(ts);
    const entries = [{ field: F('Internal ID'), value: 4242n }, { field: F('Name / Label'), value: 'JAN DE VRIES' }, { field: F('Expiry Date'), value: fd + 730 }];
    const want = '4242|31-12-2028|JAN DE VRIES';                // list order
    const fmt = r => r.fields.map(f => TYPES[f.field.type].format(f.value)).join('|');
    const sameSettings = (a, b) => ['kdf', 'ec', 'seal', 'idx'].every(k => a[k] === b[k]);
    const settingsList = [];
    for (let ec = 0; ec < 2; ec++) for (let c = 0; c < 9; c++) { const st = settingsOfCombo(c, ec); if (!isDefault(st)) settingsList.push(st); }
    settingsList.push({ kdf: 1, ec: 0, seal: 0, idx: 0 }, { kdf: 1, ec: 1, seal: 2, idx: 1 }, { kdf: 2, ec: 0, seal: 1, idx: 2 }, { kdf: 2, ec: 1, seal: 0, idx: 0 },
                      { kdf: 3, ec: 0, seal: 0, idx: 0 }, { kdf: 4, ec: 1, seal: 1, idx: 2 });
    res.trips = { runs: 0, bad: [] };
    for (const profile of PROFILES) for (const st of settingsList) {
      const index = 'Q7ZK3W9P'.slice(0, INDEX_SIZES[st.idx]);
      const tok = await buildToken({ seed: 'trip seed', index, timestamp: ts, entries, profile, settings: st });
      const cands = await parseCandidates(hexToBytes(tok), profile);
      const v8 = cands.filter(c => c.version === 8);
      const ok = v8.length === 1 && await verifyToken(v8[0], 'trip seed');
      const wrong = (await Promise.all(cands.map(c => c.index ? verifyToken(c, 'trip seed!') : null))).some(Boolean);
      res.trips.runs++;
      if (tok.length !== profile.hexLen || !v8.length || !sameSettings(v8[0].settings, st) || v8[0].index !== index || v8[0].lay.strong !== (st.ec === 1)
          || (st.ec === 1) !== BCH[profile.id].valid(tok) || !ok || fmt(ok) !== want || ok.timestamp !== ts || !sameSettings(ok.settings, st) || wrong)
        res.trips.bad.push([profile.id, JSON.stringify(st), tok]);
    }
    // Pinned vectors: same token every time, and they verify
    res.v8 = [];
    for (const v of V8_VECTOR) {
      const profile = PROFILES.find(x => x.id === v.profile);
      const all = [
        { field: F('Internal ID'), value: 4242n }, { field: F('Version'), value: '2.1' },
        { field: F('Expiry Date'), value: fd + 730 }, { field: F('Valid From'), value: 30000 },
        { field: F('Name / Label'), value: 'JAN DE VRIES' }, { field: F('Amount'), value: -125050n },
        { field: F('Flag 2'), value: true }, { field: F('Number A'), value: -7n }, { field: F('Note'), value: 'SPARE PARTS - BATCH 7/2026' }];
      const small = all.filter(e => ['Internal ID', 'Version', 'Expiry Date', 'Name / Label', 'Flag 2', 'Number A'].includes(e.field.name));
      const tok = await buildToken({ seed: OLD_SEED, index: v.index, timestamp: ts, entries: profile.id === 'classic' ? small : all, profile, settings: v.settings });
      const c8 = (await parseCandidates(hexToBytes(v.token), profile)).find(c => c.version === 8);
      const out = c8 && await verifyToken(c8, OLD_SEED);
      res.v8.push([tok === v.token, c8 && c8.index, out ? out.timestamp === ts && fmt(out) : null]);
    }
    // Room for fields per setting (MIFARE / sticker; standard and stealth), rounded down like the meter, as documented in the README
    res.caps = {};
    for (const [name, st] of [['default', DEFAULT_SETTINGS], ['other stretching', { kdf: 3, ec: 0, seal: 0, idx: 0 }], ['strong', { kdf: 0, ec: 1, seal: 0, idx: 0 }],
      ['seal 32', { kdf: 0, ec: 0, seal: 1, idx: 0 }], ['seal 64', { kdf: 0, ec: 0, seal: 2, idx: 0 }], ['index 4', { kdf: 0, ec: 0, seal: 0, idx: 1 }], ['index 8', { kdf: 0, ec: 0, seal: 0, idx: 2 }]])
      res.caps[name] = PROFILES.flatMap(pr => [false, true].map(stealth => Math.floor(measureFields([], { forgeDay: 0 }, pr, stealth, st).cap * 10) / 10));
    // Typo repair: two wrong characters in a strong token are found without the seed; one in a standard v8 token too
    res.repair = { runs: 0, bad: 0 };
    for (const v of V8_VECTOR) {
      const profile = PROFILES.find(x => x.id === v.profile), strong = v.settings.ec === 1, L = v.token.length;
      for (let t = 0; t < (v.settings.kdf ? 4 : profile.id === 'classic' ? 20 : 8); t++) {
        const i = rnd(L); let j = rnd(L - 1); if (j >= i) j++;
        const a = parseInt(v.token[i], 16), b = parseInt(v.token[j], 16);
        let typo = set(v.token, i, a ^ (1 + rnd(15)));
        if (strong) typo = set(typo, j, b ^ (1 + rnd(15)));
        const fixes = await findFixes(hexToBytes(typo), profile);
        const hit = fixes.find(f => f.parsed.version === 8 && f.changes.map(c => c.pos + ':' + c.to).sort().join() === (strong ? [i + ':' + a, j + ':' + b] : [i + ':' + a]).sort().join());
        res.repair.runs++;
        if (!hit || hit.parsed.index !== v.index || (strong && fixes[0] !== hit) || !(await verifyToken(hit.parsed, OLD_SEED))) res.repair.bad++;
      }
    }
    // Stealth tokens with changed settings (version 4): verify, report the settings, repair a typo (not with a 32-bit seal)
    res.stealth = [];
    for (const [pid, st] of [['classic', { kdf: 0, ec: 0, seal: 1, idx: 0 }], ['classic', { kdf: 0, ec: 0, seal: 2, idx: 2 }], ['sticker', { kdf: 0, ec: 0, seal: 0, idx: 1 }],
                             ['sticker', { kdf: 1, ec: 0, seal: 0, idx: 0 }], ['classic', { kdf: 2, ec: 0, seal: 0, idx: 0 }], ['classic', { kdf: 3, ec: 0, seal: 0, idx: 0 }],
                             ['sticker', { kdf: 4, ec: 0, seal: 2, idx: 0 }]]) {
      const profile = PROFILES.find(x => x.id === pid), index = 'Q7ZK3W9P'.slice(0, INDEX_SIZES[st.idx]);
      const tok = await buildStealthToken({ seed: 'trip seed', index, timestamp: ts, entries, profile, settings: st });
      const okExact = await verifyStealth(hexToBytes(tok), 'trip seed', { minSeal: 32 });
      const pos = tok.length - 5, typo = set(tok, pos, parseInt(tok[pos], 16) ^ 9);
      const okTypo = await verifyStealth(hexToBytes(typo), 'trip seed', { minSeal: 32 });
      res.stealth.push([pid, JSON.stringify(st), tok.length, !!okExact && okExact.index === index && fmt(okExact) === want && okExact.timestamp === ts && sameSettings(okExact.settings, st) && !okExact.fix,
        st.seal === 1 ? okTypo === null : !!okTypo && okTypo.fix.pos === pos && fmt(okTypo) === want]);
    }
    res.stealthWrongSeed = await verifyStealth(hexToBytes(await buildStealthToken({ seed: 'trip seed', index: 'Q7ZK3W', timestamp: ts, entries, profile: PROFILES[0], settings: { kdf: 2, ec: 0, seal: 0, idx: 0 } })), 'trip seed!');
    // The typo search works on bytes: a typo anywhere after the salt (seal or ciphertext, either
    // nibble of a byte) is found, for stealth v3 and for v4, whose seal also covers the index
    // length the plaintext gives (a typo can change it).
    res.stealthTypos = { runs: 0, bad: [] };
    for (const [pid, st] of [['classic', DEFAULT_SETTINGS], ['sticker', { kdf: 0, ec: 0, seal: 2, idx: 2 }], ['classic', { kdf: 0, ec: 0, seal: 0, idx: 1 }]]) {
      const profile = PROFILES.find(x => x.id === pid), index = 'Q7ZK3W9P'.slice(0, INDEX_SIZES[st.idx]);
      const tok = await buildStealthToken({ seed: 'trip seed', index, timestamp: ts, entries, profile, settings: st });
      const places = []; for (let pos = 8; pos < tok.length; pos += 7) places.push(pos); places.push(tok.length - 1);
      for (const pos of places) {
        const r = await verifyStealth(hexToBytes(set(tok, pos, parseInt(tok[pos], 16) ^ (1 + pos % 15))), 'trip seed', { slow: false });
        res.stealthTypos.runs++;
        if (!r || r.fix?.pos !== pos || r.fix.to !== parseInt(tok[pos], 16) || r.index !== index || fmt(r) !== want) res.stealthTypos.bad.push([pid, JSON.stringify(st), pos]);
      }
    }
    // bytesToBig and bigToBytes match their byte-by-byte definitions (low bytes kept, two's complement below zero)
    const refToBytes = (v, n) => { const o = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { o[i] = Number(v & 0xFFn); v >>= 8n; } return o; };
    const refToBig = b => Array.from(b).reduce((acc, x) => (acc << 8n) | BigInt(x), 0n);
    res.conv = 0;
    for (let t = 0; t < 2000; t++) {
      const n = t % 230, b = crypto.getRandomValues(new Uint8Array(n));
      if (bytesToBig(b) !== refToBig(b)) res.conv++;
      const v = refToBig(crypto.getRandomValues(new Uint8Array(t % 240))) * (t % 3 ? 1n : -1n);
      if (bytesToHex(bigToBytes(v, n)) !== bytesToHex(refToBytes(v, n))) res.conv++;
    }
    // PBKDF2 gets the hash and rounds of each stretching (seen at the WebCrypto call)
    const seen = [], deriveBits = crypto.subtle.deriveBits.bind(crypto.subtle);
    crypto.subtle.deriveBits = (alg, key, len) => { if (alg.name === 'PBKDF2') seen.push(`${alg.hash}/${alg.iterations}`); return deriveBits(alg, key, len); };
    for (const kdf of [0, 1, 3, 4]) await stretchSeed('x', new Uint8Array(4), KDFS[kdf]);
    delete crypto.subtle.deriveBits;
    res.pbkdf2 = seen;
    // A stealth token with a slower stretching that would pass a standard check is made again (forced here) ...
    const realCheck = passesSeedlessCheck, kdf3 = { kdf: 3, ec: 0, seal: 0, idx: 0 };
    let calls = 0;
    window.passesSeedlessCheck = b => ++calls === 1 || realCheck(b);
    const again = hexToBytes(await buildStealthToken({ seed: 'trip seed', index: 'Q7ZK3W', timestamp: ts, entries, profile: PROFILES[0], settings: kdf3 }));
    window.passesSeedlessCheck = realCheck;
    // ... so Decode can skip the slower stretchings for a token that passes one
    res.reroll = [calls, realCheck(again), !!(await verifyStealth(again, 'trip seed')), await verifyStealth(again, 'trip seed', { slow: false })];
    // The seedless check is exactly "some standard check passes": random data, older tokens, the legacy token
    let disagree = 0, passed = 0;
    for (let i = 0; i < 6000; i++) {
      const profile = PROFILES[i & 1], b = crypto.getRandomValues(new Uint8Array(profile.bytes));
      const pass = passesSeedlessCheck(b);
      passed += pass;
      if (pass !== (await parseCandidates(b, profile)).length > 0) disagree++;
    }
    res.seedless = [disagree, passed, STANDARD.every(t => passesSeedlessCheck(hexToBytes(t))), passesSeedlessCheck(hexToBytes(LEGACY_TOKEN)),
      passesSeedlessCheck(hexToBytes('7' + LEGACY_TOKEN.slice(1)))];
    // Minimum seal: a shorter seal is never accepted, only named
    const s32 = hexToBytes(await buildStealthToken({ seed: 'trip seed', index: 'Q7ZK3W', timestamp: ts, entries, profile: PROFILES[0], settings: { kdf: 0, ec: 0, seal: 1, idx: 0 } }));
    const s48 = hexToBytes(await buildStealthToken({ seed: 'trip seed', index: 'Q7ZK3W', timestamp: ts, entries, profile: PROFILES[0] }));
    res.minSeal = [(await verifyStealth(s32, 'trip seed', { minSeal: 32 }))?.index, JSON.stringify(await verifyStealth(s32, 'trip seed')),
      JSON.stringify(await verifyStealth(s48, 'trip seed', { minSeal: 64 })), (await verifyStealth(s48, 'trip seed'))?.index];
    return res;
  }, { V8_VECTOR, SCRYPT_CASES, OLDER, STANDARD, OLD_SEED: OLD.seed, LEGACY_TOKEN: LEGACY.token });
  console.log('v8:', JSON.stringify(u8));
  {
    const nodeScrypt = SCRYPT_CASES.map(([pw, salt, N, r, pp]) => require('crypto').scryptSync(pw, salt, 64, { N, r, p: pp, maxmem: 256 * 1024 * 1024 }).toString('hex'));
    check('scrypt matches Node (OpenSSL), including the 32 MB setting', JSON.stringify(u8.scrypt) === JSON.stringify(nodeScrypt), JSON.stringify(u8.scrypt));
    const b = u8.bch;
    check('BCH: 7 check characters (MIFARE), 9 (sticker)', b.classic.checkChars === 7 && b.sticker.checkChars === 9);
    check('BCH corrects every single wrong character and 2000 random pairs, per card type', b.classic.bad === 0 && b.sticker.bad === 0 && b.classic.runs === 96 * 15 + 2000 && b.sticker.runs === 374 * 15 + 2000, JSON.stringify(b));
    check('BCH: blank data, and one character from it, is never within 2 characters of a valid token', b.classic.blankHits === 0 && b.sticker.blankHits === 0);
    check('BCH: repeating data and older tokens are not valid', b.classic.patternHits + b.sticker.patternHits + b.classic.olderHits + b.sticker.olderHits === 0);
    check(`v8 round trips: ${u8.trips.runs} setting and card combinations verify with the seed, fail without it`, u8.trips.bad.length === 0 && u8.trips.runs === 2 * 23, JSON.stringify(u8.trips.bad));
    check('pinned v8 vectors unchanged and verify with all fields', u8.v8.every(([same, idx, f], i) => same && idx === V8_VECTOR[i].index && f && f.startsWith('4242|2.1|31-12-2028')), JSON.stringify(u8.v8));
    check('room for fields per setting as documented', JSON.stringify(u8.caps) === JSON.stringify({
      'default': [261.5, 241.8, 1372.1, 1369.8], 'other stretching': [256.0, 240.2, 1366.6, 1368.2], 'strong': [240.3, 241.8, 1344.3, 1369.8],
      'seal 32': [272.0, 256.2, 1382.6, 1368.2], 'seal 64': [240.0, 224.2, 1350.6, 1368.2], 'index 4': [266.4, 250.5, 1377.0, 1370.5], 'index 8': [245.7, 229.9, 1356.3, 1365.9] }), JSON.stringify(u8.caps));
    check('typo repair: 2 wrong characters in strong tokens, 1 in standard v8, found and confirmed', u8.repair.bad === 0, JSON.stringify(u8.repair));
    check('stealth v4: verifies with its settings; a typo is repaired, except with a 32-bit seal', u8.stealth.every(x => x[3] && x[4]), JSON.stringify(u8.stealth));
    check('stealth typo search: a typo anywhere after the salt is repaired (v3; v4 with 48- and 64-bit seals, 4- and 8-character index)', u8.stealthTypos.runs >= 30 && !u8.stealthTypos.bad.length, JSON.stringify(u8.stealthTypos));
    check('BigInt and byte conversions match their byte-by-byte definitions', u8.conv === 0, String(u8.conv));
    check('stealth v4 with scrypt: wrong seed fails', u8.stealthWrongSeed === null);
    check('PBKDF2 hash and rounds per stretching: SHA-256 or SHA-512, 600,000 or 2,400,000', u8.pbkdf2.join() === 'SHA-256/600000,SHA-256/2400000,SHA-512/600000,SHA-512/2400000', u8.pbkdf2.join());
    check('a slower-stretching stealth token that passes a standard check is made again; Decode then skips that stretching only for tokens that pass one',
      u8.reroll[0] === 2 && u8.reroll[1] === false && u8.reroll[2] && u8.reroll[3] === null, JSON.stringify(u8.reroll));
    check('the seedless check agrees with the standard checks (random data, older and legacy tokens)', u8.seedless[0] === 0 && u8.seedless[2] && u8.seedless[3] && !u8.seedless[4], JSON.stringify(u8.seedless));
    check('minimum seal: a stealth token with a shorter seal is named as too short, never accepted', JSON.stringify(u8.minSeal) === JSON.stringify(['Q7ZK3W', '{"tooShort":32}', '{"tooShort":48}', 'Q7ZK3W']), JSON.stringify(u8.minSeal));
  }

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
  // Decode > Advanced > Minimum seal; afterwards back to Encode.
  async function setMinSeal(label) {
    await p.click('#tabDecode');
    if (await p.getAttribute('#verAdvBtn', 'aria-expanded') !== 'true') await p.click('#verAdvBtn');
    await p.click(`#optMinSeal [role=radio]:has-text("${label}")`);
    await p.click('#tabEncode');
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
  const meter = async () => (await p.innerText('#meterText')).trim();          // figure spaces pad the used figure to the width of the room
  const meterUsed = async () => parseFloat(await meter());

  // Encode / Batch / Decode tabs (Batch is the Encode form with the batch panel in place of the card)
  const visible = () => p.evaluate(() => ['genSection', 'verSection'].filter(id => !document.getElementById(id).hidden).join()
    + (document.getElementById('genSection').classList.contains('batch-mode') ? '+batch' : ''));
  check('starts in Encode view, Decode hidden', await visible() === 'genSection');
  await p.click('#tabDecode');
  check('Decode tab shows only the verifier', await visible() === 'verSection' && await p.evaluate(() => location.hash) === '#decode');
  await p.keyboard.press('ArrowLeft');
  check('arrow key goes to the Batch tab and moves focus', await visible() === 'genSection+batch' && await p.evaluate(() => [document.activeElement.id, location.hash].join()) === 'tabBatch,#batch'
    && await p.$eval('#batchPanel', x => getComputedStyle(x).display !== 'none') && await p.$eval('#tokenCard', x => !x.offsetParent));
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

  await p.waitForFunction(() => document.querySelectorAll('.field-row').length === 4);     // rows appear once the dictionary is loaded
  check('default 4 fields use 36.3 of 261.5 bits', (await meter()) === '36.3 / 261.5 bits', await meter());
  check('the readout keeps its width: the used figure is padded to the width of the room', (await p.innerText('#meterText')).startsWith('\u2007'));

  // Where the bits go: opens from the meter, adds up to the whole token, closes with Escape (focus back on the button) or a click outside
  const bitsOpen = () => p.$eval('#bitsPop', x => !x.hidden);
  const bitsInfo = () => p.evaluate(() => {
    const pop = document.getElementById('bitsPop'), num = t => parseFloat(t.replace(/,/g, ''));
    return { total: num(pop.querySelector('.bp-sub b').textContent),
      blocks: [...pop.querySelectorAll('.bp-bar i')].reduce((sum, i) => sum + parseFloat(i.style.flexGrow), 0),
      groups: [...pop.querySelectorAll('.bp-group .bp-num')].reduce((sum, n) => sum + num(n.textContent), 0),
      used: num(pop.querySelectorAll('.bp-group .bp-num')[1].textContent), text: pop.innerText };
  });
  await p.click('#bitsBtn');
  let bi = await bitsInfo();
  check('the meter opens Where the bits go, focus inside', await bitsOpen() && await p.getAttribute('#bitsBtn', 'aria-expanded') === 'true' && await p.evaluate(() => document.activeElement.id) === 'bitsPop');
  check('breakdown: blocks and group totals add up to the 384 bits of a MIFARE token, data as the meter says', bi.total === 384 && Math.abs(bi.blocks - 384) < 0.01 &&
    Math.abs(bi.groups - 384) < 0.05 && bi.used === 36.3, JSON.stringify([bi.total, bi.blocks, bi.groups, bi.used]));
  check('breakdown names every part and field, and compares with plain text', ['Checksum', 'catches any 1 or 2 typos', 'Seal', 'Key index', 'Forge time', 'which 4 of 23 fields',
    'Internal ID', 'Version', 'Project Type', 'Location', 'Free', 'As text', 'Packed', 'smaller than the same as'].every(x => bi.text.includes(x)), oneLine(bi.text));
  await p.hover('.bp-bar i >> nth=1');
  check('hovering a block names it and lights its row', (await p.innerText('.bp-tip')).startsWith('Seal · 48.0 bits') &&
    await p.$eval('.bp-list li.on', li => li.textContent.startsWith('Seal')), await p.innerText('.bp-tip'));
  await p.keyboard.press('Escape');
  check('Escape closes it and puts focus back on the meter', !(await bitsOpen()) && await p.evaluate(() => document.activeElement.id) === 'bitsBtn' && await p.getAttribute('#bitsBtn', 'aria-expanded') === 'false');
  await p.click('#bitsBtn'); await p.mouse.click(5, 300);
  check('a click outside closes it', !(await bitsOpen()));

  check('Decode: advanced settings collapsed, minimum seal 48 bits', await p.$eval('#verAdvPanel', x => x.hidden) && (await p.innerText('#verAdvSum')) === '' &&
    await p.$eval('#optMinSeal [aria-checked=true]', b => b.textContent) === '48 bits');
  let r = await verify(LEGACY.token, LEGACY.seed);
  check('legacy 44-char token refused by default: its 24-bit seal is below the minimum', r.includes('Seal too short') && r.includes('24-bit seal, shorter than the minimum seal of 48 bits') && !r.includes('stealth'), oneLine(r));
  await setMinSeal('24 bits');
  check('changing the minimum asks to verify again, and shows in the summary', (await out()).includes('Minimum seal is now 24 bits. Verify again') && (await p.innerText('#verAdvSum')).includes('minimum seal 24 bits'), await out());
  r = await verify(LEGACY.token, LEGACY.seed);
  check('with minimum seal 24 the legacy token verifies, and says why', r.includes('Verified') && r.includes('Internal ID: 101') && r.includes('Legacy v2 token') && r.includes('Accepted because Minimum seal is set to 24 bits'), oneLine(r));
  await p.reload();
  check('minimum seal remembered after reload', await p.$eval('#optMinSeal [aria-checked=true]', b => b.textContent) === '24 bits' && (await p.innerText('#verAdvSum')).includes('minimum seal 24 bits'));
  await setMinSeal('64 bits');
  r = await verify(CARD.token, CARD.seed);
  check('minimum seal 64 refuses a token with the standard 48-bit seal', r.includes('Seal too short') && r.includes('This token has a 48-bit seal, shorter than the minimum seal of 64 bits'), oneLine(r));
  await p.click('#tabDecode'); await p.focus('#optMinSeal [aria-checked=true]'); await p.keyboard.press('ArrowLeft'); await p.click('#tabEncode');
  check('arrow keys change the minimum; back at 48 nothing is stored', await p.$eval('#optMinSeal [aria-checked=true]', b => b.textContent) === '48 bits' &&
    await p.evaluate(() => localStorage.getItem('aegis-min-seal')) === null && (await p.innerText('#verAdvSum')) === '');
  await p.waitForFunction(() => document.querySelectorAll('.field-row').length === 4);
  r = await verify(OLD_V4, 'aegis-test-seed-2026');
  check('previous v4 format refused', r.includes('Unsupported token format (v4)'), r);
  r = await verify(CARD.token, CARD.seed);
  check('v7 token on the test card verifies with all fields', r.includes('Verified') && CARD_FIELDS.every(x => r.includes(x)) && v7Ok(CARD.token), oneLine(r));
  r = await verify(CARD_V5, CARD.seed);
  check('v5 token the test card held before still verifies', r.includes('Verified') && CARD_FIELDS.every(x => r.includes(x)), oneLine(r));
  const oldExpect = ['Internal ID: 4242', 'Expiry Date: 31-12-2028', 'Name / Label: JAN DE VRIES', 'Flag 2: Yes', 'Forged 01-01-2027 '];   // time of day depends on the browser's time zone
  r = await verify(OLD.v5sticker, OLD.seed);
  check('v5 sticker token still verifies', [...oldExpect, 'Version: 2.1', 'Valid From: 21-02-2107', 'Amount: -1.250,50', 'Number A: -7', 'Note: SPARE PARTS - BATCH 7/2026', '374 characters · NFC sticker'].every(x => r.includes(x)), oneLine(r));
  r = await verify(OLD.s1classic, OLD.seed);
  check('stealth v1 MIFARE token still verifies', [...oldExpect, 'Key index: FIX0K5', '96 characters · stealth'].every(x => r.includes(x)), oneLine(r));
  r = await verify(OLD.s1sticker, OLD.seed);
  check('stealth v1 sticker token still verifies', [...oldExpect, 'Note: SPARE PARTS - BATCH 7/2026', 'Key index: FIX0K5'].every(x => r.includes(x)), oneLine(r));
  {
    const typo = (t, i) => t.slice(0, i) + (t[i] === '7' ? '8' : '7') + t.slice(i + 1);
    r = await verify(typo(V6_VECTOR.classic, 94), OLD.seed);
    check('v6 typo repaired (here in its CRC)', r.includes('Verified') && r.includes('Typo fixed: character 95') && r.includes('JAN DE VRIES'), oneLine(r));
    r = await verify(typo(CARD_V5, 60), CARD.seed);
    check('v5 typo repaired', r.includes('Verified') && r.includes('Typo fixed: character 61') && r.includes('TEST CARD'), oneLine(r));
  }
  r = await verify(V6_VECTOR.classic, OLD.seed);
  check('v6 vector verifies with its fields', [...oldExpect, 'Version: 2.1', 'Number A: -7', '96 characters · MIFARE Classic sector'].every(x => r.includes(x)), oneLine(r));

  await p.fill('#genKey', SEED);
  const cardSize = () => p.$eval('#tokenCard', c => { const b = c.getBoundingClientRect(); return `${b.width}x${b.height}`; });
  const blankCard = await cardSize();
  let tok = await forge();
  check('token: 96 hex with the v7 checksum', /^[0-9A-F]{96}$/.test(tok) && v7Ok(tok), tok);
  check('the token fills the blank card without resizing it', await cardSize() === blankCard, `${blankCard} ${await cardSize()}`);
  check('token shown 6 groups per line (4 lines)', await p.$$eval('#genOutput .token-group', g => new Set(g.map(x => x.offsetTop)).size) === 4);
  r = await verify(tok, SEED);
  check('default fields verify', ['Internal ID: 101', 'Version: 1.0', 'Project Type: 10', 'Location: 1', '96 characters · MIFARE Classic sector'].every(s => r.includes(s)), oneLine(r));

  // Reminder to forge again after changes
  const stale = () => p.evaluate(() => document.getElementById('tokenCard').classList.contains('stale'));
  const genLabel = () => p.innerText('#genBtn');
  check('fresh token is not marked out of date', !(await stale()) && await genLabel() === 'Forge token');
  const tokenTop = () => p.evaluate(() => document.getElementById('genOutput').getBoundingClientRect().top);
  const topBefore = await tokenTop();
  const genWidth = () => p.$eval('#genBtn', b => b.getBoundingClientRect().width), genW = await genWidth();
  await inputOf('Location').fill('2');
  check('changing a value marks the token out of date', await stale() && await genLabel() === 'Forge again' && (await p.innerText('#staleTag')) === 'Changed since forging');
  check('the out-of-date label does not move the token', await tokenTop() === topBefore);
  check('the button keeps its size when its label changes', await genWidth() === genW, `${genW} ${await genWidth()}`);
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
  check('stealth switch on, MIFARE field space 241.8', await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true' && (await meter()).startsWith('36.3 / 241.8'), await meter());
  let st1 = await forge();
  while (passesStandard(st1)) st1 = await forge();     // random data passes a standard check about 1 in 5,000 times
  const st2 = await forge();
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
  check('stealth sticker field space 1369.8', (await meter()).includes('/ 1369.8 bits'), await meter());
  await p.click('#bitsBtn');
  bi = await bitsInfo();
  check('breakdown of a stealth sticker: salt, up to 1,512 bits, room to grow, length explained', bi.total === 1512 && Math.abs(bi.blocks - 1512) < 0.01 &&
    ['Salt', 'up to 378 hex characters', 'Room to grow', 'only written when needed', 'its length gives nothing away'].every(x => bi.text.includes(x)), oneLine(bi.text));
  await p.keyboard.press('Escape');
  const stLens = new Set();
  for (let i = 0; i < 5; i++) stLens.add((await forge()).length);
  const sst = await p.evaluate(() => currentToken);
  check('stealth sticker length varies, never the standard 374', stLens.size > 1 && ![...stLens].includes(374) && [...stLens].every(l => l >= 38 && l % 2 === 0), [...stLens].join(','));
  r = await verify(sst, SEED);
  check('stealth sticker token verifies', r.includes('Verified') && r.includes(`${sst.length} characters · stealth`), oneLine(r));
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  await p.click('#stealthBtn');
  tok = await forge();
  check('stealth off: standard v7 token again', /^[0-9A-F]{96}$/.test(tok) && v7Ok(tok) && (await meter()).startsWith('36.3 / 261.5'), tok);

  // ---------------- advanced settings ----------------
  {
    const advSum = () => p.innerText('#advSum');
    const opt = (box, label) => p.click(`#${box} [role=radio]:has-text("${label}")`);
    const checked = box => p.$eval(`#${box} [aria-checked=true]`, b => b.firstChild.textContent);
    const delta = (box, n) => p.$eval(`#${box} [role=radio]:nth-child(${n}) .delta`, d => d.textContent);
    check('advanced settings collapsed by default, all defaults', await p.$eval('#advPanel', x => x.hidden) && await p.getAttribute('#advBtn', 'aria-expanded') === 'false' && (await advSum()) === '');
    await p.click('#advBtn');
    const keysHeight = () => p.$eval('.panel.keys', x => x.getBoundingClientRect().height), keysH = await keysHeight();   // hints, note and Reset keep their place
    check('advanced panel opens with the defaults chosen', !(await p.$eval('#advPanel', x => x.hidden)) && await p.getAttribute('#advBtn', 'aria-expanded') === 'true' &&
      [await checked('optKdf'), await checked('optHash'), await checked('optEc'), await checked('optSeal'), await checked('optIdx')].join() === 'PBKDF2,SHA-256,Standard,48 bits,6 chars' && await p.$eval('#advReset', b => b.hidden));
    const deltas = async () => [await delta('optSeal', 2), await delta('optSeal', 3), await delta('optEc', 2), await delta('optIdx', 2), await delta('optKdf', 3), await delta('optHash', 2)].join();
    check('each choice shows the room it gains or costs', await deltas() === '+10.5,−21.5,−21.2,+4.9,−5.5,−5.5', await deltas());
    await opt('optSeal', '32 bits');
    check('32-bit seal: more room, named in the summary, token out of date', (await meter()).startsWith('36.3 / 272.0') && (await advSum()).includes('32-bit seal') && await stale() && !(await p.$eval('#advReset', b => b.hidden)), await meter());
    check('a changed setting moves nothing: hints, note and Reset keep their place', await keysHeight() === keysH, `${keysH} ${await keysHeight()}`);
    tok = await forge();
    check('token with a changed setting: 96 hex, v8 checksum', /^[0-9A-F]{96}$/.test(tok) && v8Ok(tok) && !v7Ok(tok), tok);
    check('write hint names the setting', (await p.innerText('#writeHint')).includes('Advanced: 32-bit seal'), await p.innerText('#writeHint'));
    r = await verify(tok, SEED);
    check('Decode refuses it by default: 32-bit seal below the minimum', r.includes('Seal too short') && r.includes('This token has a 32-bit seal, shorter than the minimum seal of 48 bits'), oneLine(r));
    await setMinSeal('32 bits');
    r = await verify(tok, SEED);
    check('with minimum seal 32 it verifies, names the setting and says why it was accepted', ['Verified', 'Location: 1', '96 characters · MIFARE Classic sector · 32-bit seal',
      '32-bit seal: forging a token by guessing takes about 4.3 billion tries. Accepted because Minimum seal is set to 32 bits.'].every(x => r.includes(x)), oneLine(r));
    {
      const i = 40, wrong = tok[i] === '7' ? '8' : '7', typo = tok.slice(0, i) + wrong + tok.slice(i + 1);
      r = await verify(typo, SEED);
      check('v8 typo repaired with the seed', r.includes('Verified') && r.includes(`Typo fixed: character 41 should be ${tok[i]}, not ${wrong}`), oneLine(r));
      await setMinSeal('48 bits');
      r = await verify(typo, SEED);
      check('at minimum seal 48 the same typo gets no repair to a 32-bit seal', !r.includes('Verified') && !r.includes('Typo fixed'), oneLine(r));
    }
    await p.focus('#optSeal [aria-checked=true]'); await p.keyboard.press('ArrowRight');
    check('arrow keys move through an option group', (await checked('optSeal')) === '64 bits' && await p.evaluate(() => document.activeElement.firstChild.textContent) === '64 bits');
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
    check('... and wrap around', (await checked('optSeal')) === '48 bits');

    await opt('optEc', 'Strong');
    const boxOf = sel => p.$eval(sel, e => { const b = e.getBoundingClientRect(); return [b.left, b.width]; });
    const idx6 = await boxOf('#genKeyIdx'), card6 = (await boxOf('#cardType')).join();
    await opt('optIdx', '4 chars');
    check('4-character index: input shortened and limited', await p.inputValue('#genKeyIdx') === 'A2B3' && await p.getAttribute('#genKeyIdx', 'maxlength') === '4');
    check('a shorter index input leaves Card type where it was', (await boxOf('#genKeyIdx'))[1] < idx6[1] && (await boxOf('#cardType')).join() === card6, `${card6} ${await boxOf('#cardType')}`);
    await opt('optIdx', '8 chars');
    check('so does a longer one', (await boxOf('#genKeyIdx'))[1] > idx6[1] && (await boxOf('#cardType')).join() === card6, `${card6} ${await boxOf('#cardType')}`);
    await opt('optIdx', '4 chars');
    await p.click('#randIdxBtn');
    check('random index has 4 characters', /^[A-Z0-9]{4}$/.test(await p.inputValue('#genKeyIdx')), await p.inputValue('#genKeyIdx'));
    await p.fill('#genKeyIdx', 'Q7ZK');
    tok = await forge();
    check('strong error correction: a valid BCH word', await p.evaluate(t => BCH.classic.valid(t), tok), tok);
    {
      const sw = (t, i) => t.slice(0, i) + (t[i] === '7' ? '8' : '7') + t.slice(i + 1);
      const two = sw(sw(tok, 10), 70), want = `character 11 should be ${tok[10]}, not ${two[10]}, and character 71 should be ${tok[70]}, not ${two[70]}`;
      r = await verify(two, '');
      check('strong: two typos pointed out without the seed, with the key index', r.includes(want) && r.includes('(key index Q7ZK'), oneLine(r));
      r = await verify(two, SEED);
      check('strong: two typos repaired with the seed', r.includes('Verified') && r.includes(`Typos fixed: ${want}`) && r.includes('strong error correction · 4-character index'), oneLine(r));
    }
    await p.click('#stealthBtn');
    check('stealth: error correction locked to Standard and left out of the summary', await p.$eval('#optEc [role=radio]:nth-child(2)', b => b.disabled) && (await checked('optEc')) === 'Standard' &&
      !(await advSum()).includes('error correction') && (await advSum()).includes('4-character index'), await advSum());
    const st = await forge();
    r = await verify(st, SEED);
    check('stealth with a 4-character index verifies and names it', ['Verified', 'Key index: Q7ZK', '96 characters · stealth · 4-character index'].every(x => r.includes(x)), oneLine(r));
    await opt('optSeal', '32 bits');
    r = await verify(await forge(), SEED);
    check('stealth with a 32-bit seal: named as too short at the default minimum, not as a wrong seed', r.includes('Seal too short') && r.includes('This stealth token has a 32-bit seal') && !r.includes('wrong seed'), oneLine(r));
    await opt('optSeal', '48 bits');
    await p.click('#stealthBtn');
    check('stealth off: strong error correction back', (await checked('optEc')) === 'Strong' && (await advSum()).includes('strong error correction'));

    await opt('optKdf', 'scrypt');
    check('scrypt: the PBKDF2 hash is locked to SHA-256', await p.$eval('#optHash [role=radio]:nth-child(2)', b => b.disabled) && (await checked('optHash')) === 'SHA-256' &&
      (await p.innerText('#optHashHint')).startsWith('Not used by scrypt, which runs SHA-256 inside'));
    tok = await forge();
    r = await verify(tok, SEED);
    check('scrypt token verifies and names all settings', r.includes('Verified') && r.includes('96 characters · MIFARE Classic sector · scrypt · strong error correction · 4-character index'), oneLine(r));
    await opt('optKdf', 'PBKDF2 ×4'); await opt('optHash', 'SHA-512');
    check('SHA-512 with 2,400,000 rounds: named in the summary, explained', (await advSum()).includes('PBKDF2-SHA512 ×4') && (await p.innerText('#optKdfHint')).startsWith('PBKDF2-SHA512 with 2,400,000 rounds'), await advSum());
    check('still nothing moved, the summary stays on one line', await keysHeight() === keysH && await p.$eval('#advSum', x => x.scrollHeight <= x.clientHeight + 1), `${keysH} ${await keysHeight()}`);
    tok = await forge();
    r = await verify(tok, SEED);
    check('PBKDF2-SHA512 token verifies and names its stretching', r.includes('Verified') && r.includes('96 characters · MIFARE Classic sector · PBKDF2-SHA512 ×4 · strong error correction · 4-character index'), oneLine(r));
    await opt('optKdf', 'scrypt'); await opt('optKdf', 'PBKDF2');
    check('the hash choice comes back after scrypt', (await checked('optHash')) === 'SHA-512' && (await advSum()).includes('PBKDF2-SHA512') && !(await advSum()).includes('×4'), await advSum());
    await p.click('#advReset');
    check('reset to defaults: empty summary, reset hidden, SHA-256, index back to 6 characters', (await advSum()) === '' && await p.$eval('#advReset', b => b.hidden) &&
      (await checked('optHash')) === 'SHA-256' && await p.getAttribute('#genKeyIdx', 'maxlength') === '6');
    await p.fill('#genKeyIdx', 'A2B3C4');
    tok = await forge();
    check('defaults give a v7 token again', v7Ok(tok) && (await meter()).startsWith('36.3 / 261.5'), tok);
  }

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
  const nameIn = inputOf('Name / Label');
  await nameIn.evaluate(e => e.setSelectionRange(4, 4)); await p.keyboard.type('x');
  check('lowercase typed inside a text keeps the caret in place', (await nameIn.inputValue()) === 'JAN XDE VRIES' && (await nameIn.evaluate(e => e.selectionStart)) === 5, await nameIn.inputValue());
  await p.keyboard.press('Backspace');
  // Dates: the dashes go in by themselves while typing, editing inside keeps the parts, tidied on leaving
  const exp = inputOf('Expiry Date'), expBits = () => p.locator('.field-row:has(label:has-text("Expiry Date")) .field-bits').innerText();
  await exp.fill(''); await exp.pressSequentially('3112203');
  check('date: dashes go in by themselves', (await exp.inputValue()) === '31-12-203' && (await expBits()) === '— bits', await exp.inputValue());
  await exp.press('0');
  check('date: a whole date shows its bits', (await exp.inputValue()) === '31-12-2030' && /^\d+ bits$/.test(await expBits()), await expBits());
  await exp.fill(''); await exp.pressSequentially('1/2/2030');
  check('date: a slash becomes a dash, one digit gets a zero', (await exp.inputValue()) === '01-02-2030', await exp.inputValue());
  await exp.evaluate(e => e.setSelectionRange(3, 5)); await p.keyboard.type('1');
  check('date: editing inside keeps the parts in place', (await exp.inputValue()) === '01-1-2030' && (await exp.evaluate(e => e.selectionStart)) === 4, await exp.inputValue());
  await p.keyboard.press('Tab');
  check('date: two digits again on leaving the field', (await exp.inputValue()) === '01-01-2030', await exp.inputValue());
  await exp.fill('2030-12-31');
  check('date: an ISO date is turned around', (await exp.inputValue()) === '31-12-2030', await exp.inputValue());
  tok = await forge();
  r = await verify(tok, SEED);
  check('all field types verify', ['Expiry Date: 31-12-2030', 'Amount: -12,50', 'Flag 1: Yes', 'Number A: -42', 'Name / Label: JAN DE VRIES', 'Internal ID: 101'].every(s => r.includes(s)), oneLine(r));
  check('Forged in Dutch format', /Forged \d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}/.test(r));
  check('grouped multi-line lowercase paste verifies', (await verify(tok.match(/.{24}/g).map(l => l.match(/.{4}/g).join(' ')).join('\n').toLowerCase(), SEED)).includes('Verified'));

  // tampering / typos
  check('wrong seed fails', (await verify(tok, 'wrong seed')).includes('Wrong seed'));
  for (const bit of [2, 47, 48, 120, 250, 330]) {        // seal (0-47), ciphertext (48-340), checksum kept valid
    r = await verify(tamper7(tok, bit), SEED);
    check(`tamper bit ${bit} (checksum kept) rejected`, /Not verified/.test(r), r);
  }
  check('typo caught by the checksum', (await verify(tok.slice(0, 50) + (tok[50] === 'A' ? 'B' : 'A') + tok.slice(51), 'x')).includes('Checksum failed'));
  {
    const wrong = tok[50] === 'A' ? 'B' : 'A', typo = tok.slice(0, 50) + wrong + tok.slice(51);
    r = await verify(typo, '');
    check('without the seed the typo is pointed out, with the key index', r.includes(`character 51 should be ${tok[50]}, not ${wrong}`) && r.includes('key index A2B3C4') && r.includes('Enter the seed'), oneLine(r));
    r = await verify(typo, SEED);
    check('with the seed the typo is repaired and reported', r.includes('Verified') && r.includes(`Typo fixed: character 51 should be ${tok[50]}, not ${wrong}`) && r.includes('Name / Label: JAN DE VRIES'), oneLine(r));
    const first = tok[0] === '3' ? '4' : '3';
    r = await verify(first + tok.slice(1), SEED);
    check('a typo in the key index part is repaired too', r.includes('Verified') && r.includes(`Typo fixed: character 1 should be ${tok[0]}`), oneLine(r));
    r = await verify(typo, 'wrong seed');
    check('a repair is never shown without a matching seal', /Not verified/.test(r) && r.includes('No single-character fix matches this seed'), oneLine(r));
  }
  if (tok[30] !== tok[31]) check('adjacent swap caught by the checksum', (await verify(tok.slice(0, 30) + tok[31] + tok[30] + tok.slice(32), 'x')).includes('Checksum failed'));
  {
    const two = tok.slice(0, 10) + (tok[10] === '0' ? '1' : '0') + tok.slice(11, 80) + (tok[80] === 'F' ? 'E' : 'F') + tok.slice(81);
    check('two typos far apart caught by the checksum', (await verify(two, 'x')).includes('Checksum failed'));
  }
  check('length error', (await verify(tok.slice(0, 90), 'x')).includes('this one has 90'));
  check('non-hex error', (await verify(tok.slice(0, 95) + 'Z', 'x')).includes('Only 0–9 and A–F'));

  // validation + overflow; a complete value that is not allowed says why while typing
  const expMsg = p.locator('.field-row:has(label:has-text("Expiry Date")) .field-msg'), expIn = inputOf('Expiry Date');
  await expIn.fill(''); await expIn.pressSequentially('3102203');
  check('an unfinished date shows no error, only what the field is for', (await expMsg.textContent()) === 'Last valid day of this token' && (await expMsg.getAttribute('data-kind')) === 'info'
    && !(await expIn.getAttribute('aria-invalid')), await expMsg.textContent());
  const rowTops = () => p.$$eval('.field-row', rs => rs.map(r => r.getBoundingClientRect().top).join()), tops = await rowTops();
  await expIn.press('1');
  check('an impossible date says why while typing', (await expMsg.textContent()) === 'Not a real date.' && (await expIn.getAttribute('aria-invalid')) === 'true'
    && (await expIn.getAttribute('aria-describedby')) === await expMsg.getAttribute('id'), await expMsg.textContent());
  check('the message moves no field', await rowTops() === tops);
  await p.click('#genBtn');
  check('invalid date blocked inline', (await p.innerText('#genError')).includes('Expiry Date: not a real date'));
  await expIn.fill('15-03-1990');
  check('a date out of range says why while typing', (await expMsg.textContent()) === 'Range is 01-01-2025 to 07-06-2204.', await expMsg.textContent());
  await expIn.fill('31-12-2030');
  check('a valid date clears the error and says when the token stops being valid', /^Last valid day of this token: in \d+ years$/.test(await expMsg.textContent())
    && (await expMsg.getAttribute('data-kind')) === 'info' && !(await expIn.getAttribute('aria-invalid')), await expMsg.textContent());
  await inputOf('Internal ID').fill('4294967295');
  check('a number past its maximum says why while typing', (await p.locator('.field-row:has(label:has-text("Internal ID")) .field-msg').textContent()) === 'Maximum is 4294967294.');
  await inputOf('Internal ID').fill('101');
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
  check('sticker selected, meter max 1372.1', (await meter()).includes('/ 1372.1 bits'), await meter());
  while (await p.$('.field-row')) await p.click('.field-row .field-remove');
  const W = Object.fromEntries(Object.entries(unit.worstText).map(([k, [s]]) => [k, s]));   // the costliest texts found
  for (const [n, v] of [['Version', W.version], ['Serial / Batch', W.serial], ['Name / Label', W.name], ['Note', W.note], ['Text A', W.text], ['Text B', W.text],
                        ['Number A', '-2147483647'], ['Number B', '2147483647'], ['Number C', '-2147483647'], ['Internal ID', '4294967294'], ['Project Type', '4294967294'], ['Location', '4294967294'],
                        ['Quantity', '4294967294'], ['Level / Tier', '4294967294'], ['Amount', '-21474836,47']]) await add(n, v);
  check(`largest possible fields fill ${unit.biggest[2]} / ${unit.biggest[3]}`, (await meter()).startsWith(`${unit.biggest[2]} / ${unit.biggest[3]}`), await meter());
  tok = await forge();
  check('sticker token is 374 hex with the v7 checksum', /^[0-9A-F]{374}$/.test(tok) && v7Ok(tok), String(tok.length));
  check('write hint says NDEF Text record', (await p.innerText('#writeHint')).includes('NDEF Text record'));
  r = await verify(tok, SEED);
  check('maximal sticker token verifies', r.includes('Note: ' + W.note) && r.includes('Text B: ' + W.text) && r.includes('Number A: -2147483647') && r.includes('Amount: -21.474.836,47') && r.includes('374 characters · NFC sticker'), oneLine(r));
  for (const bit of [5, 400, 1000, 1400]) check(`sticker tamper bit ${bit} rejected`, /Not verified/.test(await verify(tamper7(tok, bit), SEED)));
  check('sticker typo caught by the checksum', (await verify(tok.slice(0, 200) + (tok[200] === 'A' ? 'B' : 'A') + tok.slice(201), 'x')).includes('Checksum failed'));
  r = await verify(tok.slice(0, 300) + (tok[300] === 'A' ? 'B' : 'A') + tok.slice(301), SEED);
  check('sticker typo repaired with the seed', r.includes('Verified') && r.includes('Typo fixed: character 301'), oneLine(r));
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
  check('mobile: the bit counts fit their column', await p.$$eval('.field-bits', xs => xs.every(x => x.scrollWidth <= x.clientWidth)), await p.$$eval('.field-bits', xs => xs.map(x => x.textContent).join()));
  await p.setViewportSize({ width: 320, height: 640 });
  check('small phone: no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= 320));
  check('small phone: Stealth, Copy and Forge stay on one row; Copy shrinks to its icon and keeps its name', await p.$$eval('.out .actions > button', bs => new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size === 1) &&
    await p.$eval('#copyBtn', b => b.getBoundingClientRect().width) < 40 && await p.getByRole('button', { name: 'Copy', exact: true }).isVisible());
  {   // every choice keeps some padding around its text, on any width (Advanced open)
    if (await p.$eval('#advPanel', x => x.hidden)) await p.click('#advBtn');
    const cramped = () => p.$$eval('.seg button', bs => bs.filter(b => b.offsetParent).filter(b => {
      const r = document.createRange(); r.selectNodeContents(b);
      const text = r.getBoundingClientRect(), box = b.getBoundingClientRect();
      return text.left < box.left + 4 || text.right > box.right - 4;
    }).map(b => b.textContent.trim()));
    const bad = [];
    for (const w of [1280, 1100, 1040, 1000, 960, 700, 375, 340, 320]) {
      await p.setViewportSize({ width: w, height: 800 });
      const c = await cramped();
      if (c.length) bad.push(`${w}: ${c.join(', ')}`);
    }
    check('no choice runs out of room, from 1280 to 320 px wide', bad.length === 0, bad.join(' | '));
  }
  // ---------------- QR codes, Expiry Date, seed strength, setups, batch ----------------
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.goto('about:blank'); await p.goto(PAGE);
  await p.waitForFunction(() => document.querySelectorAll('.field-row').length === 4);
  {   // QR encoder: the same symbols as an independent encoder (python-qrcode 8.3.1, level M, its own mask choice)
    const qr = await p.evaluate(async hexes => {
      const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
      const res = [];
      for (const hex of hexes) { const q = qrEncode(hex); res.push([q.version, q.size, await sha(Array.from(q.modules, m => m ? 1 : 0).join(''))]); }
      return res;
    }, [V7_VECTOR.classic, V7_VECTOR.sticker]);
    check('QR codes match python-qrcode (MIFARE token: version 5, sticker token: version 12)', JSON.stringify(qr) === JSON.stringify([
      [5, 37, '9cbbba4c34bff249d2a4a7b859b756385b873a781c10e22797ffc4f7ca35aea8'], [12, 65, '0dd1000077c4faf588aadf683ab6d4510bfa503cf83caff46c9841d08c19ee6a']]), JSON.stringify(qr));
  }
  {   // QR dialog, label and downloads for a sticker token; the card shows all 374 characters
    await p.fill('#genKey', SEED);
    await p.click('#cardType button[data-id=sticker]');
    const tok = await forge();
    check('the card shows every character of a 374-character token', (await p.innerText('#genOutput')).replace(/\s/g, '') === tok);
    await p.click('#qrBtn');
    check('QR dialog opens with the code and what it holds', await p.$eval('#qrDialog', d => d.open) && await p.$$eval('#qrBox svg path', x => x.length) === 1
      && /^NFC sticker \(NTAG215\) · 374 chars · \d\d-\d\d-\d{4} \d\d:\d\d$/.test(await p.innerText('#qrMeta')) && await p.$eval('#qrNav', x => x.hidden), await p.innerText('#qrMeta'));
    const [svg] = await Promise.all([p.waitForEvent('download'), p.click('#qrSvg')]);
    const [png] = await Promise.all([p.waitForEvent('download'), p.click('#qrPng')]);
    check('QR downloads as SVG and PNG', svg.suggestedFilename() === `aegis-${tok.slice(0, 8)}.svg` && png.suggestedFilename() === `aegis-${tok.slice(0, 8)}.png`, svg.suggestedFilename() + ' ' + png.suggestedFilename());
    await p.evaluate(() => { window.print = () => { window.__labels = [...document.querySelectorAll('#printArea .label')].map(l => l.querySelector('.label-hex').innerText.replace(/\s/g, '')); }; });
    await p.click('#qrPrint');
    check('Print makes one card-sized label with the whole token beside the code', JSON.stringify(await p.evaluate(() => window.__labels)) === JSON.stringify([tok]));
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    check('the label is gone after printing', await p.$eval('#printArea', a => a.children.length === 0));
    await p.keyboard.press('Escape');
    check('Escape closes the QR dialog and focus returns to its button', !(await p.$eval('#qrDialog', d => d.open)) && await p.evaluate(() => document.activeElement.id) === 'qrBtn');
    await p.click('#cardType button[data-id=classic]');
  }
  {   // Expiry Date and Valid From: Decode says expired, not valid yet, or valid until
    const day = d => p.evaluate(n => formatDateDays(todayDays() + n), d);
    const [yesterday, tomorrow, inMonth] = [await day(-1), await day(1), await day(30)];
    await add('Expiry Date', yesterday.replace(/-/g, ''));
    check('a past Expiry Date warns on Encode without blocking', (await p.locator('.field-row:has(label:has-text("Expiry Date")) .field-msg').textContent()) === 'This day has passed: the token decodes as expired');
    let r = await verify(await forge(), SEED);
    check('Decode: an expired token says so, with its last valid day', r.startsWith('Expired') && r.includes(yesterday) && r.includes('yesterday'), oneLine(r));
    await inputOf('Expiry Date').fill(inMonth);
    await add('Valid From', tomorrow.replace(/-/g, ''));
    r = await verify(await forge(), SEED);
    check('Decode: a token valid from tomorrow is not valid yet', r.startsWith('Not valid yet') && r.includes(tomorrow), oneLine(r));
    await removeField('Valid From');
    r = await verify(await forge(), SEED);
    check('Decode: a valid token says until when', r.startsWith('Verified') && r.includes(`Valid until ${inMonth} (in 30 days)`), oneLine(r));
    await removeField('Expiry Date');
  }
  {   // seed strength: estimate, generated passphrase, show / hide, undo
    // zxcvbn 4.5.0 gives 1.6, 7.8 and 67.5 bits for the first three; random characters are rated by their character classes here (zxcvbn: 10 guesses a character)
    const est = await p.evaluate(async () => { await SEED_READY; return ['password', 'qwerty123', 'correct horse battery staple', 'kX9#mQ2v!pL7@wR4zT6e'].map(s => Math.round(estimateSeed(s).bits)); });
    check('seed estimates: common passwords very weak, four common words strong, random characters very strong', est[0] < 5 && est[1] < 12 && est[2] >= 56 && est[2] < 72 && est[3] >= 100, est.join(' '));
    const meterText = () => p.evaluate(() => [document.getElementById('seedMeter').dataset.level, document.querySelector('#seedLevel .on')?.textContent, document.getElementById('seedBits').textContent].join('|'));
    await p.fill('#genKey', 'password');
    check('meter: "password" is very weak', (await meterText()).startsWith('0|Very weak|'), await meterText());
    await p.fill('#genKey', '');
    check('meter hidden while the seed is empty', !(await p.$eval('#seedMeter', m => m.classList.contains('on'))));
    await p.fill('#genKey', SEED);
    await p.click('#seedGen');
    const phrase = await p.inputValue('#genKey');
    const words = await p.evaluate(() => new Set(SEED_WORDS));
    check('Generate: 7 words from the EFF short list, shown, exactly 72 bits', /^[a-z-]+(-[a-z-]+){6}$/.test(phrase) && phrase.split('-').length >= 7
      && await p.$eval('#genKey', i => i.type) === 'text' && (await meterText()) === '4|Very strong|72 bits', phrase + ' ' + await meterText());
    check('Generate offers Undo, as a seed was there', (await p.innerText('#toast')).includes('Undo'));
    await p.click('#toast button');
    check('Undo puts the seed back, hidden again', await p.inputValue('#genKey') === SEED && await p.$eval('#genKey', i => i.type) === 'password');
    await p.click('#genKeyEye');
    check('the eye shows the seed', await p.$eval('#genKey', i => i.type) === 'text' && await p.getAttribute('#genKeyEye', 'aria-pressed') === 'true');
    await p.click('#genKeyEye');
  }
  {   // setups: saved in this browser (never the seed), loaded, deleted with Undo; or copied as a link
    await p.evaluate(() => localStorage.removeItem('aegis-setups'));
    await p.click('#stealthBtn');
    await add('Name / Label', 'TEST CARD');
    await p.click('#setupsBtn');
    await p.fill('#setupName', 'Members');
    await p.press('#setupName', 'Enter');
    const stored = await p.evaluate(() => localStorage.getItem('aegis-setups'));
    check('a saved setup holds card, stealth and fields, never the seed', stored.includes('"name":"Members"') && stored.includes('TEST CARD') && !stored.includes(SEED) && await p.$$eval('#setupList .sp-item', x => x.length) === 1, stored);
    await p.click('#setupLinkBtn');
    const link = await p.evaluate(() => navigator.clipboard.readText());
    check('Copy setup link gives a link without the seed', link.includes('#setup:') && link.includes('stealth=1') && !link.includes('Correct'), link);
    await p.keyboard.press('Escape');
    await removeField('Name / Label');
    await p.click('#stealthBtn');
    // the form now differs from the page's start and from the setup: loading asks first (a custom dialog)
    const first = p.locator('.field-row input').first(), firstValue = await first.inputValue();
    await first.fill('4242');
    const asked = () => p.$eval('#confirmDialog', d => d.open);
    const changes = () => p.$$eval('#confirmChanges div', r => r.map(x => x.innerText.replace(/\s+/g, ' ')));
    await p.click('#setupsBtn');
    await p.click('#setupList .sp-load');
    const listed = await changes();
    check('loading a setup over a changed form asks first, Cancel focused, listing what changes', await asked() && await p.innerText('#confirmTitle') === 'Load “Members”?'
      && await p.evaluate(() => document.activeElement.id) === 'confirmCancel' && listed.includes('Stealth Off → On') && listed.includes('Name / Label — → TEST CARD')
      && listed.some(x => x.endsWith('4242 → ' + firstValue)), listed.join(' | '));
    await p.keyboard.press('Escape');
    check('Escape keeps the form as it was and the setups open', !await asked() && await first.inputValue() === '4242' && await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'false'
      && !await p.$eval('#setupsPop', x => x.hidden) && await p.evaluate(() => document.activeElement.classList.contains('sp-load')));
    await p.click('#setupList .sp-load');
    await p.click('#confirmCancel');
    check('Cancel keeps the form as it was', !await asked() && await first.inputValue() === '4242');
    await p.click('#setupList .sp-load');
    await p.click('#confirmOk');
    check('loading a setup brings its fields and stealth back', !await asked() && await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true' && await inputOf('Name / Label').inputValue() === 'TEST CARD'
      && await first.inputValue() === firstValue && (await p.innerText('#toast')).includes('Loaded “Members”'));
    await p.click('#setupsBtn');
    await p.click('#setupList .sp-load');
    check('loading the setup the form already holds does not ask', !await asked() && await p.$eval('#setupsPop', x => x.hidden));
    await p.click('#setupsBtn');
    await p.click('#setupList .sp-del');
    check('a deleted setup can be brought back with Undo', await p.$$eval('#setupList .sp-item', x => x.length) === 0 && (await p.innerText('#toast')).includes('Undo'));
    await p.click('#toast button');
    check('Undo restores the deleted setup', await p.$$eval('#setupList .sp-item', x => x.length) === 1);
    await p.keyboard.press('Escape');
    const q = await ctx.newPage();
    const qErrors = []; q.on('pageerror', e => qErrors.push(e.message));
    await q.goto(link);
    await q.waitForFunction(() => document.querySelectorAll('.field-row').length === 5);
    check('a setup link opens with its fields, stealth on, the seed empty, in the Encode view', await q.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true'
      && await q.inputValue('#genKey') === '' && await q.evaluate(() => location.hash) === '#encode' && (await q.innerText('#fieldList')).includes('Name / Label'));
    // the same link pasted into this page after a change: asks; Cancel keeps the form, Load brings the link's setup
    const qFirst = q.locator('.field-row input').first();
    await qFirst.fill('777');
    const paste = () => q.evaluate(l => { location.hash = l.slice(l.indexOf('#')); }, link).then(() => q.waitForFunction(() => document.getElementById('confirmDialog').open));
    await paste();
    check('a setup link opened in a changed page asks first', await q.innerText('#confirmTitle') === 'Load the setup from this link?');
    await q.click('#confirmCancel');
    check('Cancel keeps the page as it was and tidies the address', await qFirst.inputValue() === '777' && await q.evaluate(() => location.hash) === '#encode');
    await paste();
    await q.click('#confirmOk');
    check('Load setup brings the link\'s setup', await qFirst.inputValue() === firstValue && (await q.innerText('#toast')).includes('Setup loaded from the link'));
    await q.close();
    const q3 = await ctx.newPage();
    q3.on('pageerror', e => qErrors.push(e.message));
    await q3.goto(PAGE);
    await q3.waitForFunction(() => document.querySelectorAll('.field-row').length === 4);
    await q3.click('#setupsBtn');
    await q3.click('#setupList .sp-load');
    check('loading a setup over the form the page starts with does not ask', !await q3.$eval('#confirmDialog', d => d.open) && await q3.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true'
      && (await q3.innerText('#toast')).includes('Loaded “Members”'));
    await q3.close();
    const q2 = await ctx.newPage();
    q2.on('pageerror', e => qErrors.push(e.message));
    await q2.goto(PAGE + '#setup:card=nope');
    await q2.waitForFunction(() => document.getElementById('toast').classList.contains('show'));
    check('a broken setup link says so', (await q2.innerText('#toast')).includes('could not be read') && await q2.evaluate(() => location.hash) === '#encode');
    check('setup link pages: no errors', qErrors.length === 0, qErrors.join(';'));
    await q2.close();
    await p.evaluate(() => localStorage.removeItem('aegis-setups'));
    await removeField('Name / Label');
    await p.click('#stealthBtn');
  }
  {   // batch: count up, a pasted list, stealth; CSV, labels and QR codes of the list
    await p.click('#tabBatch');
    await p.fill('#genKey', SEED);
    await p.fill('#brFrom', '101'); await p.fill('#brTo', '105');
    check('batch: the counted field is marked in the form', JSON.stringify(await p.$$eval('.field-row.from-batch .field-name', x => x.map(n => n.textContent))) === '["Internal ID"]');
    check('batch: the summary counts the tokens', (await p.innerText('#batchSum1')) === '5 tokens · Internal ID 101 to 105', await p.innerText('#batchSum1'));
    await p.evaluate(() => { window.__stretches = 0; const f = stretchSeed; window.stretchSeed = (...a) => { window.__stretches++; return f(...a); }; });
    await p.click('#batchBtn');
    await p.waitForFunction(() => !document.getElementById('batchOut').hidden && document.getElementById('batchProgress').hidden);
    const rowsOut = await p.$$eval('#batchList .bo-row:not(.bo-th)', rs => rs.map(r => [r.querySelector('.bo-label').textContent, r.querySelector('.bo-hex').textContent.replace(/ /g, '')]));
    check('batch: 5 standard tokens from one stretch of the seed', rowsOut.length === 5 && rowsOut.every(r => /^[0-9A-F]{96}$/.test(r[1])) && await p.evaluate(() => window.__stretches) === 1
      && rowsOut.map(r => r[0]).join() === '101,102,103,104,105', `${rowsOut.length} rows, ${await p.evaluate(() => window.__stretches)} stretches`);
    let r = await verify(rowsOut[3][1], SEED);
    check('batch: token 4 verifies with Internal ID 104', r.startsWith('Verified') && r.includes('Internal ID: 104') && r.includes('Location: 1'), oneLine(r));
    await p.click('#tabBatch');
    await p.click('#batchCopy');
    check('batch: Copy all gives one token per line', (await p.evaluate(() => navigator.clipboard.readText())) === rowsOut.map(x => x[1]).join('\n'));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#batchCsvBtn')]);
    const csv = require('fs').readFileSync(await dl.path(), 'utf8').split('\r\n');
    check('batch: CSV with a Dutch date, semicolons, one line per token', /^aegis-batch-\d\d-\d\d-\d{4}\.csv$/.test(dl.suggestedFilename()) && csv[0] === '#;Token;Internal ID;Version;Project Type;Location;Card;Forged'
      && csv[2].startsWith(`2;${rowsOut[1][1]};102;1.0;10;1;MIFARE Classic sector;`) && csv.length === 7, dl.suggestedFilename() + ' ' + csv[0]);
    await p.click('#batchList .bo-row:nth-child(3) .bo-qr');
    const qrText = async () => (await p.innerText('#qrMeta')) + ' | ' + (await p.innerText('#qrPos'));
    check('batch: a row opens its QR code, 2 of 5', /^Internal ID: 102 · MIFARE Classic sector · 96 chars.* \| 2 of 5$/.test(await qrText()), await qrText());
    await p.keyboard.press('ArrowRight');
    check('batch: the arrow key steps to the next token', /^Internal ID: 103 .*\| 3 of 5$/.test(await qrText()), await qrText());
    await p.keyboard.press('Escape');
    await p.click('#batchPrint');
    check('batch: Print labels makes a label for every token', JSON.stringify(await p.evaluate(() => window.__labels)) === JSON.stringify(rowsOut.map(x => x[1])));
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await p.fill('#brTo', '106');
    check('batch: a change marks the list as changed since forging', await p.$eval('#batchStale', x => !x.hidden));
    await p.fill('#brTo', '1200');
    check('batch: at most 1,000 tokens', (await p.innerText('#batchSum2')).includes('At most 1,000 tokens at a time'), await p.innerText('#batchSum2'));
    // a pasted list: tabs, a quoted cell, an unknown column, accents, an empty cell, spreadsheet dates and amounts
    await p.click('#batchSource [data-src=list]');
    await p.fill('#batchCsv', 'Internal ID\tName\tExpiry Date\tAmount\tColour\n201\tJosé Ruiz\t2027-06-30\t1.234,56\tred\n202\t"Anna Bakker"\t\t12.5\tblue\n');
    const s2 = await p.innerText('#batchSum2');
    check('batch list: notes for an unknown column and for accents', (await p.innerText('#batchSum1')).startsWith('2 tokens · columns: Internal ID, Name / Label, Expiry Date, Amount')
      && s2.includes('“Colour” is not a field name') && s2.includes('Accents are left out in 1 value'), s2);
    await p.click('#batchBtn');
    await p.waitForFunction(() => document.getElementById('batchDone').textContent === '2 tokens' && document.getElementById('batchProgress').hidden);
    const listOut = await p.$$eval('#batchList .bo-row:not(.bo-th) .bo-hex', x => x.map(n => n.textContent.replace(/ /g, '')));
    r = await verify(listOut[0], SEED);
    check('batch list: line 1 verifies with its values (folded name, ISO date, 1.234,56)', r.includes('Internal ID: 201') && r.includes('Name / Label: JOSE RUIZ') && r.includes('Expiry Date: 30-06-2027') && r.includes('Amount: 1.234,56'), oneLine(r));
    r = await verify(listOut[1], SEED);
    check('batch list: an empty cell leaves the field out', r.includes('Name / Label: ANNA BAKKER') && !r.includes('Expiry Date') && r.includes('Amount: 12,50'), oneLine(r));
    await p.click('#tabBatch');
    await p.fill('#batchCsv', 'Internal ID;Name\n301;OK\n302;bad_name\n303;' + 'X'.repeat(40));
    await p.click('#batchBtn');
    const err = await p.innerText('#batchError');
    check('batch list: bad lines block forging and are named', err.includes('Line 3: Name / Label: “_” cannot be stored') && err.includes('Line 4: Name / Label: maximum 31 characters'), err);
    // stealth: each token its own salt and stretch
    await p.fill('#batchCsv', 'Internal ID\n401\n402\n403');
    await p.click('#batchStealthBtn');
    await p.click('#batchBtn');
    await p.waitForFunction(() => document.getElementById('batchDone').textContent === '3 tokens' && document.getElementById('batchProgress').hidden);
    const st = await p.$$eval('#batchList .bo-row:not(.bo-th) .bo-hex', x => x.map(n => n.textContent.replace(/ /g, '')));
    check('batch stealth: 3 stealth tokens, all different, no standard check', st.length === 3 && new Set(st).size === 3 && st.every(h => /^[0-9A-F]{96}$/.test(h)) && !st.some(passesStandard)
      && await p.$eval('#stealthBtn', b => b.getAttribute('aria-checked')) === 'true');
    r = await verify(st[2], SEED);
    check('batch stealth: token 3 verifies with Internal ID 403', r.startsWith('Verified') && r.includes('Internal ID: 403') && r.includes('stealth'), oneLine(r));
    await p.click('#tabBatch');
    await p.click('#batchStealthBtn');
    await p.setViewportSize({ width: 320, height: 700 });
    check('batch view at 320 px: no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= 320));
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.click('#tabEncode');
    check('Encode view again: card back, batch panel and field marks gone', await p.$eval('#tokenCard', x => !!x.offsetParent) && await p.$eval('#batchPanel', x => !x.offsetParent)
      && await p.$eval('.field-row', r => getComputedStyle(r, '::after').content === 'none' || getComputedStyle(r, '::after').content === 'normal'));
  }
  check('no native dialogs', nativeDialogs.length === 0, nativeDialogs.join(','));
  check('no page errors', errors.length === 0, errors.join(';'));

  // A browser that cannot unpack the dictionary: forging is off with a message, older tokens still verify.
  {
    const ctx2 = await browser.newContext();
    await ctx2.addInitScript(() => { delete window.DecompressionStream; });
    const q = await ctx2.newPage();
    const errors2 = []; q.on('pageerror', e => errors2.push(e.message));
    await q.goto(PAGE);
    await q.waitForFunction(() => !document.getElementById('genError').hidden);
    check('no dictionary: forging disabled with a message', (await q.innerText('#genError')).includes('could not load the text dictionary') &&
      await q.$eval('#genBtn', b => b.disabled) && await q.$eval('#addFieldBtn', b => b.disabled));
    const verify2 = async (token, seed) => {
      await q.click('#tabDecode'); await q.fill('#verInput', token); await q.fill('#verKey', seed); await q.click('#verBtn');
      await q.waitForFunction(() => !document.getElementById('verBtn').disabled); await q.waitForTimeout(30);
      return q.innerText('#verOutput');
    };
    const r6 = await verify2(V6_VECTOR.classic, OLD.seed);
    check('no dictionary: v6 token still verifies', r6.includes('Verified') && r6.includes('JAN DE VRIES'), oneLine(r6));
    const r7 = await verify2(V7_VECTOR.classic, OLD.seed);
    check('no dictionary: v7 token explains why it cannot be checked', r7.includes('could not load the text dictionary'), oneLine(r7));
    check('no dictionary: no page errors', errors2.length === 0, errors2.join(';'));
    await ctx2.close();
  }
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})();
