import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import canonicalize from 'canonicalize';
import { matchesPin, validate, validateFreshness } from './schema.js';

function readFixture(name) {
  return JSON.parse(readFileSync(new URL('../docs/v0/' + name, import.meta.url), 'utf8'));
}

const { valid, invalid, auxiliary } = readFixture('cases.json');

test('rejects invalid calendar instants', () => {
  assert.equal(validate({ ...valid.index, generated_at: '2026-02-30T12:00:00Z' }), false);
});

test('accepts 27 valid documents and rejects 59 invalid mutations', () => {
  assert.equal(Object.keys(valid).length, 27);
  assert.equal(invalid.length, 59);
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

test('Index pins the ProductView and freshness, version lines pin ReleaseViews', () => {
  const base = new URL('./preview/v0/', import.meta.url);
  const load = path => JSON.parse(readFileSync(new URL(path, base), 'utf8'));
  const index = load('index.json');
  assert.deepEqual(index, valid.index);
  assert.deepEqual(index.views.map(view => view.path), ['google/chrome.json']);
  const generation = 'builds/' + index.sequence + '/';
  const product = load(generation + index.views[0].path);
  assert.deepEqual(product, valid.product_view);
  assert.ok(matchesPin(product, index.views[0].sha256));

  const [channel] = product.channels;
  assert.deepEqual(channel.versions.map(line => line.release), ['google/chrome/stable/140.0.1000.50.json']);
  const [line] = channel.versions;
  const release = load(generation + line.release);
  assert.deepEqual(release, valid.release_view);
  assert.ok(matchesPin(release, line.sha256));
  for (const entry of channel.latest) {
    assert.equal(entry.release, line.release);
    assert.equal(entry.basis, 'computed');
    const artifact = release.artifacts.find(a => a.platform === entry.platform && a.id === entry.artifact);
    assert.equal(artifact.digests.sha256, entry.sha256);
    assert.ok(matchesPin(valid.product, artifact.product_manifest_sha256));
  }

  assert.equal(index.freshness.path, 'freshness.json');
  const freshness = load(generation + index.freshness.path);
  assert.deepEqual(freshness, auxiliary.freshness);
  assert.ok(matchesPin(freshness, index.freshness.sha256));
  assert.equal(matchesPin({}, index.freshness.sha256), false);
  for (const artifact of release.artifacts) {
    for (const [name, evidence] of Object.entries(artifact.checks)) {
      const key = Object.keys(freshness).find(digest => matchesPin(evidence, digest));
      assert.equal(artifact.last_checked_at[name], key ? freshness[key] : evidence.checked_at);
    }
  }
});

test('freshness uses its own schema and requires digest keys and UTC dates', () => {
  assert.equal(validate(auxiliary.freshness), false);
  assert.ok(validateFreshness(auxiliary.freshness));
  assert.equal(validateFreshness({ bad: valid.index.generated_at }), false);
  assert.equal(validateFreshness({ ['a'.repeat(64)]: '2026-02-30T12:00:00Z' }), false);
});

test('a rolling file states its version and a vendor marks an opaque version current', () => {
  const rolling = valid.rolling_lag.artifacts[0];
  assert.equal(rolling.version_binding.observed_version, valid.rolling_lag.version);
  assert.notEqual(rolling.sources[0].version, valid.rolling_lag.version);
  const stated = valid.opaque_release.artifacts[0];
  const [entry] = valid.opaque_view.channels[0].latest;
  assert.equal(entry.basis, 'vendor_stated');
  assert.equal(entry.version, stated.sources.find(s => s.current).version);
  assert.equal(entry.sha256, stated.digests.sha256);
});

test('notarisation comparisons use the manifest and preserve a revoked result', () => {
  const { notarization, notarization_revoked: revoked, notarization_unstated: unstated } = valid;
  assert.equal(notarization.result, 'pass');
  assert.equal(revoked.result, 'fail');
  assert.equal(revoked.notarization.matches_manifest, false);
  assert.equal(unstated.result, 'recorded');
  assert.equal(Object.hasOwn(unstated.notarization, 'matches_manifest'), false);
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

test('preview contains only the four canonical JSON files', () => {
  const base = new URL('./preview/', import.meta.url);
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(fileURLToPath(base), join(entry.parentPath, entry.name)).split(sep).join('/'));
  const expected = new Map([
    ['v0/index.json', valid.index],
    ['v0/builds/42/freshness.json', auxiliary.freshness],
    ['v0/builds/42/google/chrome.json', valid.product_view],
    ['v0/builds/42/google/chrome/stable/140.0.1000.50.json', valid.release_view],
  ]);
  assert.deepEqual(files.sort(), [...expected.keys()].sort());
  for (const [path, doc] of expected) {
    assert.equal(readFileSync(new URL(path, base), 'utf8'), canonicalize(doc));
  }
});
