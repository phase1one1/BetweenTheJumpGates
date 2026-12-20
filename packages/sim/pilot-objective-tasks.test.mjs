// The player model's objective tasks, friend-blocked target switch and heavy-gun disable taps (2026-12-12), on real content through the real entry points (measureNode, bench).
import test from 'node:test';
import assert from 'node:assert/strict';
import {objectiveTypes} from './mission-graph.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureNode} from './mission-measure.mjs';
import {OBJECTIVE_TASKS,TASK_PATIENCE} from './mission-combat-flight.mjs';

const mission=id=>missionDefinitions.find(entry=>entry.id===id);

test('every objective type the engine registers has a flight task (a new engine type is flagged, not silently unflown)',()=>{
  // A type added to the engine's registry fails here until OBJECTIVE_TASKS lists it.
  const types=[...objectiveTypes];
  assert.ok(types.length>10,'the registry was read');
  const missing=types.filter(type=>!Object.hasOwn(OBJECTIVE_TASKS,type));
  assert.deepEqual(missing,[],'objective types with no flight task: '+missing.join(', '));
});

test('real content: the model flies to the wrecks of ch3-shadow-dancing salvage and completes the scan itself',{timeout:300000},()=>{
  const row=measureNode(mission('ch3-shadow-dancing'),'salvage',{loadout:'aurora-standard',seeds:2,focus:true,pilot:{skill:'skilled'}});
  assert.equal(row.error,undefined);
  for(const flight of row.flights){
    assert.ok(flight.won,'the node is won (scan and scavengers): '+JSON.stringify(flight.end));
    // Won before the fallback placement could fire: the observation was flown and pressed, not placed.
    assert.ok(flight.killedAt!==null&&flight.seconds<flight.killedAt+TASK_PATIENCE,'scan completed by flying ('+flight.seconds.toFixed(0)+' s, shooting over at '+flight.killedAt?.toFixed(0)+' s)');
  }
});

test('real content: a pilot whose line a friend keeps blocking turns to the objective instead of waiting (ch3-ship-of-tears intercept)',{timeout:600000},()=>{
  // The Narn wing dogfights the escorts beside the courier; without the switch (blockSwitch never reached, no objective weight) the pilot held
  // its fire for most of the node while the courier ran.
  // The first four seeds tie on the current baseline. Use the same
  // broader sample for both controls and retain both strict comparisons.
  const fly=overrides=>measureNode(mission('ch3-ship-of-tears'),'intercept',{loadout:'aurora-standard',seeds:12,focus:true,pilot:{skill:'skilled',...(overrides&&{overrides})}});
  const switching=fly(null),waiting=fly({blockSwitch:999,wObjective:0});
  assert.equal(switching.error,undefined);assert.equal(waiting.error,undefined);
  assert.ok(switching.win>waiting.win,'switching '+switching.win+' against waiting '+waiting.win);
  const held=row=>row.flights.reduce((sum,flight)=>sum+flight.holdFireSeconds,0)/row.flights.length;
  assert.ok(held(switching)<held(waiting),'less time with the trigger held for a friend ('+held(switching).toFixed(0)+' s against '+held(waiting).toFixed(0)+' s)');
});

test('real content: a heavy gun (Frazi, 43 a round) taps near the disable line and never destroys the cutter of ch3-severed-dreams',{timeout:300000},()=>{
  const row=measureNode(mission('ch3-severed-dreams'),'disable',{loadout:'frazi-retrofit',seeds:3,focus:true,pilot:{skill:'skilled'}});
  assert.equal(row.error,undefined);
  for(const flight of row.flights){
    assert.ok(!flight.end.lastSeen.some(line=>line.startsWith('vigil-cutter:')&&/ X/.test(line)),'the cutter is not destroyed: '+flight.end.lastSeen.join(', '));
    // One round can carry the cutter from above the margin through the line, so the tap zone starts one round above it.
    assert.ok((flight.modelStats.softTaps??0)>0,'the pilot reached the tap zone');
  }
  assert.ok(row.win>0,'the cutter is disabled in at least one flight');
});
