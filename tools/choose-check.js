// Chooses the v7 checksum: X mod m = r, where X is the whole token as one number.
// Run from the repo root:  node tools/choose-check.js
//
// m: the smallest modulus for which every wrong hex character, and every pair of wrong
//    characters, changes X mod m, for the token's length. A wrong character at position i
//    (counted from the right) adds e * 16^i to X, with e in -15..15 (not 0). So a single
//    typo is caught when e * 16^i mod m is never 0, and a double typo when no two positions
//    share a remainder (e1 * 16^i = -e2 * 16^j mod m would cancel). Since m > 4095 and m is
//    odd, any run of up to 3 wrong neighbouring characters is caught too.
// r: the smallest remainder that blank or repeating data (any 1 to 3 characters repeated),
//    anything one wrong character away from all 0 or all F, and every token made before
//    v7 (the test fixtures) do not have.
const LENGTHS = [96, 374];                     // hex characters: MIFARE Classic sector, NFC sticker
const BEFORE_V7 = [                            // tests/e2e.js: OLD_V4, CARD, OLD.s1classic, OLD.v5sticker, V6_VECTOR
    '4C3D7BB2A85B11B6ED12CA7EB812505BDCA39F46282F59409D79930DAEC3A3DE55194E8BE6E74C80893584E2779C22BF',
    '565F644427015E623576E846A7303AD85CD59D646301403F6D6A004727625E941DA684A30DA2EE33D1A34A667FF37CF4',
    '0EEBE4268EFE62D6C081ADB7729AE78BBA5260B0EF53F19C81B68A96915DFF886074009B052FA71B434959C28E745F2A',
    'DF67852D6D4EB51E2911F0153A8B606778B03C78B23CD95658F570DD6221E7FFE0BF21949978F6AB5ABE363B07DFFA81',
    '56A12EA9A8D7DFF56A3550C91D5253301F4E16D17909DB41905D374667F13BAB78309446D6814684B69D08583EED6AC2A8795144EFFBA40414F5CA5DA244ADB6834F4686A733E132956A4E62B1991D2F0CBE8AFDB184ECF307093AB52DB42E7F40DE23AD3D309F073E7A745A9F7FCE675754F5E2B7338B5688FC7889070D7DE94E8D72927B9C455C3DBD23A74DC98835FC2A94CA2800F3BE92F36A8FBDD589E8C93DE0890BBB734BD27C91E29BAAB7FA3ED090920B66E4B251632A',
    '21D7C820F2676C33EE350E3D969F756D42AC70340A152EF10687944C749CD3A89A8E1534818B84B7420CB5259F9288A1F03001A65DF8CB1FDD9542C9F1A7C7B65B3952A37583ED9619096482B22F18E9C7DFAAACD1229ABDCE09DB72BE91A82BC2FE450521942E5559CEA0A70DCA1D3A6A6C4B593847C4D90186151EDADC0D0AC2031697832F6BBEAE2C0985FC183D8B7039394E293FB1D14D5A6F630CDC68D6492DD9E03345F2BFA99D2400FF214E5457B0F23947577643E2F493'
];

function catchesAllDoubleTypos(m, len) {
    const owner = new Map();                   // remainder -> position that produces it
    let p = 1;                                 // 16^i mod m
    for (let i = 0; i < len; i++) {
        for (let e = -15; e <= 15; e++) {
            if (!e) continue;
            const r = ((e * p) % m + m) % m;
            if (r === 0) return false;
            const q = owner.get(r);
            if (q !== undefined && q !== i) return false;
            owner.set(r, i);
        }
        p = p * 16 % m;
    }
    return true;
}
const HEX = '0123456789ABCDEF';
for (const len of LENGTHS) {
    let m = 30 * len + 1;                      // fewer remainders than 30 per position cannot work
    while (!catchesAllDoubleTypos(m, len)) m++;
    const M = BigInt(m), mod = hex => BigInt('0x' + hex) % M;
    const avoid = new Set();
    for (let period = 1; period <= 3; period++) for (let v = 0; v < 16 ** period; v++) {
        const unit = v.toString(16).toUpperCase().padStart(period, '0');
        avoid.add(mod(unit.repeat(Math.ceil(len / period)).slice(0, len)));
    }
    for (const c of '0F') {
        const blank = c.repeat(len);
        for (let i = 0; i < len; i++) for (const d of HEX) if (d !== c) avoid.add(mod(blank.slice(0, i) + d + blank.slice(i + 1)));
    }
    for (const t of BEFORE_V7) if (t.length === len) avoid.add(mod(t));
    let r = 0n;
    while (avoid.has(r)) r++;
    console.log(`${len} hex characters: m = ${m} (${Math.log2(m).toFixed(3)} bits), r = ${r}  (${M - BigInt(avoid.size)} of ${m} remainders allowed)`);
}
