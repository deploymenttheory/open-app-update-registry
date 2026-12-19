import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import canonicalize from 'canonicalize';
import { matchesPin, validate } from './schema.js';

function readFixture(name) {
  return JSON.parse(readFileSync(new URL('../docs/v0/' + name, import.meta.url), 'utf8'));
}

const { valid, invalid } = readFixture('cases.json');

test('rejects invalid calendar instants', () => {
  assert.equal(validate({ ...valid.index, generated_at: '2026-02-30T12:00:00Z' }), false);
});

test('accepts 20 valid documents and rejects 43 invalid mutations', () => {
  assert.equal(Object.keys(valid).length, 20);
  assert.equal(invalid.length, 43);
  for (const [name, doc] of Object.entries(valid)) {
    assert.ok(validate(doc), name + ': ' + JSON.stringify(validate.errors));
  }
  for (const mutation of invalid) {
    const doc = structuredClone(valid[mutation.case]);
    const parent = mutation.path.slice(0, -1).reduce((obj, key) => obj[key], doc);
    const key = mutation.path.at(-1);
    if (Object.hasOwn(mutation, 'value')) {
      parent[key] = mutation.value;
    } else {
      assert.ok(Object.hasOwn(parent, key), 'Missing fixture key: ' + key);
      delete parent[key];
    }
    assert.equal(validate(doc), false, JSON.stringify(mutation));
  }
});

test('index links both preview views by path and digest', () => {
  const base = new URL('./preview/v0/', import.meta.url);
  const load = path => JSON.parse(readFileSync(new URL(path, base), 'utf8'));
  const index = load('index.json');
  assert.deepEqual(index, valid.index);
  assert.equal(index.views.length, 2);
  const expected = new Map([
    ['google/chrome.json', valid.product_view],
    ['google/chrome/stable/140.0.1000.50.json', valid.release_view],
  ]);
  for (const { path, sha256 } of index.views) {
    assert.deepEqual(load('builds/' + index.sequence + '/' + path), expected.get(path));
    assert.ok(matchesPin(expected.get(path), sha256), path);
    assert.ok(expected.delete(path));
  }
  assert.equal(expected.size, 0);
});

test('view pins ignore whitespace and detect a one-letter change', () => {
  const product = valid.product_view;
  const pin = valid.index.views.find(v => v.path === 'google/chrome.json').sha256;
  assert.equal(matchesPin(JSON.parse(JSON.stringify(product, null, 2)), pin), true);
  const changed = structuredClone(product);
  changed.product.name = 'Google ChromE';
  assert.ok(validate(changed));
  assert.equal(matchesPin(changed, pin), false);
});

test('preview contains only the three canonical JSON files', () => {
  const base = new URL('./preview/', import.meta.url);
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(fileURLToPath(base), join(entry.parentPath, entry.name)).split(sep).join('/'));
  const expected = new Map([
    ['v0/index.json', valid.index],
    ['v0/builds/42/google/chrome.json', valid.product_view],
    ['v0/builds/42/google/chrome/stable/140.0.1000.50.json', valid.release_view],
  ]);
  assert.deepEqual(files.sort(), [...expected.keys()].sort());
  for (const [path, doc] of expected) {
    assert.equal(readFileSync(new URL(path, base), 'utf8'), canonicalize(doc));
  }
});
