import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';

test('v2 content locks its actual shared writes and physical reads',()=>{
 const original=missionDefinitions.find(row=>row.id==='side-pier');
 assert.ok(original);assert.ok(original.resources.writes.some(key=>key.startsWith('price:')));
 const modified=structuredClone(original);modified.resources.writes=modified.resources.writes.filter(key=>!key.startsWith('price:'));
 assert.throws(()=>validateMissionDefinitions(missionDefinitions.map(row=>row.id===original.id?modified:row)),/missing coop write resource price:/);
 const site=original.resources.reads.find(key=>key.startsWith('site:'));assert.ok(site);
 const missingSite=structuredClone(original);missingSite.resources.reads=missingSite.resources.reads.filter(key=>key!==site);
 assert.throws(()=>validateMissionDefinitions(missionDefinitions.map(row=>row.id===original.id?missingSite:row)),/missing coop read resource site:/);
});
