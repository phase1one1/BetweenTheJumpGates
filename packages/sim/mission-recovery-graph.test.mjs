import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

test('recovery requires a unique viable single carrier and an exclusive disable edge',()=>{
  const original=missionDefinitions.find(row=>row.id==='ch3-shadow-dancing');
  const check=change=>{
    const definition=structuredClone(original);change(definition);
    return ()=>validateMissionDefinitions(missionDefinitions.map(row=>row.id===definition.id?definition:row));
  };
  assert.doesNotThrow(check(()=>{}));
  assert.throws(check(d=>{d.nodes.recoverSorelCase.objective.cargo=undefined;}),/recovery cargo/);
  assert.throws(check(d=>{d.nodes.coverSorel.enter[0].ships[0].count=2;}),/one guaranteed viable carrier/);
  assert.throws(check(d=>{d.nodes.coverSorel.enter[0].chance=.5;}),/one guaranteed viable carrier/);
  assert.throws(check(d=>{d.nodes.coverSorel.onSuccess='recoverSorelCase';}),/only by one disabled escort edge/);
  assert.throws(check(d=>{d.nodes.recoverSorelCase.objective.cargo.id='morden-package';}),/cargo id must be unique/);
});
