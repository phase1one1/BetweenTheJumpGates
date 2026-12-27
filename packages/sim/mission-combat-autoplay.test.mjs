// Mission combat autoplay: facts about the missions with an escort, destroy or disable objective, checked by flying them. The scripted pilot starts
// from where a player would realistically be (the previous objective's position, the port it launched from, or the jump gate) and steers and
// fires through the real controls against the real combat model. The flying lives in mission-combat-flight.mjs. Checked:
//  - the mission goes on: it is accepted, a choice can be taken, a departure is granted, and a step with a time limit ends by it;
//  - a ward is undamaged when its escort reaches it, from the staging point and from the jump gate.
// Whether this pilot wins is printed and proves nothing: he is no player (docs/reviews/harness-calibration-20261226.md). Difficulty is the
// owner's to judge. scripts/mission-review.mjs flies the fights with the player model.
import test from 'node:test';
import assert from 'node:assert/strict';
import {playedDefinitions as definitions,wholeSuite} from './mission-autoplay-support.mjs';
import {combatLeaves,playFlown,benchmarkFit} from './mission-combat-flight.mjs';

const combatDefinitions=definitions.filter(definition=>Object.values(definition.nodes).some(node=>combatLeaves(node).length));

test('the combat sweep finds the missions with escort, destroy or disable objectives',wholeSuite,()=>{
  assert.ok(combatDefinitions.length>=12,'found '+combatDefinitions.length);
  for(const id of ['ch2-coming-of-shadows','ch4-into-the-fire','convoy-zagros','ch1-firing-line','ch1-mind-war'])assert.ok(combatDefinitions.some(d=>d.id===id),id+' should be a combat mission');
});

/** Why a flight stopped, when that is the pilot's doing: he was destroyed, or did not win a fight that waits for him without a time limit. */
function pilotFailed(definition,result){
  const last=result.flights.at(-1);
  if(!result.error||!last)return null;
  if(last.lost)return last.lost+' at '+last.nodeId;
  return result.error.startsWith('node '+last.nodeId+' still active')&&!definition.nodes[last.nodeId].timeout?result.error:null;
}
// A story mission is flown in the ship its chapter is measured in (owner: never judge a later chapter in the starter ship); the others in the starter.
const shipFor=definition=>definition.chapter>1?benchmarkFit(definition.chapter):{};
function fly(t,definition,options){
  const result=playFlown(definition,{...options,...shipFor(definition)});
  if(result.error&&/accept refused/.test(result.error))return t.skip('needs personal or world state autoplay does not build: '+result.error);
  const summary=result.flights.map(f=>f.nodeId+' '+f.seconds.toFixed(0)+' s, '+f.left+' left').join(', '),failed=pilotFailed(definition,result);
  if(!failed)assert.equal(result.error,undefined,definition.id+': '+result.error+' (flown: '+summary+')');
  for(const flight of result.flights)for(const [id,fraction] of Object.entries(flight.watched))
    assert.ok(fraction>.999,'ward '+id+' was already damaged ('+(fraction*100).toFixed(0)+'%) when the escort reached it, at '+flight.nodeId);
  t.diagnostic('flown nodes: '+summary+'; '+(failed?'the test pilot stopped there: '+failed:'ended in '+result.run().stage));
}
for(const definition of combatDefinitions)
  test('flown combat: the mission goes on, and wards are whole when the escort reaches them: '+definition.id,t=>fly(t,definition,{}));

// Known gaps, with what was measured. A todo still runs, so the entry can go on the day it passes.
const damagedOnArrival=new Map([
  ['convoy-zagros','one of the two haulers is down to 93 % when an escort from the gate reaches it; the lane raiders do not wait (2026-12-26)']]);

// The owner's report: the Narn transport was disabled before the escort arrived. Escort missions are also flown in from the jump
// gate, however far that is from the wards, so a fight that waits for the escort is exercised everywhere.
for(const definition of combatDefinitions.filter(row=>Object.values(row.nodes).some(node=>combatLeaves(node).some(item=>item.type==='escort'))))
  test('escort arriving from the jump gate finds the ward whole: '+definition.id,{todo:damagedOnArrival.get(definition.id)},t=>fly(t,definition,{fromGate:true}));
