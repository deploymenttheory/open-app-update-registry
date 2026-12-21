import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import canonicalize from 'canonicalize';

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const snapshot = join(dir, 'snapshot');
  cpSync(resolve('../contract/preview'), snapshot, { recursive: true });
  const build = (out: string, base = '/') => spawnSync(process.execPath, [
    resolve('node_modules/.bin/astro'), 'build', '--base', base, '--outDir', join(dir, out),
  ], {
    env: { ...process.env, REGISTRY_SNAPSHOT: snapshot, ASTRO_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8',
  });
  return { dir, snapshot, build };
}

test('static build shows an unsigned warning and rejects damage before publication', t => {
  const { dir, snapshot, build } = setup(t);
  const good = build('good');
  assert.equal(good.status, 0, good.stdout + good.stderr);
  const page = join(dir, 'good/index.html');
  assert.ok(existsSync(page), 'missing preview page');
  const html = readFileSync(page, 'utf8');
  for (const label of ['Unsigned preview', 'Google Chrome', '140.0.1000.50', 'macOS', 'Windows', 'SHA-256']) {
    assert.ok(html.includes(label), label);
  }
  writeFileSync(join(snapshot, 'v0/builds/42/freshness.json'), '{}');
  const bad = build('bad');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout + bad.stderr, /Incorrect digest/);
  assert.equal(existsSync(join(dir, 'bad/v0')), false);
  assert.equal(existsSync(join(dir, 'bad/index.html')), false);
});

test('mixed generations fail before writing any project assets', t => {
  const { dir, snapshot, build } = setup(t);
  const read = (key: string) => JSON.parse(readFileSync(join(snapshot, key), 'utf8'));
  function save(key: string, doc: unknown) {
    const bytes = canonicalize(doc)!;
    writeFileSync(join(snapshot, key), bytes);
    return createHash('sha256').update(bytes).digest('hex');
  }

  // Repair both parent pins so only the generation timestamp exposes the substitution.
  const index = read('v0/index.json');
  const prefix = 'v0/builds/' + index.sequence + '/';
  const product = read(prefix + index.views[0].path);
  const line = product.channels[0].versions[0];
  const release = read(prefix + line.release);
  release.generated_at = '2026-12-15T14:00:00Z';
  line.sha256 = save(prefix + line.release, release);
  index.views[0].sha256 = save(prefix + index.views[0].path, product);
  save('v0/index.json', index);

  const existing = join(dir, 'existing');
  mkdirSync(existing);
  writeFileSync(join(existing, 'index.html'), 'last good build');
  for (const target of ['fresh', 'existing']) {
    const result = build(target, '/open-app-update-registry/');
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /Mismatched ReleaseView/);
  }
  assert.equal(existsSync(join(dir, 'fresh')), false, 'unexpected build output');
  assert.deepEqual(readdirSync(existing), ['index.html']);
  assert.equal(readFileSync(join(existing, 'index.html'), 'utf8'), 'last good build');
});
