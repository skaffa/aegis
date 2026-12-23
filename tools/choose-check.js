// Chooses the checksums of standard tokens. Run from the repo root:  node tools/choose-check.js
//
// v7: X mod m = r, where X is the whole token as one number.
// m: the smallest modulus for which every wrong hex character, and every pair of wrong
//    characters, changes X mod m, for the token's length. A wrong character at position i
//    (counted from the right) adds e * 16^i to X, with e in -15..15 (not 0). So a single
//    typo is caught when e * 16^i mod m is never 0, and a double typo when no two positions
//    share a remainder (e1 * 16^i = -e2 * 16^j mod m would cancel). Since m > 4095 and m is
//    odd, any run of up to 3 wrong neighbouring characters is caught too.
// r: the smallest remainder that blank or repeating data (any 1 to 3 characters repeated),
//    anything one wrong character away from all 0 or all F, and every token made before
//    v7 (the test fixtures) do not have.
//
// v8 (tokens with changed advanced settings), standard error correction: X mod m = r8, with
//    the same m. r8 is the smallest remainder that avoids the same patterns as r, and for which
//    r8 - r is not a change that one wrong character makes: so one typo never turns a v7 token
//    into a v8 token or back.
// v8, strong error correction: a BCH code over GF(16) on the hex characters, with 4 consecutive
//    powers of an element of order n as roots, which corrects any 2 wrong characters. The
//    shortest such code has 7 check characters at 96 characters (GF(16^2), n = 255) and 9 at 374
//    (GF(16^3), n = 819; GF(16^4) needs 12 or more). A fixed offset is added to the check
//    characters: the smallest one for which blank data (all 0 or all F), and anything one wrong
//    character away from it, is more than 2 characters away from every valid token, and no
//    repeating data (period 1 to 3) and no older token is valid.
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
const V7_TOKENS = [                            // tests/e2e.js: CARD, V7_VECTOR (made with v7)
    'B2E208ED80A9E0CF475B52037CD61C40D9E1508641E1F248E0C39365A040926B531E6638EB5F9F4117D04A1F3A0AB857',
    '1A5D368FD6AFCFE8A528D12DD80EDE4364DFE5ADBD93408E7D58777964FD35F50405415CBA991575D6B5B3BA586BB7E1',
    'EBA2BD2635CE0516BD1CFEBA0405AEF4D337DEBF73208F6346434E9B13C01EDCECB2C99C0498DA6D20BDC334B94A22682D595670DB84FA8F1F61EEBE9BBB3025D285BFA68B7062562F1A8B96AF521792E75789204C582606FDA064349CBC6657B280B4CB09B7B5047F9A25ECBDF54BEC81A52F998297609B4AC69E28166C27A8A88ABB49902165C71DFA809D62DBD8FCD476CCB2B0ED8BE555600DBE1933069F398E82498B429FF4C82B31B769EC8567E044054DD803B79A3368DA'
];
const patterns = len => {                      // repeating data (period 1 to 3)
    const out = [];
    for (let period = 1; period <= 3; period++) for (let v = 0; v < 16 ** period; v++) {
        const unit = v.toString(16).toUpperCase().padStart(period, '0');
        out.push(unit.repeat(Math.ceil(len / period)).slice(0, len));
    }
    return out;
};
const nearBlank = len => {                     // one wrong character away from all 0 or all F
    const out = [];
    for (const c of '0F') {
        const blank = c.repeat(len);
        for (let i = 0; i < len; i++) for (const d of HEX) if (d !== c) out.push(blank.slice(0, i) + d + blank.slice(i + 1));
    }
    return out;
};
const results = {};
for (const len of LENGTHS) {
    let m = 30 * len + 1;                      // fewer remainders than 30 per position cannot work
    while (!catchesAllDoubleTypos(m, len)) m++;
    const M = BigInt(m), mod = hex => BigInt('0x' + hex) % M;
    const avoid = new Set();
    for (const t of patterns(len)) avoid.add(mod(t));
    for (const t of nearBlank(len)) avoid.add(mod(t));
    for (const t of BEFORE_V7) if (t.length === len) avoid.add(mod(t));
    let r = 0n;
    while (avoid.has(r)) r++;
    console.log(`${len} hex characters: m = ${m} (${Math.log2(m).toFixed(3)} bits), r = ${r}  (${M - BigInt(avoid.size)} of ${m} remainders allowed)`);
    results[len] = { m, r: Number(r), avoid };
}

/* ---------------- v8, standard error correction: a second remainder ---------------- */
for (const len of LENGTHS) {
    const { m, r, avoid } = results[len];
    const oneTypo = new Set();                 // X mod m changes that one wrong character makes
    let p = 1;
    for (let i = 0; i < len; i++, p = p * 16 % m) for (let e = -15; e <= 15; e++) if (e) oneTypo.add(((e * p) % m + m) % m);
    let r8 = 0;
    while (r8 === r || avoid.has(BigInt(r8)) || oneTypo.has(((r8 - r) % m + m) % m)) r8++;
    console.log(`${len} hex characters, v8: r8 = ${r8}`);
}

/* ---------------- v8, strong error correction: BCH code and offset ---------------- */
// GF(16) = GF(2)[x] / (x^4 + x + 1). GF(16^k) = GF(16)[y] / (q(y)), with q the first monic
// polynomial of degree k (lower coefficients read as base-16 digits, counting up) for which y
// is primitive. Elements are integers whose base-16 digits are the coefficients.
const EXP16 = [], LOG16 = [];
for (let i = 0, v = 1; i < 15; i++) { EXP16[i] = v; LOG16[v] = i; v <<= 1; if (v & 16) v ^= 0b10011; }
const mul16 = (a, b) => a && b ? EXP16[(LOG16[a] + LOG16[b]) % 15] : 0;
function makeField(k) {
    const size = 16 ** k, order = size - 1;
    const digits = v => Array.from({ length: k }, (_, i) => Math.floor(v / 16 ** i) % 16);
    const value = d => d.reduce((s, x, i) => s + x * 16 ** i, 0);
    for (let qv = 1; qv < size; qv++) {
        const q = digits(qv), exp = new Int32Array(order), log = new Int32Array(size).fill(-1);
        let x = 1, ok = true;
        for (let i = 0; i < order && ok; i++) {
            if (log[x] !== -1) { ok = false; break; }
            exp[i] = x; log[x] = i;
            const d = [0, ...digits(x)], top = d.pop();          // times y, then y^k = q(y) - y^k
            for (let j = 0; j < k; j++) d[j] ^= mul16(top, q[j]);
            x = value(d);
        }
        if (!ok || x !== 1) continue;
        const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % order] : 0;
        const pow = (a, e) => a ? exp[((log[a] * e) % order + order) % order] : 0;
        const inv = a => exp[(order - log[a]) % order];
        return { k, q: qv, order, exp, log, mul, pow, inv };
    }
    throw new Error('no primitive polynomial');
}
function makeCode(L, k, n, a) {
    const F = makeField(k), eta = F.exp[F.order / n];
    const U = new Set();
    for (let j = 0; j < 4; j++) for (let e = (a + j) % n; !U.has(e); e = e * 16 % n) U.add(e);
    let g = [1];
    for (const e of U) {
        const root = F.pow(eta, e), next = new Array(g.length + 1).fill(0);
        for (let i = 0; i < g.length; i++) { next[i + 1] ^= g[i]; next[i] ^= F.mul(g[i], root); }
        g = next;
    }
    if (g.some(c => c > 15)) throw new Error('generator is not over GF(16)');
    const loc = i => F.pow(eta, L - 1 - i);    // locator of the character at string index i
    const single = (i, e) => [0, 1, 2, 3].map(j => F.mul(e, F.pow(loc(i), a + j)));
    const syn = digs => [0, 1, 2, 3].map(j => { const z = F.pow(eta, a + j); let s = 0; for (const d of digs) s = F.mul(s, z) ^ d; return s; });
    // At most 2 errors that explain syndromes S, or null.
    function decode(S) {
        if (S.every(s => !s)) return [];
        const { mul, inv, pow } = F;
        const det = mul(S[1], S[1]) ^ mul(S[0], S[2]);
        let found;
        if (det) {
            const s1 = mul(mul(S[1], S[2]) ^ mul(S[0], S[3]), inv(det)), s2 = mul(mul(S[1], S[3]) ^ mul(S[2], S[2]), inv(det));
            const roots = [];
            for (let i = 0; i < L; i++) { const X = loc(i); if (!(mul(X, X) ^ mul(s1, X) ^ s2)) roots.push([i, X]); }
            if (roots.length !== 2) return null;
            const [[i1, X1], [i2, X2]] = roots;
            const Y1 = mul(S[1] ^ mul(S[0], X2), inv(X1 ^ X2)), Y2 = S[0] ^ Y1;
            found = [[i1, mul(Y1, inv(pow(X1, a)))], [i2, mul(Y2, inv(pow(X2, a)))]];
        } else {
            if (!S[0] || !S[1]) return null;
            const X = mul(S[1], inv(S[0]));
            if (mul(S[1], X) !== S[2] || mul(S[2], X) !== S[3]) return null;
            let i = 0;
            while (i < L && loc(i) !== X) i++;
            if (i === L) return null;
            found = [[i, mul(S[0], inv(pow(X, a)))]];
        }
        return found.every(([, e]) => e > 0 && e < 16) ? found : null;
    }
    return { F, g, r: g.length - 1, L, n, a, loc, single, syn, decode };
}
const xor4 = (A, B) => A.map((x, j) => x ^ B[j]);
const BCH = { 96: [2, 255, 0], 374: [3, 819, 106] };   // k, n, first root exponent (shortest codes, see top)
for (const len of LENGTHS) {
    const C = makeCode(len, ...BCH[len]);
    const Q = 16 ** C.F.k, key = S => ((S[3] * Q + S[2]) * Q + S[1]) * Q + S[0];
    const digs = h => [...h].map(c => parseInt(c, 16));
    // Offset t (r check digits): syndromes of t placed on the check characters, by linearity.
    const unit = [];                           // unit[i][v]: syndromes of value v at check digit i (0 = leftmost)
    for (let i = 0; i < C.r; i++) { unit.push([]); for (let v = 0; v < 16; v++) unit[i].push(C.single(len - C.r + i, v)); }
    const synOffset = t => { let S = [0, 0, 0, 0]; for (let i = 0; i < C.r; i++) S = xor4(S, unit[i][Math.floor(t / 16 ** (C.r - 1 - i)) % 16]); return S; };
    const exact = new Set([...patterns(len), ...BEFORE_V7, ...V7_TOKENS].filter(t => t.length === len).map(t => key(C.syn(digs(t)))));
    const blanks = [...['0', 'F'].map(c => c.repeat(len)), ...nearBlank(len)].map(t => C.syn(digs(t)));
    // Small field: a table of every syndrome that up to 2 wrong characters give; large field: decode.
    let near = null;
    if (len <= 96) {
        near = new Set([key([0, 0, 0, 0])]);
        const ones = [];
        for (let i = 0; i < len; i++) for (let e = 1; e < 16; e++) ones.push(C.single(i, e));
        for (const S of ones) near.add(key(S));
        for (let i = 0; i < len; i++) for (let e = 1; e < 16; e++) for (let j = i + 1; j < len; j++) for (let f = 1; f < 16; f++) near.add(key(xor4(ones[i * 15 + e - 1], ones[j * 15 + f - 1])));
    }
    const correctable = S => near ? near.has(key(S)) : C.decode(S) !== null;
    let t = 1;
    for (; ; t++) {
        const T = synOffset(t);
        if (exact.has(key(T))) continue;       // valid word = codeword + offset: syndromes equal the offset's
        if (!blanks.some(S => correctable(xor4(S, T)))) break;
    }
    console.log(`${len} hex characters, v8 strong: GF(16^${C.F.k}), q = ${C.F.q}, n = ${C.n}, roots eta^${C.a}..eta^${C.a + 3}, ${C.r} check characters, g = [${C.g.join(', ')}] (x^0 first), offset = ${t.toString(16).toUpperCase().padStart(C.r, '0')}`);
}
