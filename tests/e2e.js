const { chromium } = require('playwright');
// End-to-end test for index.html. Run from the repo root:  node tests/e2e.js
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
const path = require('path');
const NEW = 'file://' + path.resolve(__dirname, '..', 'index.html');
// Made by the original (pre-rework) page with seed "legacy-seed", defaults (ID 101, ver 1.0, type 10, loc 1).
const LEGACY = { token: 'EB98E899E99E5235178060F38CF91DA411C4D28ADF26', seed: 'legacy-seed' };
// The 96-char test token written to sector 15 of the test MIFARE card.
const CARD = { token: '4C3D7BB2A85B11B6ED12CA7EB812505BDCA39F46282F59409D79930DAEC3A3DE55194E8BE6E74C80893584E2779C22BF', seed: 'aegis-test-seed-2026' };
let failures = 0;
const check = (name, cond, extra='') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  -> ' + extra : '')); if (!cond) failures++; };
function crc16(a){let c=0xFFFF;for(const b of a){c^=b<<8;for(let i=0;i<8;i++)c=(c&0x8000)?((c<<1)^0x1021)&0xFFFF:(c<<1)&0xFFFF;}return c;}
function tamper(hex, byteIdx, xor){ const b=Buffer.from(hex,'hex'); const n=b.length; b[byteIdx]^=xor; const c=crc16(b.subarray(0,n-2)); b[n-2]=c>>8; b[n-1]=c&0xFF; return b.toString('hex').toUpperCase(); }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ permissions: ['clipboard-read','clipboard-write'] });

  const p = await ctx.newPage();
  const nativeDialogs = []; p.on('dialog', d => { nativeDialogs.push(d.type()); d.dismiss(); });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(NEW);

  // ---- unit checks inside the page ----
  const unit = await p.evaluate(() => {
    const res = {};
    res.crcCheck = calcCRC16(new TextEncoder().encode('123456789')).toString(16);
    const F = name => FIELDS.find(f => f.name === name);
    const rnd = n => Math.floor(Math.random() * n);
    const randText = () => { const len = 1 + rnd(31); let s=''; for (let i=0;i<len;i++) s += TEXT_ALPHABET[rnd(40)]; return s; };
    const samples = {
      uint: () => [0n, 1n, 2n, 101n, UINT_MAX, BigInt(rnd(2**31)) * 2n][rnd(6)],
      sint: () => [0n, -1n, 1n, SINT_MAX, -SINT_MAX, BigInt(rnd(2**31)) - SINT_MAX][rnd(6)],
      amount: () => [0n, -1250n, 1n, SINT_MAX, -SINT_MAX][rnd(5)],
      date: () => [0, 65535, rnd(65536)][rnd(3)],
      text: randText, flag: () => true
    };
    let mismatches = 0, runs = 0, bitErrors = 0;
    for (let t = 0; t < 3000; t++) {
      const profile = PROFILES[t % PROFILES.length];
      const pool = [...FIELDS].sort(() => Math.random() - 0.5).slice(0, 1 + rnd(15));
      const entries = []; let used = 0;
      for (const f of pool) {
        const v = samples[f.type]();
        const b = codeBits(f.code) + TYPES[f.type].bits(v);
        if (used + b > profile.fieldBits) continue;
        used += b; entries.push({ field: f, value: v });
      }
      const ts = rnd(2**32);
      // bit accounting must match what is written
      const w = new BitWriter(); for (const e of entries) { writeCode(w, e.field.code); TYPES[e.field.type].write(w, e.value); }
      if (w.bits !== used) bitErrors++;
      const back = decodeFields(encodeFields(ts, entries, profile), profile); runs++;
      const same = back.timestamp === ts && back.fields.length === entries.length &&
        back.fields.every((f, i) => f.field.code === entries[i].field.code && String(f.value) === String(entries[i].value));
      if (!same) mismatches++;
    }
    res.roundtrip = { runs, mismatches, bitErrors };
    // largest possible field set must fit the sticker exactly as designed
    const maxBits = { uint: 36, sint: 36, amount: 36, date: 16, text: textBits(31), flag: 0 };
    const costs = FIELDS.map(f => codeBits(f.code) + maxBits[f.type]).sort((a, b) => b - a);
    res.maxFieldBits = costs.slice(0, 15).reduce((a, b) => a + b, 0);
    res.profiles = PROFILES.map(p => [p.id, p.hexLen, p.fieldBits]);
    res.bits = { id101: codeBits(0) + uintBits(101n), ver: codeBits(1) + textBits(3), type10: 4 + uintBits(10n), loc1: 4 + uintBits(1n),
                 amt: uintBits(zigzag(-1250n)), uintMax: uintBits(UINT_MAX), text20: textBits(20), text31: textBits(31) };
    res.formats = { amount: TYPES.amount.format(-123456789n), amount2: TYPES.amount.format(5n), maxDate: DATE_MAX_TEXT };
    res.dateErr = [TYPES.date.parse('31-02-2027').error, TYPES.date.parse('31-12-2024').error, TYPES.date.parse('01-01-2025').value];
    return res;
  });
  console.log('unit:', JSON.stringify(unit));
  check('CRC-16/CCITT-FALSE check value 29B1', unit.crcCheck === '29b1');
  check('3000 random field sets round-trip', unit.roundtrip.mismatches === 0 && unit.roundtrip.bitErrors === 0, JSON.stringify(unit.roundtrip));
  check('Dutch amount format', unit.formats.amount === '-1.234.567,89' && unit.formats.amount2 === '0,05');
  check('profiles: classic 96/248, sticker 392/1432', JSON.stringify(unit.profiles) === JSON.stringify([['classic',96,248],['sticker',392,1432]]), JSON.stringify(unit.profiles));
  check('max possible fields (1430 bits) fit the sticker', unit.maxFieldBits === 1430 && unit.maxFieldBits <= 1432, String(unit.maxFieldBits));
  check('date validation', unit.dateErr[0] === 'not a real date' && /range/.test(unit.dateErr[1]) && unit.dateErr[2] === 0);

  // ---- UI ----
  check('default meter shows 62 bits', (await p.innerText('#meterText')).startsWith('62 / 248'), await p.innerText('#meterText'));
  const out = () => p.innerText('#verOutput');
  async function verify(token, seed) { await p.fill('#verInput', token); await p.fill('#verKey', seed); await p.click('#verBtn'); await p.waitForFunction(() => !document.getElementById('verBtn').disabled); await p.waitForTimeout(30); return out(); }
  async function forge() { await p.click('#genBtn'); await p.waitForFunction(() => !document.getElementById('genBtn').disabled); return p.evaluate(() => currentToken); }

  let r = await verify(CARD.token, CARD.seed);
  check('token on the test card still verifies', r.includes('Name / Label: TEST CARD') && r.includes('Expiry Date: 31-12-2027') && r.includes('Token Size: 96 chars, MIFARE'), r.replace(/\n/g,' | '));
  r = await verify(LEGACY.token, LEGACY.seed);
  check('legacy 44-char token still verifies', r.includes('VERIFIED') && r.includes('Internal ID: 101') && r.includes('Legacy'), r.replace(/\n/g,' | '));

  await p.fill('#genKey', 'Correct Horse Battery');
  let tok = await forge();
  check('default token: 96 hex, starts with 4', /^4[0-9A-F]{95}$/.test(tok), tok);
  check('token shown 6 groups per line (4 lines)', await p.$$eval('#genOutput .token-group', g => new Set(g.map(x => x.offsetTop)).size) === 4);
  r = await verify(tok, 'Correct Horse Battery');
  check('default fields verify', ['Internal ID: 101','Version: 1.0','Project Type: 10','Location: 1'].every(s => r.includes(s)), r.replace(/\n/g,' | '));
  check('index detected', (await p.innerText('#detIdxText')) === 'A2B3C4');

  // custom menu
  await p.click('#addFieldBtn');
  check('menu is custom and lists unused fields', await p.$eval('#addFieldMenu', m => !m.hidden && m.querySelectorAll('[role=menuitem]').length === 19));
  check('menu focuses first item', await p.evaluate(() => document.activeElement.closest('#addFieldMenu') !== null));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Escape');
  check('Escape closes menu, focus returns', await p.evaluate(() => document.getElementById('addFieldMenu').hidden && document.activeElement.id === 'addFieldBtn'));
  async function add(name, value) {
    await p.click('#addFieldBtn');
    await p.click(`#addFieldMenu [role=menuitem]:has-text("${name}")`);
    if (value !== undefined) await p.keyboard.type(value);
  }
  await add('Expiry Date', '31-12-2030');
  await add('Amount', '-12.5');
  await add('Flag 1');
  await add('Number A', '-42');
  await add('Name / Label', 'jan de Vries!');
  check('text uppercased and filtered', (await p.inputValue('.field-row:last-child input')) === 'JAN DE VRIES');
  check('amount dot becomes comma', await p.$$eval('.field-row input', ins => ins.some(i => i.value === '-12,5')));
  tok = await forge();
  r = await verify(tok, 'Correct Horse Battery');
  check('all field types verify', ['Expiry Date: 31-12-2030','Amount: -12,50','Flag 1: Yes','Number A: -42','Name / Label: JAN DE VRIES','Internal ID: 101'].every(s => r.includes(s)), r.replace(/\n/g,' | '));
  check('Forged in Dutch format', /Forged: \d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}/.test(r));
  check('grouped multi-line paste verifies', (await verify(tok.match(/.{24}/g).map(l => l.match(/.{4}/g).join(' ')).join('\n').toLowerCase(), 'Correct Horse Battery')).includes('VERIFIED'));

  // tampering / errors
  r = await verify(tok, 'wrong seed'); check('wrong seed fails', r.includes('Incorrect Seed'));
  for (const [i, x] of [[1,0x01],[3,0x20],[20,0x08],[40,0x80],[45,0x01]]) {
    r = await verify(tamper(tok, i, x), 'Correct Horse Battery');
    check(`tamper byte ${i} (CRC fixed) rejected`, /FAILED/.test(r), r);
  }
  const typo = tok.slice(0,50) + (tok[50]==='A'?'B':'A') + tok.slice(51);
  check('typo caught by CRC-16', (await verify(typo, 'x')).includes('CRC CHECK FAILED'));
  const swap = tok.slice(0,30) + tok[31] + tok[30] + tok.slice(32);
  if (tok[30] !== tok[31]) check('adjacent swap caught by CRC-16', (await verify(swap, 'x')).includes('CRC CHECK FAILED'));
  check('old 44-char v3-style token rejected', (await verify('2AF3E80A20C191B22B9B896A945A4A07A282E8B5A2ED', 'x')).includes('UNSUPPORTED'));
  check('length error', (await verify(tok.slice(0, 90), 'x')).includes('got 90'));
  check('non-hex error', (await verify(tok.slice(0,95)+'Z', 'x')).includes('non-hex'));

  // validation + overflow
  await p.fill('.field-row:nth-child(5) input', '31-02-2031');
  await p.click('#genBtn');
  check('invalid date blocked inline', (await p.innerText('#genOutput')).includes('Expiry Date: not a real date'));
  await p.fill('.field-row:nth-child(5) input', '31-12-2030');
  await add('Note', 'X'.repeat(31)); await add('Text A', 'Y'.repeat(31));
  check('meter flags overflow', await p.$eval('#meter', m => m.classList.contains('over')), await p.innerText('#meterText'));
  await p.click('#genBtn');
  check('overflow blocks forging', (await p.innerText('#genOutput')).includes('Remove or shorten a field'));
  // remove both oversize texts (198 bits remain), then fill to 245 with a 7-char note
  await p.click('.field-row:last-child .field-remove');
  await p.click('.field-row:last-child .field-remove');
  check('removing rows clears overflow', !(await p.$eval('#meter', m => m.classList.contains('over'))) && (await p.innerText('#meterText')).startsWith('198 /'), await p.innerText('#meterText'));
  await add('Note', 'ABCDEFG');
  check('meter at 245 / 248', (await p.innerText('#meterText')).startsWith('245 /'), await p.innerText('#meterText'));
  tok = await forge();
  r = await verify(tok, 'Correct Horse Battery');
  check('near-full token verifies', r.includes('Note: ABCDEFG') && r.includes('Name / Label: JAN DE VRIES'), r.replace(/\n/g,' | '));

  // 15 fields incl. 8-bit codes: drop Note + Name, add 7 small ones
  await p.click('.field-row:last-child .field-remove');
  await p.click('.field-row:last-child .field-remove');
  for (const [n, v] of [['Flag 2'],['Flag 3'],['Flag 4'],['Valid From','01-01-2026'],['Quantity','5'],['Level / Tier','3'],['Serial / Batch','A1']]) await add(n, v);
  const count = await p.$$eval('.field-row', x => x.length);
  check('add button disabled at 15 fields', count === 15 && await p.$eval('#addFieldBtn', b => b.disabled), String(count) + ' ' + await p.innerText('#meterText'));
  tok = await forge();
  r = await verify(tok, 'Correct Horse Battery');
  check('15-field token verifies (incl. 8-bit codes)', ['Flag 4: Yes','Quantity: 5','Valid From: 01-01-2026','Serial / Batch: A1','Level / Tier: 3','Amount: -12,50'].every(x => r.includes(x)), r.replace(/\n/g,' | '));

  // ---- sticker size ----
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  check('sticker selected, meter max 1432', (await p.innerText('#meterText')).endsWith('/ 1432 bits'), await p.innerText('#meterText'));
  // fill to the maximum: drop current rows, add the 15 most expensive fields with max values
  while (await p.$('.field-row')) await p.click('.field-row .field-remove');
  for (const [n, v] of [['Version','V'.repeat(31)],['Serial / Batch','S'.repeat(31)],['Name / Label','N'.repeat(31)],['Note','O'.repeat(31)],['Text A','A'.repeat(31)],['Text B','B'.repeat(31)],
                        ['Number A','-2147483647'],['Number B','2147483647'],['Number C','-2147483647'],['Internal ID','4294967294'],['Project Type','4294967294'],['Location','4294967294'],
                        ['Quantity','4294967294'],['Level / Tier','4294967294'],['Amount','-21474836,47']]) await add(n, v);
  check('15 maximal fields fit the sticker', (await p.innerText('#meterText')).startsWith('1430 / 1432'), await p.innerText('#meterText'));
  tok = await forge();
  check('sticker token is 392 hex, starts with 4', /^4[0-9A-F]{391}$/.test(tok), String(tok.length));
  check('write hint says NDEF Text record', (await p.innerText('#writeHint')).includes('NDEF Text record'));
  r = await verify(tok, 'Correct Horse Battery');
  check('maximal sticker token verifies', r.includes('Note: ' + 'O'.repeat(31)) && r.includes('Number A: -2147483647') && r.includes('Amount: -21.474.836,47') && r.includes('Token Size: 392 chars, NFC sticker'), r.replace(/\n/g,' | '));
  for (const [i, x] of [[2,0x10],[100,0x01],[190,0x80]]) check(`sticker tamper byte ${i} rejected`, /FAILED/.test(await verify(tamper(tok, i, x), 'Correct Horse Battery')));
  check('sticker typo caught by CRC', (await verify(tok.slice(0,200) + (tok[200]==='A'?'B':'A') + tok.slice(201), 'x')).includes('CRC CHECK FAILED'));
  await p.click('#cardType [role=radio]:has-text("MIFARE Classic")');
  check('back to classic shows overflow', await p.$eval('#meter', m => m.classList.contains('over')));
  await p.click('#genBtn');
  check('overflow message suggests larger card type', (await p.innerText('#genOutput')).includes('larger card type'));
  await p.click('#cardType [role=radio]:has-text("NFC sticker")');
  await forge();

  await p.click('#copyBtn');
  check('copy gives 392 chars, no spaces', /^[0-9A-F]{392}$/.test(await p.evaluate(() => navigator.clipboard.readText())));
  await p.fill('#genKey', 'enter'); await p.press('.field-row input >> nth=0', 'Enter');
  await p.waitForFunction(() => !document.getElementById('genBtn').disabled);
  check('Enter in a field input forges', true);
  check('all inputs labelled', await p.$$eval('input, textarea', ins => ins.every(i => document.querySelector(`label[for="${i.id}"]`))));

  // Set SHOT_DIR=<folder> to also save desktop and phone screenshots.
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/desktop.png', fullPage: true });
  await p.setViewportSize({ width: 375, height: 800 });
  if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/mobile.png', fullPage: true });
  check('mobile: no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= 375));
  check('no native dialogs', nativeDialogs.length === 0, nativeDialogs.join(','));
  check('no page errors', errors.length === 0, errors.join(';'));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED'); process.exit(failures ? 1 : 0);
})();
