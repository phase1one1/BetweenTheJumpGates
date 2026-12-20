import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionScenePortrait} from './mission-scene-portrait.mjs';

const portraits=new Set(readdirSync(new URL('./social/v2/portraits/',import.meta.url))
  .filter(name=>name.endsWith('.webp')).map(name=>name.slice(0,-5)));
const severedDreams=missionDefinitions.find(definition=>definition.id==='ch3-severed-dreams');

test('the clinic lane scene uses the speaking Ivanova’s 2260 portrait',()=>{
  assert.deepEqual(missionScenePortrait(severedDreams.nodes.cutter,2260,portraits),{id:'canon-ivanova-2260',name:'Susan Ivanova'});
  assert.equal(missionScenePortrait({speaker:severedDreams.contact},2260,portraits)?.id,'canon-franklin-2258');
});

test('narrative mentions and future portrait eras do not illustrate a scene',()=>{
  assert.equal(missionScenePortrait(severedDreams.nodes.wardLost,2260,portraits),undefined);
  const voices=[{speaker:'Tomas Rusk, by message',text:'Yes.'}];
  assert.equal(missionScenePortrait({voices},2260,portraits),undefined);
  assert.equal(missionScenePortrait({voices},2261,portraits)?.id,'tomas-rusk-2261');
  assert.equal(missionScenePortrait({speaker:{name:'Commander Susan Ivanova, Babylon 5 C&C'}},2262,portraits),undefined);
});
