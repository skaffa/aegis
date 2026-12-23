# Aegis Crypto-Forge

A single web page (`index.html`) that makes ("forges") and checks signed, encrypted tokens for NFC cards, QR codes and printed stickers. Everything runs in the browser using its built-in crypto. There is no server and no library to install.

A token is a hex string. The same string goes on the NFC chip, in the QR code and on the printed sticker. Everything needed to verify it is inside the token; it is not tied to any card or card ID.

## Using the page

Open `index.html` in a browser (Chrome, Edge or Firefox). Opening it straight from disk works; on a web server it must be served over `https://`, or the browser hides the crypto functions the page needs.

The page opens in dark mode; the sun/moon button in the header switches to light mode, and the browser remembers that choice. The **Encode** and **Decode** buttons at the top switch between the two views. The page remembers the view in its address (`#encode` / `#decode`), so a reload or bookmark opens the same one.

**Forge a token** (Encode)
1. Enter the **master seed**. This is the only secret; anyone with it can make valid tokens.
2. Enter a 6-character **key index**, or press the dice for a random one. It tells you later which seed a token belongs to.
3. Pick the **card type** (see below).
4. Add the **data fields** you want with **Add field**. The bar above the list shows how many bits are used.
5. Optionally switch on **Stealth** (see [Stealth tokens](#stealth-tokens)).
6. Press **Forge token**. The token appears on the card preview; **Copy** gives the bare hex string without spaces.

If you change anything that affects the token after forging (seed, key index, card type, Stealth, a field or a value), the card dims, shows **Changed since forging** and the button becomes **Forge again**. Changing it back clears the warning.

**Verify a token** (Decode)
Paste the token (spaces and line breaks are ignored), enter the seed and press **Verify**. For standard tokens the detected key index appears as soon as the whole token is in, before the seed is entered, and a typo is caught by the checksum even without the seed. Stealth tokens are recognised automatically, but only once the seed is entered.

## Card types

| Card type | Token length | How to write it |
|---|---|---|
| MIFARE Classic sector | 96 hex chars = 48 bytes | Raw bytes in the 3 data blocks of one sector |
| NFC sticker (NTAG215) | 374 hex chars = 187 bytes | An NDEF Text record containing the hex |

The verifier accepts both lengths. A 96-character token also fits as a Text record on any NTAG213/215/216 sticker (106 bytes as NDEF), so one size can serve both card types. The 374-character size is large enough for *every* possible combination of fields (at most 1,357 bits); as a Text record it takes 389 of the sticker's 496 bytes.

## Writing to cards with a phone

### MIFARE Classic 1K (raw sector)

- You need an **Android phone that supports MIFARE Classic**. Many phones can't (support needs an NXP NFC chip), and iPhones can't write MIFARE Classic at all.
- App: **MIFARE Classic Tool** (MCT).
- Split the 96 characters into three parts of 32 and write them to **blocks 0, 1 and 2** of one sector. In MCT: *Write Tag → Write Block*, then enter the sector, block and data, and pick a key file that contains the sector's key.
- **Never write block 3** of a sector (the "sector trailer"). It holds the keys and permissions, and a wrong value can lock the sector for good.
- **Which sector:** use **sector 15**. Cards formatted for phones (NDEF) keep their phone-readable data from sector 1 onward and never reach sector 15.
- **Keys:** cards formatted for phones use Key A `D3F7D3F7D3F7` for sectors 1–15 (sector 0: `A0A1A2A3A4A5`). Blank cards use `FFFFFFFFFFFF`. These are public keys and MCT's standard key file includes them.
- **To check:** read the sector back (*Read Tag*), join its blocks 0–2 into one 96-character string and verify it in the page.

### NFC sticker (NTAG215, NDEF Text)

- Any NDEF writer app works, for example **NFC Tools** (Android and iPhone): *Write → Add a record → Text*, paste the token, then *Write*. This replaces whatever is on the sticker.
- To check, read the sticker with the same app, copy the text and verify it in the page.

### From a PC (ACR122U reader)

With `opensc-tool` (part of OpenSC) and `pcscd` running, writing sector 15 (blocks 60–62) of a phone-formatted MIFARE Classic 1K looks like this. Replace the three 16-byte block values with your token, split into three parts of 32 hex characters:

```bash
opensc-tool -r 0 \
  -s 'FF 82 00 00 06 D3 F7 D3 F7 D3 F7' \
  -s 'FF 86 00 00 05 01 00 3C 60 00' \
  -s 'FF D6 00 3C 10 <block 60: 16 bytes>' \
  -s 'FF D6 00 3D 10 <block 61: 16 bytes>' \
  -s 'FF D6 00 3E 10 <block 62: 16 bytes>'
```

The first line loads the key into the reader, the second logs in to sector 15 with Key A, and the last three write the blocks. Read them back with `FF B0 00 3C 10`, `FF B0 00 3D 10` and `FF B0 00 3E 10`. Every reply should end in `SW1=0x90, SW2=0x00`; `0x63` means the key or the login was refused.

## Printing (QR code and sticker text)

- Uppercase hex fits a QR code's compact alphanumeric mode. A 96-character token needs about QR version 5 at medium error correction (37×37 modules); a 374-character token needs about version 12 (65×65). Put the bare string in the QR, without spaces.
- For printed text, use the page's layout: groups of 4, 6 groups per line, so a 96-character token is 4 lines. The page shows sticker-size tokens 12 groups per line (8 lines) to save space.

## Token format (v5)

| Bits | Part | Notes |
|---|---|---|
| 4 | Format marker | `0101` = v5, so every token starts with `5` |
| 32 | Key index | 6 chars of A–Z/0–9 packed base-36, XOR a public mask derived from the seal. Readable without the seed, but looks different in every token |
| body | Encrypted body | forge time (32 bits, Unix seconds) + field count (4 bits) + field set + values + zero padding |
| 48 | Seal | HMAC-SHA256 over marker, index and body, cut to 48 bits |
| 16 | CRC-16 | CRC-16/CCITT-FALSE over everything before it; catches typos without the seed |

The body is 284 bits for the MIFARE size (248 bits for field set + values) and 1,396 bits for the sticker size (1,360). The token length tells the two apart.

**Keys:** PBKDF2-SHA256 (600,000 rounds) of the seed, with `aegis-crypto-forge/v5/` + key index as salt, split with HKDF into a signing key and an encryption key.
**Encryption:** the body is XORed with a keystream of HMAC-SHA256(encryption key, seal ‖ counter). The seal doubles as the per-token randomizer, so no separate salt is stored. As a result, identical data forged in the same second gives an identical token.

### Fields

A token holds up to 15 of the 23 fields below. **Which** fields are present is stored as one number: the position of that combination among all combinations of *n* out of 23 (the combinatorial number system), taking ⌈log2 C(23, *n*)⌉ bits: 0 bits for no fields, 5 for 1, 14 for 4, 19 for 8, at most 21. The values follow in code order, so a token always shows its fields in this order, whatever order they were added in.

| Code | Field | Type | | Code | Field | Type |
|---|---|---|---|---|---|---|
| 0 | Internal ID | Number | | 12 | Flag 1 | Flag |
| 1 | Version | Text | | 13 | Flag 2 | Flag |
| 2 | Project Type | Number | | 14 | Flag 3 | Flag |
| 3 | Location | Number | | 15 | Flag 4 | Flag |
| 4 | Expiry Date | Date | | 16 | Number A | Whole number (+/-) |
| 5 | Valid From | Date | | 17 | Number B | Whole number (+/-) |
| 6 | Serial / Batch | Text | | 18 | Number C | Whole number (+/-) |
| 7 | Name / Label | Text | | 19 | Text A | Text |
| 8 | Quantity | Number | | 20 | Text B | Text |
| 9 | Amount | Amount | | 21 | Date A | Date |
| 10 | Level / Tier | Number | | 22 | Date B | Date |
| 11 | Note | Text | | | | |

| Type | Encoding | Range | Cost |
|---|---|---|---|
| Number | 2-bit size class, then 4, 8, 16 or 32 bits of the value minus the class start (0, 16, 272, 65,808) | 0 – 4,294,967,294 | 6 bits up to 15, 10 up to 271, 18 up to 65,807, else 34 |
| Whole number (+/-) | Zigzag (0, −1, 1, −2, …) then Number | ±2,147,483,647 | 6–34 bits |
| Amount | Cents, zigzag, then Number; shown Dutch style (`-1.234,50`) | ±21.474.836,47 | 6–34 bits |
| Date | 1 flag bit, then 12 bits of days relative to the forge day (256 days before to 3,839 after, about 10.5 years), or 16 bits of days since 01-01-2025 | 01-01-2025 – 07-06-2204 | 13 bits, otherwise 17 |
| Text | 2-bit mode, 5-bit length, then all characters as one base-*b* number. The mode is the cheapest alphabet that covers the text: digits (` 0–9 . - /`, *b* = 14), hex (`0–9 A–F`, 16), letters (` A–Z`, 27) or everything (` A–Z 0–9 . - /`, 40) | up to 31 chars | 7 + ⌈*len* × log2 *b*⌉ bits (max 172) |
| Flag | Nothing: being present means "yes" | – | 0 bits |

Example costs: `101` → 10 bits, `1.0` → 19, `20261231` → 38, `JAN DE VRIES` → 65, `AB-2026-0042` → 71. The page's four default fields use 55 of 248 bits.

**Adding fields:** add new fields to the **end** of `FIELDS` in `index.html`, never reorder or remove entries, and give the new catalogue size a new format marker in `MARKER_CATALOGUE` (keep the old entry). The field-set number depends on the catalogue size, so the marker tells the verifier which size a token was made with; the page refuses to load if the size and the marker disagree.

## Stealth tokens

A standard token can be recognised without the seed: it starts with `5`, ends in a valid CRC-16 and carries a readable key index. A random string passes all three about once in 2 million tries, so a tool can spot Aegis tokens with near certainty. A **stealth** token has none of these: every byte is either random or derived from the seed, so without the seed it cannot be told apart from random data, even by someone who has this page's source.

| Bits | Part | Notes |
|---|---|---|
| 32 | Salt | Random. Used as the PBKDF2 salt, so every token has its own keys and seed guesses cannot be tested against many tokens at once |
| 48 | Seal | HMAC-SHA256(MAC key, `aegis/s1` ‖ salt ‖ length (2 bytes) ‖ plaintext), cut to 48 bits |
| rest | Ciphertext | Plaintext XOR HMAC-SHA256(encryption key, seal ‖ counter) |

The plaintext is the key index (32 bits), forge time (32), field count (4), then the field set and values exactly as in a standard token, then zero padding. Keys: PBKDF2-SHA256 (600,000 rounds) of the seed with `aegis-crypto-forge/stealth/` + salt as salt, split with HKDF (`aegis/s1/mac`, `aegis/s1/enc`).

- **Size:** a MIFARE stealth token is always 96 characters (a full sector) with 236 bits for fields, 12 fewer than standard. A sticker stealth token is as long as its data needs plus 0–16 random bytes (at least 38 characters), so its length is no fingerprint; it holds up to 1,364 bits of fields, so every field combination still fits.
- **Decoding:** there is no switch. Decode first runs the standard checks. If they fail, or the standard seal does not match, it tries the token as a stealth token with the entered seed.
- **Typos:** without the seed, a stealth token cannot be checked at all. With the seed, if the token fails, the page tries every single-character change outside the first 8 characters (the salt) and reports the fix, for example "character 41 should be 3, not 5". That is at most 1,320 tries for a MIFARE token; it raises the chance of a forgery passing from 1 in 2.8 × 10¹⁴ to about 1 in 2 × 10¹¹ (sticker-size tokens about 1 in 5 × 10¹⁰).
- **Key index:** only shown after a successful verify.
- **What it cannot hide:** that something is stored. Random bytes in a sector, or a hex string on a sticker or in a QR code, look like encrypted data from any system, just not from this one.
- **Versions:** no version number is stored. A future stealth format gets new HKDF labels (`aegis/s2/…`) and a new entry in `STEALTH.VERSIONS`; the decoder tries each version, which costs no extra key stretching.

## Older tokens

v4 tokens (the previous 96/392-character format) are refused as unsupported; only test tokens were ever made in it.

44-character tokens from the original version of the page (format v2) can still be **verified**, and are marked as legacy. They can no longer be made. Their protection is much weaker: the seed is used without stretching, the signature is only 24 bits and the scrambling repeats. Reissue them in the current format.

## Security notes

- **The seed is the only real protection.** Use a long, random seed. Each guess costs an attacker 600,000 rounds of key stretching, but a short or common seed can still be guessed from a single token.
- **MIFARE Classic keys don't protect the data.** The card's built-in encryption (Crypto1) is broken, and phone-formatted cards use public keys anyway. Anyone can read, wipe or overwrite a sector. They can't forge a valid token, but they can erase one or copy a valid token from another card.
- **Tokens can be copied by design.** They are deliberately not tied to a card or its ID, so the same token verifies wherever it is read: chip, QR code or sticker.
- **Test seed:** `aegis-test-seed-2026` (index `TEST01`) is published here and used for the test token below. Never use it for real cards.

Test token (v5, MIFARE size; Internal ID 101, Version 1.0, Project Type 10, Location 1, Expiry Date 31-12-2027, Name / Label TEST CARD), as the three blocks of sector 15:

```
565F644427015E623576E846A7303AD8
5CD59D646301403F6D6A004727625E94
1DA684A30DA2EE33D1A34A667FF37CF4
```

## Tests

`tests/e2e.js` runs the page in headless Chromium. It covers both card types, every field type at its limits, 4,000 random encode/decode round trips (checking that the meter's bit counts match what is written), tampered and mistyped tokens, stealth tokens (including typo repair), the legacy format, the custom menus, and the layout on phone and desktop widths.

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
node tests/e2e.js
```

It ends with `ALL PASSED`, or prints `FAIL` lines and exits with code 1.
