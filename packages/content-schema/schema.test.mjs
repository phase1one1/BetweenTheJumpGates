import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020.js';
import { isContentId } from '../contracts/content-id.mjs';

const readJson = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
test('content ID schema and accepted syntax agree on boundary cases', async () => {
  const validate = new Ajv2020().compile(await readJson('./content-id.v1.schema.json'));
  for (const candidate of ['ship.a', 'a.b', 'ship.earth.starfury', 'a', 'a.1', 'a.b\n', 'a.b\r', 'a.é', `a.${'b'.repeat(126)}`, `a.${'b'.repeat(127)}`, null]) {
    assert.equal(validate(candidate), isContentId(candidate), String(candidate));
  }
});
test('fixture example passes draft schema and references actual bytes', async () => {
  const schema = await readJson('./orientation-fixture-manifest.v1.schema.json');
  const example = await readJson('./orientation-fixture-manifest.example.json');
  const ajv = new Ajv2020();
  ajv.addSchema(await readJson('./content-id.v1.schema.json'));
  const validate = ajv.compile(schema);
  assert.equal(validate(example), true, JSON.stringify(validate.errors));
  const bytes = await readFile(new URL('../../assets/fixtures/orientation_fixture.glb', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), example.sha256);
  assert.equal(validate({ ...example, extra: true }), false);
  assert.equal(validate({ ...example, sha256: `${example.sha256}\n` }), false);
});
