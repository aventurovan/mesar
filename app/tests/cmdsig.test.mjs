// Podpisy ramek dowództwa (cmdsig.js): podpis → weryfikacja, zmieniony bajt, powtórka, obcy klucz, bity próby.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const pair = () => { const { privateKey, publicKey } = generateKeyPairSync('ed25519'); const h = (s) => Buffer.from(s, 'base64url').toString('hex'); return { seed: h(privateKey.export({ format: 'jwk' }).d), pub: h(publicKey.export({ format: 'jwk' }).x) }; };
const K = pair(), OBCY = pair();
globalThis.MESAR_TEST_CMD_PUB = K.pub;

const { signFrame, verifyFrame, setCmdSeed, hasCmdKey, sigOn, SIG_LEN } = await import('../www/js/cmdsig.js');
const { encode, decode, T, ACTION_FLAG } = await import('../www/js/sarproto.js');

assert.ok(sigOn());
assert.equal(await setCmdSeed(OBCY.seed), false, 'obce ziarno nie pasuje do klucza publicznego');
assert.equal(hasCmdKey(), false);
assert.equal(await setCmdSeed(K.seed), true);
assert.ok(hasCmdKey());

const akcja = encode({ type: T.ACTION, id: 0, seq: 77, action: 4321, baseLat: 49.77335, baseLon: 18.97189, interval: 60, flags: ACTION_FLAG.ACTIVE }, null);
const s = await signFrame(akcja);
assert.equal(s.length, akcja.length + SIG_LEN);
const f = decode(s, null);
assert.equal(f.action, 4321); assert.equal(f.type, T.ACTION);   // starsze dekodery czytają ramkę mimo dopisanego podpisu
assert.equal(await verifyFrame(s), true);

const zly = s.slice(); zly[8] ^= 1;
assert.equal(await verifyFrame(zly), false, 'zmieniony punkt bazowy');
const proba = s.slice(); proba[0] |= 0x80;
assert.equal(await verifyFrame(proba), true, 'bity numeru próby nie są podpisane');
assert.equal(await verifyFrame(akcja), false, 'ramka bez podpisu');

// powtórka starszej ramki po nowszej
localStorage.setItem('mesar.cmdLastT', JSON.stringify(Math.floor(Date.now() / 1000) + 5));
assert.equal(await verifyFrame(s), false, 'starsza niż ostatnio przyjęta');
localStorage.setItem('mesar.cmdLastT', '0');

// czas spoza okna ±15 min
const rn = Date.now; Date.now = () => rn() - 3600e3; const stara = await signFrame(akcja); Date.now = rn;
assert.equal(await verifyFrame(stara), false, 'ramka sprzed godziny');

const zatw = await signFrame(encode({ type: T.APPROVE, id: 0, seq: 78, target: 5, tag: 1234, code: 4321, ok: false }, null));
assert.equal(await verifyFrame(zatw), true);
assert.equal(decode(zatw, null).target, 5);

if (process.env.CMDSIG_DUMP) writeFileSync(process.env.CMDSIG_DUMP, JSON.stringify({ pub: K.pub, frame: Buffer.from(s).toString('hex') }));
console.log('PODPISY DOWÓDZTWA OK');
