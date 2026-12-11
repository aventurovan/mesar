// pogoda: adres pośrednika serwera bazy (aplikacja serwowana z bazy, bez internetu)
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { addEventListener: () => {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ getContext: () => null, style: {} }) };
globalThis.window = globalThis;
globalThis.location = { protocol: 'https:', hostname: 'app.mesar.pl', origin: 'https://app.mesar.pl' };
const { baseUrl } = await import('../www/js/wxmap.js');
const q = 'https://api.open-meteo.com/v1/forecast?latitude=49.8&longitude=19&hourly=cape';
assert.equal(baseUrl(q, { protocol: 'https:', hostname: 'app.mesar.pl', origin: 'https://app.mesar.pl' }), null);
assert.equal(baseUrl(q, { protocol: 'https:', hostname: 'demo.mesar.pl', origin: 'https://demo.mesar.pl' }), null);
assert.equal(baseUrl(q, { protocol: 'file:', hostname: '', origin: 'null' }), null);
assert.equal(baseUrl(q, { protocol: 'http:', hostname: '10.10.0.10', origin: 'http://10.10.0.10' }), 'http://10.10.0.10/api/wx/v1/forecast?latitude=49.8&longitude=19&hourly=cape');
assert.equal(baseUrl('https://example.com/x?a=1', { protocol: 'http:', hostname: '10.10.0.10', origin: 'http://10.10.0.10' }), null);
console.log('WXBASE OK');
