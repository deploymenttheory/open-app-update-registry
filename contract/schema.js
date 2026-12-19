import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import canonicalize from 'canonicalize';

const schema = new URL('../docs/v0/registry.schema.json', import.meta.url);
const validator = new Ajv2020({ strictTypes: false });
addFormats(validator);
export const validate = validator.compile(JSON.parse(readFileSync(schema, 'utf8')));

export function matchesPin(document, expected) {
  return createHash('sha256').update(canonicalize(document), 'utf8').digest('hex') === expected;
}
