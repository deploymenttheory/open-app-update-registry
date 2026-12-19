// Write only the reviewed example snapshot. Never fetch its illustrative URLs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import canonicalize from 'canonicalize';
import { validate, validateFreshness } from './schema.js';

const file = new URL('../docs/v0/cases.json', import.meta.url);
const { valid, auxiliary } = JSON.parse(readFileSync(file, 'utf8'));
const { index, product_view: product, release_view: release } = valid;
const base = new URL('./preview/v0/', import.meta.url);
const output = [
  ['index.json', index, validate],
  ['builds/42/freshness.json', auxiliary.freshness, validateFreshness],
  ['builds/42/google/chrome.json', product, validate],
  ['builds/42/google/chrome/stable/140.0.1000.50.json', release, validate],
];

for (const [path, value, check] of output) {
  if (!check(value)) throw new Error('Invalid example: ' + path);
  const target = fileURLToPath(new URL(path, base));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, canonicalize(value));
}
