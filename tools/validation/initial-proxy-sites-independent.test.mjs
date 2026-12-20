// Boundary counterexample: this narrow lookup is not a full roster validator.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { validateProxySiteReferences } from './initial-proxy-sites-review.mjs';

test('site lookup rejects duplicate site IDs but does not require global name uniqueness', async () => {
  const fixture = JSON.parse(await readFile(new URL('../../content/systems/launch40.json', import.meta.url)));
  const nonSite = fixture.systems.find(record => record.key === 1);
  nonSite.id = 'crestfall_estate';
  nonSite.name = 'Crestfall Estate';
  assert.throws(() => validateProxySiteReferences(fixture.systems), /Invalid proxy site reference/);
  nonSite.id = 'epsilon';
  // No global name-uniqueness rule is established by this narrow lookup.
  assert.equal(validateProxySiteReferences(fixture.systems), true);
});
