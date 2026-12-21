import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isScalar, parseDocument, visit } from 'yaml';
import { validate } from './schema.js';

const pilot = JSON.parse(readFileSync(new URL('./fixtures/pilot.json', import.meta.url)));
const read = id => readFileSync(new URL('../products/' + id + '.yaml', import.meta.url), 'utf8');

function decode(text) {
  const doc = parseDocument(text, { uniqueKeys: true });
  assert.deepEqual([...doc.errors, ...doc.warnings], [], 'invalid YAML');
  visit(doc, {
    Pair(_, pair) {
      assert.ok(isScalar(pair.key) && typeof pair.key.value === 'string', 'expected string key');
    },
    Scalar(_, node) {
      assert.ok(!node.tag, 'explicit tag');
      if (typeof node.value === 'number') {
        assert.ok(Number.isFinite(node.value), 'non-finite number');
        if (Number.isInteger(node.value)) assert.ok(Number.isSafeInteger(node.value), 'unsafe integer');
      }
    },
  });
  return doc.toJS({ maxAliasCount: 0 });
}

// Review each full expression because a matching filename can still point
// to an unexpected destination.
function powerShellSelector(example, platform, artifact) {
  const name = example.targets[platform].split('/').pop();
  const asset = name.replace(example.version, '" + r.tag_name.substring(1) + "');
  return 'doc.filter(r, !r.draft && !r.prerelease && r.tag_name.matches("^v[0-9]+[.][0-9]+[.][0-9]+$")) ' +
    `.map(r, r.assets.filter(a, a.name == "${asset}") ` +
    `.map(a, {"version": r.tag_name.substring(1), "artifacts": {"${artifact}": {"url": a.browser_download_url}}})).flatten()`;
}

function firefoxSelector(example, platform, artifact) {
  const url = example.targets[platform].replaceAll(example.version, '" + doc.LATEST_FIREFOX_VERSION + "');
  return `[{"version": doc.LATEST_FIREFOX_VERSION, "artifacts": {"${artifact}": { "url": "${url}"}}}]`;
}

function check(id, product) {
  assert.ok(validate(product), id + ': ' + JSON.stringify(validate.errors));
  const expected = pilot[id];
  const selector = id === 'mozilla/firefox' ? firefoxSelector : powerShellSelector;
  assert.equal(product.id, id, 'path does not match product ID');
  assert.deepEqual(product.external, expected.external, 'catalogue mapping');
  const { macos, windows } = product.platforms;
  assert.deepEqual(macos.identity.bundle_ids, [expected.bundle], 'bundle identifier');
  assert.deepEqual(macos.signing.team_ids, [expected.team], 'team ID');
  assert.equal(windows.identity.arp[0].name, expected.arp, 'Windows identity');
  assert.deepEqual(windows.signing.signers, [{ subject_o: expected.organization }], 'signer');
  const feeds = product.channels[0].feeds;
  for (const { platform, discover, artifacts } of feeds) {
    assert.deepEqual(product.platforms[platform].download_hosts, expected.hosts, 'download hosts');
    for (const file of artifacts) {
      assert.ok(!Object.hasOwn(file, 'url'), 'second locator alongside the selector');
      assert.equal(discover.select, selector(expected, platform, file.id),
        `${id} ${platform} installer selector`);
    }
  }
  return feeds;
}

test('pilotTargets selects the four reviewed stable files', () => {
  const targets = [];
  for (const id of Object.keys(pilot)) {
    const product = decode(read(id));
    const feeds = check(id, product);
    assert.equal(product.channels.length, 1);
    assert.equal(product.channels[0].id, 'stable');
    assert.equal(product.channels[0].track, 'stable');
    const firefox = id === 'mozilla/firefox';
    assert.equal(product.channels[0].version_scheme, firefox ? 'dotted' : 'semver');
    for (const { platform, discover, artifacts } of feeds) {
      const [file] = artifacts;
      assert.equal(artifacts.length, 1);
      targets.push([id, platform, file.type, file.arch]);
      assert.equal(file.url_kind, 'versioned');
      assert.equal(file.scope, 'machine');
      if (firefox) {
        assert.equal(discover.strategy, 'json');
        assert.equal(discover.url, 'https://product-details.mozilla.org/1.0/firefox_versions.json');
      } else {
        assert.equal(discover.strategy, 'github');
        assert.equal(discover.params.repo, 'PowerShell/PowerShell');
      }
    }
  }
  assert.deepEqual(targets.sort(), [
    ['microsoft/powershell', 'macos', 'pkg', 'arm64'],
    ['microsoft/powershell', 'windows', 'msi', 'x64'],
    ['mozilla/firefox', 'macos', 'pkg', 'universal'],
    ['mozilla/firefox', 'windows', 'msi', 'x64'],
  ]);
});

function rejectDestination(id, before, after) {
  const original = decode(read(id));
  for (const [i, feed] of original.channels[0].feeds.entries()) {
    const product = structuredClone(original);
    const { discover } = product.channels[0].feeds[i];
    discover.select = discover.select.replace(before, after);
    assert.throws(() => check(id, product), /installer selector/, id + ' ' + feed.platform);
  }
}

test('PowerShell requires the reviewed GitHub asset URL', () => {
  rejectDestination('microsoft/powershell', 'a.browser_download_url', '"https://undeclared.invalid/file"');
});

test('Firefox rejects a second destination ahead of the reviewed installer URL', () => {
  rejectDestination('mozilla/firefox', '"url": ', '"url": "https://undeclared.invalid/" + ');
});

test('pilotInvalid rejects unreviewed and conflicting mappings', () => {
  for (const id of Object.keys(pilot)) {
    const original = decode(read(id));
    const invalid = (change, diagnostic) => {
      const product = structuredClone(original);
      change(product);
      assert.throws(() => check(id, product), diagnostic);
    };
    invalid(p => { p.id = 'wrong/app'; }, /path/);
    invalid(p => { delete p.platforms.macos.signing.team_ids; }, /team_ids/);
    invalid(p => { p.platforms.windows.signing.signers[0].subject_o = 'Other'; }, /signer/);
    invalid(p => { p.platforms.macos.identity.bundle_ids = ['com.example']; }, /bundle/);
    invalid(p => { p.channels[0].feeds[0].artifacts[0].url = 'https://example.com/second'; }, /locator/);
    invalid(p => { p.external.winget = 'Other.App'; }, /winget/);
    invalid(p => { p.external.winget = ['Other.App']; }, /mapping/);
    invalid(p => { p.platforms.windows.download_hosts.push('other.example'); }, /hosts/);
    check(id, original);
  }
});

test('restricted YAML rejects aliases, duplicate keys, tags and non-JSON data', () => {
  for (const text of ['a: &x [1]\nb: *x', 'a: 1\na: 2', 'a: !custom key', 'a: .nan', 'a: 9007199254740992', 'a: 1\n---\nb: 2']) {
    assert.throws(() => decode(text), text);
  }
});
