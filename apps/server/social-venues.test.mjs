import assert from 'node:assert/strict';
import test from 'node:test';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {ports,portById} from '../../packages/sim/port-services.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {privateSocialVenues} from './private-social-venues.mjs';

test('every staffed public and private berth projects one distinct venue with named conversations', () => {
  const region = createRegion();
  attachRestrictedSystems(region);
  const privatePorts = [...region.values()].flatMap(world => world.privatePort ? [world.privatePort] : []);
  const unattended=new Set(['harbor-surface','spur-surface','coriana-surface','centauri_prime-surface','minbar-surface']);
  const staffedPorts=ports.filter(port=>!unattended.has(port.id));
  assert.deepEqual(Object.keys(socialVenues).sort(), staffedPorts.map(port => port.id).sort());
  assert.deepEqual(Object.keys(privateSocialVenues).sort(), privatePorts.map(port => port.id).sort());
  assert.equal(portById.get('station').services.bar.name, 'Zócalo');
  assert.equal(portById.get('surface').services.bar.name, 'Kilo Crew Mess');
  const artBriefs = new Set();
  const contactNames = new Set();
  const dialogue = new Set();

  for (const port of [...staffedPorts, ...privatePorts]) {
    const {venue} = port.services.bar;
    assert.equal(venue.artId, port.id);
    assert.ok(venue.description.trim());
    assert.ok(venue.artBrief.trim());
    assert.ok(!artBriefs.has(venue.artBrief), port.id);
    artBriefs.add(venue.artBrief);
    assert.ok(venue.contacts.length > 0, port.id);
    const anchors = new Set();
    for (const {name,role,greeting,topics,anchor,species,appearance} of venue.contacts) {
      assert.ok(species && appearance && venue.artBrief.includes(name) && venue.artBrief.includes(appearance),name);
      assert.ok(name.trim() && role.trim() && greeting.trim());
      assert.equal(anchor.length, 2, name);
      assert.ok(anchor.every(value => Number.isFinite(value) && value > 0 && value < 1), name);
      assert.ok(!anchors.has(anchor.join()), name);
      anchors.add(anchor.join());
      assert.ok(!contactNames.has(name), name);
      contactNames.add(name);
      assert.ok(topics.length > 0, name);
      for (const {question, answer} of topics) {
        assert.ok(question.trim() && answer.trim());
        assert.ok(!dialogue.has(answer), name);
        dialogue.add(answer);
      }
    }
  }
});
