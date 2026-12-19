import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import canonicalize from 'canonicalize';
import { loadSnapshot } from '../src/lib/snapshot.ts';

const fixture = resolve('../contract/preview');
const index = 'v0/index.json';
const base = 'v0/builds/42/';
const product = base + 'google/chrome.json';
const release = base + 'google/chrome/stable/140.0.1000.50.json';
const freshness = base + 'freshness.json';
function copy(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'registry-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(fixture, root, {recursive: true});
  return root;
}

test('snapshotReject rejects an incorrect ProductView digest', t => {
  const root = copy(t);
  const file = join(root, index);
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  doc.views[0].sha256 = '0'.repeat(64);
  writeFileSync(file, JSON.stringify(doc));
  assert.throws(() => loadSnapshot(root), /digest/);
});

test('snapshotImport reads only linked files offline and keeps the project prefix', t => {
  const root = copy(t);
  const file = join(root, index);
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  doc.base_url = 'https://registry.example/open-app-update-registry/v0/builds/42/';
  writeFileSync(file, JSON.stringify(doc));
  writeFileSync(join(root, 'private.log'), 'private');
  t.mock.method(globalThis, 'fetch', () => assert.fail('outbound request'));
  const snapshot = loadSnapshot(root);
  assert.equal(snapshot.prefix, '/open-app-update-registry/');
  assert.deepEqual([...snapshot.files.keys()].sort(), [index, product, release, freshness].sort());
  for (const [key, bytes] of snapshot.files) assert.deepEqual(bytes, readFileSync(join(root, key)));
  assert.equal(snapshot.products[0].product.id, 'google/chrome');
  assert.equal(snapshot.releases.get('google/chrome/stable/140.0.1000.50.json')?.version, '140.0.1000.50');
});

function pin(value: unknown) {
  return createHash('sha256').update(canonicalize(value)!).digest('hex');
}

for (const issue of ['missing release', 'wrong release digest', 'wrong product', 'escape', 'symlink', 'duplicate key',
  'mixed generation', 'stale view', 'changed latest', 'stale freshness', 'unlinked freshness', 'wrong release identity',
  'invalid schema', 'changed summary', 'invalid release path']) {
  test('snapshotReject ' + issue, t => {
    const root = copy(t);
    const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'));
    const save = (file: string, value: unknown) => writeFileSync(join(root, file), JSON.stringify(value));
    const i = read(index), p = read(product), r = read(release);
    const channel = p.channels[0], line = channel.versions[0];
    switch (issue) {
      case 'wrong product': p.product.id = 'other/browser'; break;
      case 'wrong release identity': r.version = '141'; break;
      case 'escape': i.views[0].path = '../42/google/chrome.json'; break;
      case 'mixed generation': i.base_url = 'https://registry.example/v0/builds/41/'; break;
      case 'stale view': r.generated_at = '2026-12-14T00:00:00Z'; break;
      case 'changed latest': channel.latest[0].sha256 = '0'.repeat(64); break;
      case 'changed summary': channel.latest[0].checks.signature = 'fail'; break;
      case 'invalid schema': p.extra = true; break;
      case 'invalid release path': line.release = 'google/chrome/stable/141.json'; break;
      case 'stale freshness': save(freshness, {}); i.freshness.sha256 = pin({}); break;
      case 'unlinked freshness': save(freshness, {}); break;
    }
    save(release, r);
    line.sha256 = issue === 'wrong release digest' ? '0'.repeat(64) : pin(r);
    save(product, p);
    i.views[0].sha256 = pin(p);
    save(index, i);
    if (issue === 'missing release') unlinkSync(join(root, release));
    if (issue === 'symlink') {
      unlinkSync(join(root, product));
      symlinkSync(join(fixture, product), join(root, product));
    }
    if (issue === 'duplicate key') {
      writeFileSync(join(root, index), '{"sequence":42,' + JSON.stringify(i).slice(1));
    }
    assert.throws(() => loadSnapshot(root));
  });
}
