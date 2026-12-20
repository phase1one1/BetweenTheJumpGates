// Validates the single draft fixture manifest, not a complete content pack.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020.js';
import { parseStrictJsonDraft } from '../../packages/content-schema/strict-json-draft.mjs';
import { readBoundedFile } from '../../packages/content-schema/bounded-read.mjs';
const schemaDir = new URL('../../packages/content-schema/', import.meta.url);
const readJson = async name => JSON.parse(await readFile(new URL(name, schemaDir), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(await readJson('content-id.v1.schema.json'));
const validate = ajv.compile(await readJson('orientation-fixture-manifest.v1.schema.json'));
const manifest = parseStrictJsonDraft(await readBoundedFile(new URL('orientation-fixture-manifest.example.json', schemaDir)));
if (!validate(manifest)) {
  console.error('Fixture manifest invalid:', ajv.errorsText(validate.errors));
  process.exitCode = 1;
} else {
  const bytes = await readFile(new URL('../../assets/fixtures/orientation_fixture.glb', import.meta.url));
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== manifest.sha256) { console.error('Fixture hash mismatch'); process.exitCode = 1; }
  else console.log('Draft fixture manifest and GLB hash valid; not full content-pack validation.');
}
