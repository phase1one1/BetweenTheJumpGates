import test from 'node:test';
import assert from 'node:assert/strict';
import stored from './fixtures/geometry-stored-definition.json' with {type:'json'};// 2.1 as runs begun before 2026-12-24 have it
import {definitions as catalog} from './mission-autoplay-support.mjs';
import {measureNode} from './mission-measure.mjs';
import {bench} from './pilot-bench.mjs';

// The player model disables a ship it is asked to disable instead of destroying it (2026-12-12): the rule is general (mission-combat-flight.mjs
// fly() hands the model the disable and board groups as `soft`; pilot-model.mjs fight() taps the trigger near the disable line; a disabled ship
// is dropped from its targets and counts as a friend in its line of fire).

// The convoy node of 2.1 as stored runs still have it (Elric's transport and the broker's scout, "disable it, do not destroy it") with the two hired guns removed:
// with them the transport is lost before the pilot arrives, which is a different problem (the pilot's defence of the ward), not this one.
const withoutGuns=()=>{
  const definition=structuredClone(stored);
  definition.nodes.convoy.enter=definition.nodes.convoy.enter.filter(effect=>effect.group!=='broker-guns');
  for(const event of definition.nodes.convoy.events)for(const effect of event.effects??[]){
    if(effect.type==='release')effect.groups=effect.groups.filter(group=>group!=='broker-guns');
  }
  return definition;
};

test('real content: the model disables the broker\'s scout of ch2-geometry and never destroys it',{timeout:300000},()=>{
  const definition=withoutGuns();
  const row=measureNode(definition,'convoy',{definitions:catalog.map(entry=>entry.id==='ch2-geometry'?definition:entry),loadout:'meridian-courier',seeds:3,focus:true,pilot:{skill:'skilled'}});
  assert.equal(row.error,undefined);
  const destroyed=row.flights.filter(flight=>flight.end?.lastSeen?.some(line=>line.startsWith('scout:')&&/ X|:0\//.test(line)));
  assert.equal(destroyed.length,0,'the scout was destroyed in '+destroyed.length+' of '+row.flights.length+' flights');
  assert.ok(row.win>0,'the scout was disabled and the node won in at least one flight');
  assert.ok(row.flights.filter(flight=>flight.won).every(flight=>flight.end.node==='navlog'),'a won flight leaves by the success edge');
});

test('bench: with the rule the pilot brings a ship down to disabled and stops; without it the same ship is shot on and destroyed',{timeout:300000},()=>{
  // Skilled seed 1 against a real salt-jackal that fights back. A disabled ship dies within a second of further fire, so a pilot that kept
  // shooting would destroy it: the rule drops it from the hostiles (spareDisabled) and the fight ends with it disabled.
  const groups=[{name:'prize',hullId:'salt-jackal',position:[0,0,700]}];
  const spared=bench({skill:'skilled',seed:1,seconds:150,groups,soft:['prize']}),shot=bench({skill:'skilled',seed:1,seconds:150,groups,watch:['prize']});
  assert.ok(spared.disabledAt!==undefined&&spared.destroyedAt===undefined,'spared ship disabled and alive');
  assert.ok(spared.won&&spared.survived,'the fight ended with the ship disabled');
  assert.ok(shot.destroyedAt!==undefined&&shot.destroyedAt-shot.disabledAt<5,'without the rule the ship is shot on until destroyed');
});
