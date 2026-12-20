import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {approachLinks} from './approach-links.mjs';

test('approach links walk from an open system through authorised private systems and stay empty without clearance for the intermediate system',()=>{
  const region=createRegion();attachRestrictedSystems(region);
  assert.deepEqual(approachLinks(region,region.get('epsilon'),{}),[],'an open system needs no links');
  assert.deepEqual(approachLinks(region,region.get('silent_archive'),{}),[],'no haven clearance, no route through the veil');
  const haven={patrons:{haven:true}};
  assert.deepEqual(approachLinks(region,region.get('outer_veil'),haven).map(link=>[link.from,link.to]),[['farpoint_relay','outer_veil']]);
  assert.deepEqual(approachLinks(region,region.get('silent_archive'),haven).map(link=>[link.from,link.to]),[['outer_veil','silent_archive'],['farpoint_relay','outer_veil']]);
});
