import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isContentId } from './content-id.mjs';

test('accepts namespaced content identifiers', () => {
  for (const id of ['ship.earth.starfury', 'outfit.earth.pulse_cannon', 'port.epsilon.babylon5', 'system.sigma_957']) assert.equal(isContentId(id), true);
});
test('rejects unnamespaced, malformed, non-ASCII and excessive IDs without normalizing', () => {
  for (const id of ['', 'ship', 'Ship.earth', '.ship.earth', 'ship..earth', 'ship.2fast', 'ship.a-b', 'ship.é', ' ship.earth', 'ship.earth\n', `ship.${'a'.repeat(124)}`, null, 5]) assert.equal(isContentId(id), false);
});
