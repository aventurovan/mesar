/* Każdy moduł ES ładowany przez aplikację (importy statyczne i import() od app.js) jest w pamięci offline service workera (audyt 1.2, 15.12.2026). */
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const W = new URL('../www/', import.meta.url).pathname, sw = fs.readFileSync(W + 'sw.js', 'utf8');
const files = new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]));
const seen = new Set(), stack = ['js/app.js'];
while (stack.length) {
  const f = stack.pop(); if (seen.has(f) || !fs.existsSync(W + f)) continue; seen.add(f);
  for (const m of fs.readFileSync(W + f, 'utf8').matchAll(/(?:import|from)\s*\(?\s*['"](\.\/[^'"]+\.js)['"]/g)) stack.push(path.normalize(path.join(path.dirname(f), m[1])));
}
const missing = [...seen].filter((f) => !files.has(f));
assert.deepEqual(missing, [], 'brak w sw.js FILES: ' + missing.join(', '));
assert.ok(!/install[^\n]*skipWaiting\(\)\)/.test(sw), 'instalacja nie może sama przejmować strony (skipWaiting)');
console.log(`SW OK (${seen.size} modułów)`);
