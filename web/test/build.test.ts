import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('static build shows an unsigned warning and rejects damage before publication', t => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const snapshot = join(dir, 'snapshot');
  cpSync(resolve('../contract/preview'), snapshot, { recursive: true });
  const build = (out: string) => spawnSync(process.execPath, [
    resolve('node_modules/.bin/astro'), 'build', '--outDir', join(dir, out),
  ], {
    env: { ...process.env, REGISTRY_SNAPSHOT: snapshot, ASTRO_TELEMETRY_DISABLED: '1' },
    encoding: 'utf8',
  });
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
