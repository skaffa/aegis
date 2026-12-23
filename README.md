# Aegis Crypto-Forge

A single web page (`index.html`) that makes ("forges") and checks signed, encrypted tokens for NFC cards, QR codes and printed stickers. Everything runs in the browser using its built-in crypto. There is no server and no library to install.

A token is a hex string. The same string goes on the NFC chip, in the QR code and on the printed sticker. Everything needed to verify it is inside the token; it is not tied to any card or card ID.

## Using the page

Open `index.html` in a browser (Chrome, Edge or Firefox). Opening it straight from disk works; on a web server it must be served over `https://`, or the browser hides the crypto functions the page needs.

The page opens in dark mode; the sun/moon button in the header switches to light mode, and the browser remembers that choice. The **Encode**, **Batch** and **Decode** buttons at the top switch between the views. The page remembers the view in its address (`#encode` / `#batch` / `#decode`), so a reload or bookmark opens the same one.

**Forge a token** (Encode)
1. Enter the **master seed**. This is the only secret; anyone with it can make valid tokens. The meter beside it estimates how hard it is to guess, the eye shows it, and the dice button generates a passphrase (see [Seed strength and passphrases](#seed-strength-and-passphrases)).
2. Enter a **key index** (6 characters unless changed under Advanced), or press the dice for a random one. It tells you later which seed a token belongs to.
3. Pick the **card type** (see below).
4. Optionally open **Advanced** to change the key stretching (rounds and hash), error correction, seal length or key index length (see [Advanced settings](#advanced-settings)). The defaults suit most uses.
5. Add the **data fields** you want with **Add field**. The bar above the list shows how many bits are used; the figures next to it open **Where the bits go**, a breakdown of the whole token: the overhead (checksum or error correction, stored settings, seal, key index, forge time), each field's cost, the room left, and how much smaller the packed data is than the same fields written out as text.
6. Optionally switch on **Stealth** (see [Stealth tokens](#stealth-tokens)).
7. Press **Forge token**. The token appears on the card preview; **Copy** gives the bare hex string without spaces, and the QR button on the card shows it as a QR code (see [Printing](#printing-qr-code-and-sticker-text)).

The bookmark button above the fields keeps the whole setup, everything but the seed, for later or as a link (see [Saved setups and setup links](#saved-setups-and-setup-links)). To make many tokens at once, use **Batch** (see [Batch](#batch)).

If you change anything that affects the token after forging (seed, key index, card type, an advanced setting, Stealth, a field or a value), the card dims, shows **Changed since forging** and the button becomes **Forge again**. Changing it back clears the warning.

**Verify a token** (Decode)
Paste the token (spaces and line breaks are ignored), enter the seed and press **Verify**. For standard tokens the detected key index appears as soon as the whole token is in, before the seed is entered, and a typo is caught by the checksum even without the seed (every single wrong character and every pair of them). If one character is wrong, Decode says which one and what it should be (if more than one repair is possible, it lists them); with the seed it repairs it, as long as the seal confirms the fix, and tells you so you can correct your copy. Stealth tokens are recognised automatically, but only once the seed is entered. A token made with changed advanced settings carries them, so Decode needs nothing extra; it names them under the result. Decode refuses a token whose seal is shorter than its **minimum seal**: 48 bits unless changed under **Advanced** in the Decode view (see [Minimum seal](#minimum-seal)).

**Expiry Date** and **Valid From** are about the token itself. On Encode their field says so while you type, with the date in words, and warns (without blocking) when the token would already be expired or never valid. On Decode a token past its Expiry Date shows **Expired**, and one before its Valid From **Not valid yet**, with the day; the seal still matches, so the data is shown. Otherwise the result says until when the token is valid. Dates are calendar days in the browser's own time zone; the Expiry Date is the last valid day.

## Card types

| Card type | Token length | How to write it |
|---|---|---|
| MIFARE Classic sector | 96 hex chars = 48 bytes | Raw bytes in the 3 data blocks of one sector |
| NFC sticker (NTAG215) | 374 hex chars = 187 bytes | An NDEF Text record containing the hex |

The verifier accepts both lengths. A 96-character token also fits as a Text record on any NTAG213/215/216 sticker (106 bytes as NDEF), so one size can serve both card types. The 374-character size is large enough for *every* possible combination of fields: the costliest one needs at most 1,364.5 of its 1,372.1 bits (stealth: 1,369.8). As a Text record it takes 389 of the sticker's 496 bytes.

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

The QR button on the token card opens the token as a QR code, to scan with a phone (for example while forging on a PC) or to download as SVG or PNG. **Print** prints a label the size of a card (85.6 × 54 mm, ID-1): the QR code on the left, the hex beside it in groups of 4, as large as the label allows. Printing goes through the browser's print dialog; print at 100 % (no "fit to page") to keep the size.

- The page makes the QR code itself (ISO/IEC 18004, written from scratch, no library). Uppercase hex fits the compact alphanumeric mode: a 96-character token is version 5 at medium error correction (37×37 modules), a 374-character one version 12 (65×65). The code is dark on white in either theme, with the standard quiet zone of 4 modules. The tests compare its symbols with those of an independent encoder ([python-qrcode](https://pypi.org/project/qrcode/)).
- For printed text, use the page's layout: groups of 4, 6 groups per line, so a 96-character token is 4 lines. The page shows sticker-size tokens 12 groups per line (8 lines) to save space.

## Seed strength and passphrases

The meter next to the seed estimates how many guesses an attacker would need, in the manner of [zxcvbn](https://github.com/dropbox/zxcvbn): it finds the cheapest way to build the seed from common passwords, Dutch and English words (also reversed, capitalised, or with look-alike characters such as `0` for `o`), keyboard runs, repeats, sequences, years and dates, and counts anything else as random characters from the classes the seed uses. It shows the result in bits (log2 of the guesses) and as one of five levels: Very weak (below 24 bits), Weak (below 40), Fair (below 56), Strong (below 72) and Very strong. Hover or tap the meter to see what the seed was found to be made of. The estimate is a guide, not a guarantee: a seed made of personal details can look strong to it. Each guess costs one key stretching (600,000 rounds of PBKDF2 by default), and the page makes no claim about how long that takes, since it depends on the attacker's hardware.

**Generate** (the dice button) fills in a passphrase of 7 words from EFF's short word list #1 (1,296 words), chosen with the browser's cryptographic random generator and joined with dashes, for example `debug-claw-prank-alien-juice-both-chew`. That is exactly 7 × log2(1296) = 72.4 bits. The meter shows the exact figure while the field holds the generated phrase. The seed is never stored: keep a copy yourself. If a seed was already there, **Undo** in the message brings it back. The eye button shows or hides the seed (on Decode too).

The lists the meter and the generator use are in `SEED_LISTS_B64` (25 KB), built by `tools/build-seed-lists.js`. It keeps the 1,000 most common passwords of zxcvbn's list, and those of its 10,000 most common that the patterns alone would not rate very weak: 4,348 in all. They are not part of any token format. Sources and licenses of all the data in the page: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Saved setups and setup links

The bookmark button above the data fields opens **Setups**. A setup is everything the next token is made of apart from the seed and the time: card type, Stealth, advanced settings, key index, and the fields with their values.

- **Save** keeps the current setup in this browser (up to 50, in `localStorage`); saving under an existing name replaces it. Clicking a saved setup loads it, and deleting one can be undone.
- **Copy setup link** copies a link that opens the page with this setup, for example `index.html#setup:card=sticker&stealth=1&settings=0.0.2.0&index=ZZ99XX&f=0.101&f=4.31-12-2027` (each `f` is a field code and its value). Opening it fills in the form and switches to Encode; the seed stays empty.

Loading a setup replaces the form, so it asks first, listing what would change, unless the form is still as the page starts or already holds that setup. That goes for a saved setup and for a link pasted into a page that is already open. A loaded setup can also be undone from the message that follows.

Neither ever holds the seed.

## Batch

**Batch** forges many tokens from one form. The Encode form is the template: seed, key index, card type, Stealth, advanced settings and data fields. The batch panel takes the place of the card and sets one or more fields per token:

- **Count up**: pick a number field (Internal ID, Project Type, Location, Quantity, Level / Tier, or Number A, B or C) and a range, for example 101 to 200. Counting down works too.
- **From a list**: paste rows from a spreadsheet, or drop a CSV file on the box. The first line holds field names (a field's name, or half of a name such as `Name` for Name / Label); values are separated by tabs, `;` or `,`, with quotes as in CSV files. A column replaces that field from the form, and an empty cell leaves the field out of that token. Text is made upper case and accents are left out; dates may be written `31-12-2027`, `31/12/2027` or `2027-12-31`; amounts `1.234,56` or `12.5`. Unknown columns are left out with a note.

Fields in the form that the batch sets show **Set by the batch**; the others go into every token as they are. The summary counts the tokens and names any problem: a line with a bad value, a token whose fields do not fit, or more than 1,000 tokens. With any problem, **Forge tokens** does not start and lists them all.

All tokens of a batch get the form's key index and the same forge time, so standard tokens share a single key stretching: 1,000 of them took 1.3 seconds on the test machine. Each stealth token has its own random salt and therefore its own stretching, so they are forged one after another (**Cancel** stops after the current one and keeps those made so far). The result lists each token with its first batch field; click a token to copy it, or its QR button to see it as a QR code (the arrow keys step through the list). **Copy all** copies one token per line, **CSV** saves them with their fields (semicolon-separated, dates as dd-mm-jjjj, the forge time; the file name holds the date), and **Print labels** prints a card-size label per token. After a change to the form or the batch the list shows **Changed since forging**.

## Token format (v7)

The whole token is one number. Its remainder after dividing by a fixed modulus *m* is the checksum, and the quotient holds a few large numbers packed into each other, so no part wastes the unused end of its bits:

`X = m × Y + r`, with `Y = (masked index × N + ciphertext) × 2^48 + seal`, `X < 2^(8·bytes)`

| Size | Part | Notes |
|---|---|---|
| log2 *m* bits | Checksum | `X mod m = r`. MIFARE: *m* = 5,071 (12.31 bits), *r* = 18; sticker: *m* = 13,305 (13.70 bits), *r* = 25 |
| 31.02 bits | Key index | 6 chars of A–Z/0–9 (36⁶ values), plus a public mask derived from the seal, modulo 36⁶. Readable without the seed, but looks different in every token |
| log2 N bits | Encrypted body | `(body + keystream) mod N`; the body holds the field set, the values and the forge time (below) |
| 48 bits | Seal | HMAC-SHA256 over `aegis/v7`, token length, index and body, cut to 48 bits |

`N = ⌊Ymax / (36⁶ × 2^48)⌋`, where `Ymax = ⌊(2^(8·bytes) − 1 − r) / m⌋ + 1` is the number of values *Y* can take.

**The checksum** catches typos without the seed. *m* is the smallest modulus for which every single wrong hex character, and every pair of wrong characters anywhere in the token, changes the remainder: a wrong character at position *i* (from the right) changes *X* by *e* × 16^*i* (*e* from −15 to 15), and no two positions can cancel out. Because *m* is above 4,095 and odd, any run of up to 3 wrong neighbouring characters is caught too. Other damage slips through 1 in *m* times (about 1 in 5,000 on MIFARE, 1 in 13,000 on a sticker). v6 used a CRC-16 (1 in 65,536) at 16 bits; this is 3.7 bits (MIFARE) and 2.3 bits (sticker) smaller and keeps the guarantee for 1 and 2 wrong characters. *r* is chosen so that blank or repeating data (any 1 to 3 characters repeated, such as an empty sector of `00` or `FF`), anything one character away from all 0 or all F, and every token made before v7 fail the check. `tools/choose-check.js` finds both numbers.

**Typo repair.** Because every single wrong character gives a different remainder, one typo can be located without the seed. When a token fails every check, Decode tries the 15 other values at every position and keeps the changes that make it pass (3 ms on MIFARE, 35 ms on a sticker). With one typo in a v7 token exactly one change passes the v7 check. Without the seed the page shows it as "if only one character is wrong, character 41 should be 4, not 0", with the key index that fix gives. Two typos can look like one (28 % of the time on MIFARE, 42 % on a sticker), so the page repairs a token only when the seal confirms the fix with the seed, then reports it. v6 and v5 tokens are repaired the same way through their CRC-16.

There is no format marker. v7, v6 and v5 are told apart by their checks: a v6 or v5 token passes the v7 check about 1 in 5,000 times (sticker: 13,000), a v7 token passes the v6 or v5 CRC about 1 in 33,000 times. A token that passes more than one check is tried as each, newest first, and the seal decides.

**Room for fields:** 261.5 bits on a MIFARE sector and 1,372.1 on a sticker. The v7 meter counts everything except the forge time, field set included; v6 showed 253.8 and 1,365.8 but kept the 4-bit field count outside (v5: 248 and 1,360).
**Keys:** PBKDF2-SHA256 (600,000 rounds) of the seed, with `aegis-crypto-forge/v7/` + key index as salt, split with HKDF (`aegis/v7/mac`, `aegis/v7/enc`). The index mask uses `aegis/v7/index`.
**Encryption:** the keystream is HMAC-SHA256(encryption key, seal ‖ counter), 128 bits longer than N, so the ciphertext is uniform over 0…N−1. The seal doubles as the per-token randomizer, so identical data forged in the same second gives an identical token.

### The body: entropy coding

The body is one integer built with **rANS** (asymmetric numeral systems) on JavaScript BigInts, without the usual fixed-precision renormalisation. Each value costs its exact information content: a choice out of *R* equally likely options costs log2 *R* bits (a key-index digit 5.17), and a symbol with probability *p* costs −log2 *p*. Nothing is rounded up per value; the whole body loses a few millionths of a bit. The page's meter shows these figures with one decimal. All probabilities are whole numbers (BigInt arithmetic, no floating point), so every browser codes identically.

Reading order: the field set, the values in code order, and last the forge time (seconds from 01-01-2025 to 01-01-2100, 31.14 bits). The forge time is at the bottom because encoding starts from it. A large starting value avoids rANS's start-up cost. The page checks fit as if forged at the very last second of that range, so a field set that fits now fits at any moment.

### Fields

A token holds up to 15 of the 23 fields below. The values follow in code order, so a token always shows its fields in this order, whatever order they were added in.

**Which** fields are present is coded as 23 yes/no answers, one per field in code order. The odds of each answer mix two models, each weighted by how well it predicted the answers so far: the v6 coding (every count from 0 to 15 equally likely, then every set of that size) and a model in which each field is present on its own with a fixed chance (60 % for the four starting fields, 30 % for Name / Label, 10–20 % for the other named fields, 5 % for the generic ones). The four starting fields cost 6.9 bits (v6: 17.1); no set costs more than 1 bit above v6, at most 25.4 bits. After 15 fields every further answer is "no" and costs nothing.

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
| Number | Size class (1 of 4), then the value minus the class start (0, 16, 272, 65,808) out of 16, 256, 65,536 or the rest | 0 – 4,294,967,294 | 6 bits up to 15, 10 up to 271, 18 up to 65,807, else 34 |
| Whole number (+/-) | Zigzag (0, −1, 1, −2, …) then Number | ±2,147,483,647 | 6–34 bits |
| Amount | Cents, zigzag, then Number; shown Dutch style (`-1.234,50`) | ±21.474.836,47 | 6–34 bits |
| Date | *Near* (probability 15/16) + day out of 4,096 relative to the forge day (256 days before to 3,839 after, about 10.5 years), or *far* (1/16) + day out of 65,536 since 01-01-2025 | 01-01-2025 – 07-06-2204 | 12.1 bits, otherwise 20 |
| Text | Character by character, then an end mark (left out at 31 characters). Each character's odds mix several models, each weighted by how well it predicted the text so far (below) | 1–31 chars | ordinary words about 2.7–3.5 bits a character; at most 172.5 bits |
| Flag | Nothing: being present means "yes" | – | 0 bits |

**Typing a date:** the dashes go in by themselves (`31122027` becomes `31-12-2027`); a dot, slash or space works as a dash, `1-1-2027` becomes `01-01-2027`, and a pasted ISO date (`2027-12-31`) is turned around. The bits for a date show once it is complete and valid. A complete value that is not allowed says why under the field while you type: an impossible date (`31-02-2027`), a date outside the range, or a number past its limit. An unfinished value is only named when you press Forge.

**Text models.** The mix differs per field: a version is mostly digits and dots, a note mostly words.
- *Words:* the letter model below, mixed within each word with a dictionary of the 10,000 most common Dutch and the 10,000 most common English words (17,717 different words). Inside a word the dictionary predicts the letters that continue a known word and the end of the word; a word it doesn't know falls back on the letter model.
- *Codes:* letters, digits and separators by the kind of the previous character. Versions have their own table (a leading V or R, small numbers, dots between them).
- *Flat:* the four alphabets of v6: digits (` 0–9 . - /`), hex (`0–9 A–F`), letters (` A–Z`), everything (` A–Z 0–9 . - /`). They keep at least 3/256 of the weight, which caps every text at log2(256/3) + log2(39) + 30 × log2(41) ≈ 172.43 bits (v6: 172.9).

A text never starts or ends with a space and is never empty, so those cost nothing.

Example costs (v6 in brackets): `101` → 10 bits (10), `1.0` → 7.3 (18.4), `AMSTERDAM` → 17.1 (40.0), `JAN DE VRIES` → 43.4 (43.6), `AB-2026-0042` → 55.4 (60.1), `SPARE PARTS - BATCH 7/2026` → 88.3 (96.7). On two sets of realistic field values (names, labels, notes, places, serials, versions) text costs 19 % less than in v6 on the set used for tuning, and 18.5 % less on a second set written beforehand and not used for tuning. The page's four default fields use 36.3 of 261.5 bits (v6: 53.5 of 253.8). After them, about 75 characters of ordinary words still fit on a MIFARE sector (v6: about 50).

**The letter model** is a table of 4-bit levels in `index.html` (`TEXT_MODEL_B64`, 13.7 KB): 40 × 40 entries for "next character given the previous one", and 27 × 26 rows for "next letter or space given the two before", for letters after a space or a letter. `tools/build-text-model.js` builds it from the word counts of [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (OpenSubtitles 2018, Dutch and English, content CC BY-SA 4.0). Each word is weighted by the square root of its count.

**The dictionary** (`TEXT_DICT_B64`, 55 KB) comes from the same word counts: the 10,000 most common words of each language, folded to A–Z, each weighted by the average of its square-root share in the two languages and stored as one of 16 levels. `tools/build-dictionary.js` builds it (sorted and front-coded, compressed with raw deflate); the page unpacks it with the browser's own `DecompressionStream`, no library. The page shows its fields once the dictionary is unpacked, which takes a few milliseconds.

Both tables are part of the format: a different table decodes text differently, so it would need a new format version.

**Adding fields** or changing an encoding needs a new format: add fields only at the **end** of `FIELDS` in `index.html`, give each a chance in `SET_CHANCE`, and give the new format its own check that is tried before the older ones. The page refuses to load if the catalogue size, `V6.CATALOGUE` and `SET_CHANCE` disagree.

## Stealth tokens

A standard token can be recognised without the seed: it passes the checksum and carries a readable key index. A random string of the right length passes about once in 5,000 tries (sticker: 13,000), so a tool can spot Aegis tokens with high confidence. A **stealth** token has none of these: every byte is either random or derived from the seed, so without the seed it cannot be told apart from random data, even by someone who has this page's source.

| Bits | Part | Notes |
|---|---|---|
| 32 | Salt | Random. Used as the PBKDF2 salt, so every token has its own keys and seed guesses cannot be tested against many tokens at once |
| 48 | Seal | HMAC-SHA256(MAC key, `aegis/s3` ‖ salt ‖ length (2 bytes) ‖ plaintext), cut to 48 bits |
| rest | Ciphertext | Plaintext XOR HMAC-SHA256(encryption key, seal ‖ counter) |

The plaintext (stealth v3) is one integer from the same entropy coder as a v7 body, with the key index (36⁶ options) read first; leading zero bytes fill the length. Keys: PBKDF2-SHA256 (600,000 rounds) of the seed with `aegis-crypto-forge/stealth/` + salt as salt, split with HKDF (`aegis/s3/mac`, `aegis/s3/enc`). Stealth v2 tokens (the same with the v6 body, labels `aegis/s2/…`) and v1 tokens (plaintext packed in fixed bit widths, labels `aegis/s1/…`) still verify.

- **Size:** a MIFARE stealth token is always 96 characters (a full sector) with 241.8 bits for fields, 19.7 fewer than standard (the salt costs 32 bits, the missing checksum gives 12.3 back). A sticker stealth token is as long as its data needs plus 0–16 random bytes (at least 38 characters), so its length is no fingerprint; it holds up to 1,369.8 bits of fields, so every field combination still fits.
- **Decoding:** there is no switch. Decode first runs the standard checks. If they fail, or the standard seal does not match, it tries the token as a stealth token with the entered seed.
- **Typos:** without the seed, a stealth token cannot be checked at all. With the seed, if the token fails, the page tries every single-character change outside the first 8 characters (the salt) and reports the fix, for example "character 41 should be 3, not 5". Every way of reading the token is tried (stealth v1 to v3, and v4 with each key stretching and seal length), which for a MIFARE token means at most 10,568 checks of a 48-bit seal and 6,605 of a 64-bit seal. A forged token therefore passes about 1 in 2.7 × 10¹⁰ times (before v8: 1 in 7 × 10¹⁰); for a sticker-size token (187 bytes) 1 in 6.4 × 10⁹. With the minimum seal lowered to 32 bits, five 32-bit readings count too, and it becomes 1 in 8.3 × 10⁸ (sticker: 7.6 × 10⁸).
- **Key index:** only shown after a successful verify.
- **What it cannot hide:** that something is stored. Random bytes in a sector, or a hex string on a sticker or in a QR code, look like encrypted data from any system, just not from this one.
- **Versions:** no version number is stored. Each stealth format has its own HKDF labels (`aegis/s1/…` to `aegis/s4/…`); v1 to v3 are listed in `STEALTH.VERSIONS`. The decoder tries each version, which costs no extra key stretching, except for v4 tokens with a slower stretching (see [Advanced settings](#advanced-settings)).

## Advanced settings

Under **Advanced** (Encode view, below the card type). Nothing changes until you pick something: with the defaults the page makes the v7 and stealth v3 tokens described above, byte for byte. Any other choice makes a v8 token (stealth: v4) that stores which settings it uses, so Decode needs nothing extra. Copies of the page from before v8 cannot verify these tokens.

| Setting | Choices (default first) | What it does |
|---|---|---|
| Key stretching | PBKDF2 · PBKDF2 ×4 · scrypt | How the seed is stretched into keys: PBKDF2 with 600,000 rounds, with 2,400,000 rounds (4 times the work to guess a seed, and to forge or verify), or scrypt (N = 2¹⁵, r = 8, p = 1: 32 MB of memory per try, which makes guessing on graphics cards and custom chips far more costly) |
| PBKDF2 hash | SHA-256 · SHA-512 | The hash inside PBKDF2. A SHA-512 round costs graphics cards about 2.7 times as much as a SHA-256 round, going by OWASP's [password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), which asks for 220,000 rounds of PBKDF2-SHA512 where it asks for 600,000 of PBKDF2-SHA256; it is slower in the browser too. scrypt always uses SHA-256 inside (RFC 7914), so this row is locked when scrypt is chosen. In Chromium on a 2.1 GHz Xeon with SHA-256 instructions, one stretch takes 0.13 s (PBKDF2), 0.45–0.5 s (×4), 0.33–0.35 s (SHA-512), 1.3–1.5 s (SHA-512 ×4) and 0.3–0.45 s (scrypt) |
| Error correction | Standard · Strong | Standard: the v7 checksum (any 1 or 2 wrong characters caught, 1 repaired with the seed). Strong: 7 check characters (sticker: 9) that repair any 2 wrong characters, even without the seed. Not for stealth tokens: a public check would make them recognisable |
| Seal | 48 · 32 · 64 bits | How many tries forging a token by guessing takes: about 2.8 × 10¹⁴, 4.3 × 10⁹ or 1.8 × 10¹⁹. Decode refuses seals shorter than its [minimum seal](#minimum-seal) (48 bits by default) |
| Key index | 6 · 4 · 8 characters | 2.2 × 10⁹, 1.7 × 10⁶ or 2.8 × 10¹² possible indexes |

**Room for fields** (bits, rounded down as the meter shows them) with one setting changed; changes add up. On standard tokens the first changed setting costs 5.5 bits for storing the settings; on stealth tokens 1.6.

| Setting | MIFARE | MIFARE stealth | Sticker | Sticker stealth |
|---|---|---|---|---|
| Defaults | 261.5 | 241.8 | 1,372.1 | 1,369.8 |
| Other key stretching or hash | 256.0 | 240.2 | 1,366.6 | 1,368.2 |
| Strong error correction | 240.3 | – | 1,344.3 | – |
| 32-bit seal | 272.0 | 256.2 | 1,382.6 | 1,368.2 |
| 64-bit seal | 240.0 | 224.2 | 1,350.6 | 1,368.2 |
| 4-character index | 266.4 | 250.5 | 1,377.0 | 1,370.5 |
| 8-character index | 245.7 | 229.9 | 1,356.3 | 1,365.9 |

Sticker stealth tokens are sized for the largest possible body with their settings, so every field combination fits them. Standard sticker tokens with strong error correction, a 64-bit seal or an 8-character index have less than the 1,364.5 bits the costliest combination needs: the meter shows when fields don't fit.

A seed is only as hard to guess as the weakest key stretching any of its tokens used, so pick one stretching per seed.

### Minimum seal

The seal length is chosen by whoever makes the token and stored in it, so a forger could pick the shortest one: about 4.3 billion tokens checked per success with a 32-bit seal instead of 2.8 × 10¹⁴, if they can get that many checked. Decode therefore has its own setting, **Minimum seal** (Decode view, under **Advanced**): the shortest seal it accepts.

| Minimum | Accepts |
|---|---|
| 24 bits | Everything, including the 44-character tokens of the first version of the page (24-bit seal, no key stretching: a guessed forgery passes 1 in 16.8 million times) |
| 32 bits | 32-, 48- and 64-bit seals |
| **48 bits** (default) | 48- and 64-bit seals: every token the page makes with the default seal, and all older formats except the 44-character one |
| 64 bits | Only 64-bit seals, so use it only if every token you check was forged with one |

A refused token gets a message that names its seal length and the setting. A token accepted only because the minimum was lowered says so under the result, because the setting is easy to forget: it is saved in the browser (`localStorage`) and applies to every check until changed. A stealth token with a shorter seal is still recognised, but only as given (never repaired, never accepted), so that it is reported as too short instead of as a wrong seed. Typo repairs that would give a seal below the minimum are not offered.

### Token format with changed settings (v8)

`Y = code × Q + (masked index × N + ciphertext) × 2^S + seal`

- **code**: which settings: 5 stretchings × 3 seal lengths × 3 index lengths, so 44 combinations with standard error correction (the defaults are a v7 token) and 45 with strong, all equally likely (5.46 or 5.49 bits). The stretchings, in code order: PBKDF2-SHA256 600,000, PBKDF2-SHA256 2,400,000, scrypt, PBKDF2-SHA512 600,000, PBKDF2-SHA512 2,400,000. *Q* = ⌊values *Y* can take / combinations⌋, *S* = seal bits, *N* = ⌊*Q* / (36^*k* × 2^*S*)⌋ for a *k*-character index.
- **Standard error correction:** `X = m × Y + r8`, with v7's *m* and *r8* = 36 (MIFARE) or 51 (sticker). *r8* − *r* is not a change one wrong character can make, so one typo never turns a v7 token into a v8 token or back. Like *r*, *r8* fails blank, repeating and near-blank data and older tokens. A token with one typo can still look like a token of the other kind with a different typo (for about 1 single typo in 4 on MIFARE, 1 in 3 on a sticker: 15 × 96 / 5,071 and 15 × 374 / 13,305 wrong changes on average land on the other remainder). Decode then lists every repair, and the seal decides.
- **Strong error correction:** *Y* in hex (89 characters, sticker 365), then the check characters of a BCH code over GF(16), one element per hex character, with 4 consecutive roots: GF(16²) with roots η⁰…η³ of order 255 for MIFARE (7 characters), GF(16³) with roots η¹⁰⁶…η¹⁰⁹ of order 819 for the sticker (9). These are the shortest such codes at these lengths. It corrects any 2 wrong characters; other damage passes the check about 1 in 2²⁸ (2³⁶) times, and with 3 or more wrong characters Decode may suggest a repair that the seal then rejects. A fixed offset on the check characters keeps blank data, and anything one character from it, more than 2 characters from any valid token, and makes no repeating data or older token valid. `tools/choose-check.js` finds *r8*, the codes and the offsets.
- **Keys:** the chosen stretch of the seed, with salt `aegis-crypto-forge/v8/` + `pbkdf2-600k`, `pbkdf2-2400k`, `scrypt-32m`, `pbkdf2-sha512-600k` or `pbkdf2-sha512-2400k` + `/` + key index, split with HKDF (`aegis/v8/<settings>/mac` and `…/enc`, settings written as for example `e1k2s64i8`, with `k` the stretching's number 0–4). The seal is HMAC-SHA256 over `aegis/v8`, token length, the settings, index and body; the index mask hashes `aegis/v8/index`, the settings and the seal. Encryption as in v7.
- **scrypt** follows RFC 7914: its two PBKDF2 steps use the browser's crypto, the memory-hard middle (ROMix with Salsa20/8) is plain JavaScript that pauses now and then to keep the page responsive. The tests compare it with Node's built-in scrypt.
- **Decoding:** strong v8 is tried first (its check is the strictest), then v7, v8 with standard error correction, v6 and v5; a token that passes more than one is tried as each, and the seal decides.

**Stealth v4** (stealth with changed settings): salt (4 bytes) ‖ seal (4, 6 or 8 bytes) ‖ ciphertext. The plaintext starts with which index length (1 of 3) and the index, then the v7 body. Keys: the chosen stretch with salt `aegis-crypto-forge/stealth/` (+ the stretching's name and `/`, for any but the standard one) + the token's salt; HKDF labels `aegis/s4/mac`, `aegis/s4/enc`; the seal covers `aegis/s4`, the settings, salt, length and plaintext. Nothing in the token shows its settings, so Decode tries the standard PBKDF2 first (stealth v1 to v4, every seal length), then the others cheapest first: scrypt, PBKDF2-SHA512, PBKDF2 ×4, PBKDF2-SHA512 ×4. A stealth token with a slower stretching takes longer to verify, and a stealth check with a wrong seed tries them all: about 2.7 s for a MIFARE-size token on that Xeon, 2.9 s for the longest sticker tokens, almost all of it key stretching (the typo search checks each candidate by patching one character of the seal's message, about 5 µs each). To keep the common mistake fast, a stealth token with a slower stretching never passes a standard check: in the rare case that it would (MIFARE: about 1 in 2,400), the page makes it again with a new salt. So for a token that passes one, Decode tries only the standard stretching, and a standard token with a wrong seed fails in about 0.3 s. A 32-bit stealth seal is never searched for typos: with that many tries, so short a seal could match by chance.

## Older tokens

v6 and v5 tokens (standard; v5 starts with `5`) and stealth v1 and v2 tokens can still be **verified**; new tokens are v7 and stealth v3, or v8 and stealth v4 with changed advanced settings. Nothing needs reissuing: the older formats have the same seal, key stretching and encryption strength, only less room.

v4 tokens (the previous 96/392-character format) are refused as unsupported; only test tokens were ever made in it. Neither do v8 tokens from the first build of the advanced settings (commit `c632700`, before the PBKDF2 hash option) verify: their settings code had 26 or 27 combinations instead of 44 or 45.

44-character tokens from the original version of the page (format v2) can still be **verified** once [Minimum seal](#minimum-seal) is set to 24 bits, and are marked as legacy; at the default 48 bits they are refused, because anyone could make one in that format. They can no longer be made. Their protection is much weaker: the seed is used without stretching, the signature is only 24 bits and the scrambling repeats. Reissue them in the current format.

## Security notes

- **The seed is the only real protection.** Use a long, random seed. Each guess costs an attacker 600,000 rounds of key stretching (more with a slower stretching under Advanced), but a short or common seed can still be guessed from a single token.
- **Seal length:** a forger can choose a short seal even if you never do, so Decode refuses seals shorter than its minimum seal (48 bits by default); see [Minimum seal](#minimum-seal).
- **MIFARE Classic keys don't protect the data.** The card's built-in encryption (Crypto1) is broken, and phone-formatted cards use public keys anyway. Anyone can read, wipe or overwrite a sector. They can't forge a valid token, but they can erase one or copy a valid token from another card.
- **Tokens can be copied by design.** They are deliberately not tied to a card or its ID, so the same token verifies wherever it is read: chip, QR code or sticker.
- **Nothing is stored but setups and preferences.** The page keeps the theme, the minimum seal and saved setups in this browser; never the seed. Setup links hold the fields and their values, so treat them like the data on the card.
- **Test seed:** `aegis-test-seed-2026` (index `TEST01`) is published here and used for the test token below. Never use it for real cards.

Test token (v7, MIFARE size, forged 23-12-2026; Internal ID 101, Version 1.0, Project Type 10, Location 1, Expiry Date 31-12-2027, Name / Label TEST CARD), as the three blocks of sector 15 of the test card:

```
B2E208ED80A9E0CF475B52037CD61C40
D9E1508641E1F248E0C39365A040926B
531E6638EB5F9F4117D04A1F3A0AB857
```

It uses 81.0 of the 261.5 bits. The card held a v5 token with the same fields before (`565F6444…7CF4`, in `tests/e2e.js`); that one still verifies.

## Tests

`tests/e2e.js` runs the page in headless Chromium. It covers both card types, every field type at its limits, 2,000 random encode/decode round trips (checking that the body is exactly as big as the meter says and that a set that fits always fits), the field-set coding, the worst case (the costliest texts it can find, and the bound, must fit the sticker), fixed v7 test vectors, the letter model and the dictionary, the checksum's typo guarantee (every 1- and 2-character typo at both lengths, checked exhaustively) and its remainder, typo repair (with and without the seed), tampered and mistyped tokens, stealth tokens (including typo repair), fixed v6, v5 and stealth-v1 tokens, the legacy format, the custom menus, and the layout on phone and desktop widths. For the advanced settings: v8 round trips for every setting with the standard stretching and a few with the slower ones, on both card types, fixed v8 vectors, the room per setting, scrypt against Node's built-in scrypt (including the 32 MB setting), the BCH code (every single wrong character and 2,000 random pairs per size, blank and repeating data, older tokens), the second remainder, typo repair of v8 tokens, stealth v4 tokens, the hash and rounds PBKDF2 gets for each stretching, the re-made slower-stretching stealth tokens and the seedless check that relies on them, the minimum seal (standard, legacy and stealth tokens, remembered across reloads), both Advanced panels, typing dates (dashes, padding, editing inside a date) and the caret while typing, a typo at positions spread over whole stealth tokens, and the BigInt and byte conversions against their byte-by-byte definitions. For the page itself: the bit breakdown (its parts add up to the whole token, it closes with Escape or a click outside) and that changing text moves nothing: the meter readout, the Forge button's label, the card before and after forging, a field's message, the Advanced hints, note and Reset button, and the key index length (Card type stays put). On a 320-pixel phone Stealth, Copy and Forge stay on one row, and from 1280 down to 320 pixels every choice keeps room around its text. For the features of this round: QR codes against python-qrcode for both token sizes, the QR dialog, its downloads and the printed label (the whole token, beside the code); Decode's Expired, Not valid yet and Valid until results; the seed estimate, the meter, Generate, Undo and the eye; saving, loading, deleting (and undoing) setups, the question before loading one over a changed form (and none over the start form or the same setup), setup links and a broken link; and batches: counting up (one key stretching for all), a pasted list with tabs, quotes, accents, ISO dates, Dutch amounts, an unknown column and an empty cell, lines with bad values, stealth batches, Copy all, the CSV file, labels, QR codes stepping through the list, the change marker, the 1,000-token limit, and the layout at 320 pixels.

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
node tests/e2e.js
```

It ends with `ALL PASSED`, or prints `FAIL` lines and exits with code 1.
