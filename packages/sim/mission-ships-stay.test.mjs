// A step that sends the pilot to a ship by name needs that ship to be there. A group that no step from here on names is released
// (mission-scenarios.mjs releaseSpentMissionGroups) and flies off to the gate: in 5.2 the transport left while its passenger was crossing over.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {neededGroupNames} from './mission-scenarios.mjs';

const effectsIn=node=>[...(node.enter??[]),...[node.events,node.choices,node.branches].flatMap(rows=>(rows??[]).flatMap(row=>row.effects??[]))];
const nextOf=node=>[node.onSuccess,node.onFailure,node.onDisabled,...[node.failureBranches,node.branches,node.choices].flatMap(rows=>(rows??[]).map(row=>row.next))].filter(Boolean);
const friendsIn=node=>effectsIn(node).filter(effect=>effect.type==='spawn'&&!effect.hostile);
/** The steps from which `step` can still be reached. */
function before(definition,step){
  const found=new Set(),queue=[step];
  while(queue.length){const at=queue.pop();for(const [id,node] of Object.entries(definition.nodes))if(id!==step&&!found.has(id)&&nextOf(node).includes(at)){found.add(id);queue.push(id);}}
  return [...found];
}
const lastWord=name=>name?.split(' ').at(-1)??'';
/** Does the text send the pilot to this ship? Something that belongs to her ("the Neshara’s lifeboats") is another ship. */
const letter=/[\p{L}’]/u;
// A whole word: "the fighters" are not the ship called "Shadow fighter".
const names=(text,name)=>{const word=lastWord(name);return word.length>=5&&text.replaceAll(word+'’s','').split(word).slice(1).some(rest=>!letter.test(rest[0]??''));};

export function leftTooEarly(definition){
  return Object.entries(definition.nodes).flatMap(([id,node])=>{
    if(!node.instruction)return [];
    const kept=neededGroupNames(definition,id),spawns=[...before(definition,id).flatMap(step=>friendsIn(definition.nodes[step])),...friendsIn(node)];
    // The same ship may have been put there by two ways into the step, under two group names: one of them is enough.
    const there=new Set(spawns.filter(row=>kept.has(row.group)).flatMap(row=>row.ships.map(ship=>lastWord(ship.name))));
    return [...new Set(spawns.filter(row=>!kept.has(row.group)).flatMap(row=>row.ships).filter(ship=>names(node.instruction,ship.name)&&!there.has(lastWord(ship.name))).map(ship=>id+': '+ship.name))];
  });
}

test('no step sends the pilot to a ship that has been told to leave',()=>{
  assert.deepEqual(missionDefinitions.flatMap(definition=>leftTooEarly(definition).map(row=>definition.id+' '+row)),[]);
});

test('the check fires: 5.2 without the word that the transport stays',()=>{
  const veil=structuredClone(missionDefinitions.find(row=>row.id==='ch5-veil'));delete veil.nodes.across.stays;
  assert.deepEqual(leftTooEarly(veil),['across: Narn transport Kha’Mak']);
});
