import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import canonicalize from 'canonicalize';
import { visit } from 'jsonc-parser';
import schema from '../../../docs/v0/registry.schema.json';

type Pin = { path: string; sha256: string };
type Timed = { generated_at: string };
type Index = Timed & { sequence: number; base_url: string; expires_at: string; views: Pin[]; freshness: Pin };
type Target = { platform: string; arch: string; url?: string; obtain?: string; flags: string[] };
type Latest = Target & {
  artifact: string; version: string; revision: number; release: string; sha256: string;
  checks: Record<string, string>; basis: string;
};
type Channel = {
  id: string; latest: Latest[];
  versions: {version: string; release: string; sha256: string; first_seen: string; platforms: string[]}[];
};
type Identifiers = Record<string,(string | Record<string,string>)[]>;
type Product = Timed & {
  product: {id: string; name: string; vendor: { name: string }; summary?: string; aliases?: string[]; categories?: string[];
    platforms?: Record<string,{identity:Identifiers}>; external?: Identifiers};
  channels: Channel[];
};
type Evidence = { checked_at: string; result: string; subject: {sha256: string} };
type Artifact = Target & {
  id: string; type: string; first_seen: string; sources: {source:string; ref:string; version?:string; seen_at:string}[]; digests: {sha256: string}; checks: Record<string, Evidence>;
  last_checked_at: Record<string, string>;
};
type Release = Timed & {
  product: string; channel: string; version: string; revision: {number: number};
  artifacts: Artifact[]; first_seen: string; notices: unknown[];
};
type Documents = { Index: Index; ProductView: Product; ReleaseView: Release; FreshnessMap: Record<string, string> };

const ajv = new Ajv2020({ strictTypes: false });
addFormats(ajv);
ajv.addSchema(schema);

function digest(value: unknown) {
  return createHash('sha256').update(canonicalize(value)!).digest('hex');
}

// Reject duplicate keys before JSON.parse can silently overwrite a previous value.
function parse(bytes: Buffer, key: string): unknown {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const levels: Set<string>[] = [];
  visit(text, {
    onObjectBegin() { levels.push(new Set()); },
    onObjectProperty(name) {
      const names = levels.at(-1)!;
      if (names.has(name)) throw new Error('Duplicate key in ' + key);
      names.add(name);
    },
    onObjectEnd() { levels.pop(); },
    onLiteralValue(value) {
      if (typeof value === 'number' && (!Number.isFinite(value) ||
        (Number.isInteger(value) && !Number.isSafeInteger(value)))) throw new Error('Unsafe number in ' + key);
    },
    onError() { throw new Error('Malformed JSON in ' + key); },
  }, { disallowComments: true });
  return JSON.parse(text);
}

function readLocal(root: string, key: string) {
  let path = root;
  for (const part of key.split('/')) {
    if (!/^[a-zA-Z0-9_~-][a-zA-Z0-9_~.-]*$/.test(part)) throw new Error('Unsafe path ' + key);
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw new Error('Symlink in ' + key);
  }
  if (!lstatSync(path).isFile()) throw new Error('Expected file ' + key);
  return readFileSync(path);
}

function validateChecks(a: Artifact, freshness: Record<string, string>) {
  const times: Record<string, string> = {};
  for (const [name, evidence] of Object.entries(a.checks)) {
    if (evidence.subject.sha256 !== a.digests.sha256) throw new Error('Wrong check subject for ' + a.id);
    times[name] = freshness[digest(evidence)] ?? evidence.checked_at;
  }
  if (!isDeepStrictEqual(times, a.last_checked_at)) throw new Error('Incorrect freshness for ' + a.id);
}

function validateLatest(channel: Channel, releases: Map<string, Release>) {
  const targets = new Set<string>();
  for (const entry of channel.latest) {
    const key = [entry.platform, entry.arch, entry.artifact].join('/');
    const line = channel.versions.find(v => v.release === entry.release && v.version === entry.version);
    const release = releases.get(entry.release);
    if (targets.has(key) || !line || release?.revision.number !== entry.revision) {
      throw new Error('Invalid latest link ' + entry.release);
    }
    targets.add(key);
    const matches = release.artifacts.filter(a => a.platform === entry.platform &&
      a.id === entry.artifact && a.arch === entry.arch);
    const a = matches[0];
    if (matches.length !== 1 || entry.sha256 !== a.digests.sha256 || entry.url !== a.url ||
        entry.obtain !== a.obtain || !isDeepStrictEqual(entry.flags, a.flags)) {
      throw new Error('Latest artifact mismatch ' + key);
    }
    const summary = Object.fromEntries(Object.entries(a.checks).map(([name, e]) => [name, e.result]));
    if (!isDeepStrictEqual(summary, entry.checks)) throw new Error('Incorrect check summary ' + key);
  }
}

function segment(version: string) {
  return /^[0-9]+(?:[.][0-9]+)*$/.test(version) ? version : '~' + Buffer.from(version).toString('base64url');
}

// Build a complete in-memory allowlist. Callers receive no partial generation on failure.
export function loadSnapshot(root = process.env.REGISTRY_SNAPSHOT || resolve('../contract/preview')) {
  if (lstatSync(root).isSymbolicLink()) throw new Error('Symlink at snapshot root');
  const files = new Map<string, Buffer>();
  function read<K extends keyof Documents>(key: string, kind: K, pin?: string): Documents[K] {
    if (files.has(key)) throw new Error('Duplicate path ' + key);
    const bytes = readLocal(root, key);
    const value = parse(bytes, key);
    const validate = ajv.getSchema<Documents[K]>(schema.$id + '#/$defs/' + kind);
    if (!validate || !validate(value)) throw new Error('Invalid ' + kind + ' at ' + key);
    if (pin && digest(value) !== pin) throw new Error('Incorrect digest for ' + key);
    files.set(key, bytes);
    return value as Documents[K];
  }

  const index = read('v0/index.json', 'Index');
  const base = new URL(index.base_url);
  const generation = 'v0/builds/' + index.sequence + '/';
  if (base.protocol !== 'https:' || base.search || base.hash || base.username || base.password ||
      !base.pathname.endsWith('/' + generation) || Date.parse(index.generated_at) >= Date.parse(index.expires_at)) {
    throw new Error('Invalid generation base or dates');
  }
  const prefix = base.pathname.slice(0, -generation.length);
  const freshness = read(generation + index.freshness.path, 'FreshnessMap', index.freshness.sha256);
  const releases = new Map<string, Release>();
  const products = index.views.map(pin => {
    const view = read(generation + pin.path, 'ProductView', pin.sha256);
    const id = view.product.id;
    if (pin.path !== id + '.json' || view.generated_at !== index.generated_at) {
      throw new Error('Mismatched ProductView ' + pin.path);
    }
    for (const channel of view.channels) {
      for (const line of channel.versions) {
        const expected = [id, channel.id, segment(line.version)].join('/') + '.json';
        if (line.release !== expected) throw new Error('Invalid release path ' + line.release);
        const release = read(generation + line.release, 'ReleaseView', line.sha256);
        if (release.generated_at !== index.generated_at || release.product !== id ||
            release.version !== line.version || release.channel !== channel.id || release.first_seen !== line.first_seen) {
          throw new Error('Mismatched ReleaseView ' + line.release);
        }
        for (const artifact of release.artifacts) validateChecks(artifact, freshness);
        releases.set(line.release, release);
      }
      validateLatest(channel, releases);
    }
    return view;
  });
  return { index, products, releases, files, prefix };
}
