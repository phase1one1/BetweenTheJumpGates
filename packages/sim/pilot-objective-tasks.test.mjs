// The player model's objective tasks, friend-blocked target switch and heavy-gun disable taps (2026-12-12), on real content through the real entry points (measureNode, bench).
import test from 'node:test';
import assert from 'node:assert/strict';
import {objectiveTypes} from './mission-graph.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureNode} from './mission-measure.mjs';
import {bench} from './pilot-bench.mjs';
import {pilotModel} from './pilot-model.mjs';
import {rng} from './aim-assist-eval.mjs';
import {OBJECTIVE_TASKS,TASK_PATIENCE,benchmarkFit} from './mission-combat-flight.mjs';

const mission=id=>missionDefinitions.find(entry=>entry.id===id);

test('every objective type the engine registers has a flight task (a new engine type is flagged, not silently unflown)',()=>{
  // A type added to the engine's registry fails here until OBJECTIVE_TASKS lists it.
  const types=[...objectiveTypes];
  assert.ok(types.length>10,'the registry was read');
  const missing=types.filter(type=>!Object.hasOwn(OBJECTIVE_TASKS,type));
  assert.deepEqual(missing,[],'objective types with no flight task: '+missing.join(', '));
});

// Flown in the ship chapter 3 is measured in: this asks whether the model does the scan, and two Shadow fighters guard the wreck.
test('real content: the model flies to the wreck of ch3-shadow-dancing salvage and completes the scan itself',{timeout:300000},()=>{
  const row=measureNode(mission('ch3-shadow-dancing'),'salvage',{loadout:benchmarkFit(3).loadout,seeds:2,focus:true,pilot:{skill:'skilled'}});
  assert.equal(row.error,undefined);
  for(const flight of row.flights){
    assert.ok(flight.won,'the node is won (scan and guards): '+JSON.stringify(flight.end));
    // Won before the fallback placement could fire: the observation was flown and pressed, not placed.
    assert.ok(flight.killedAt!==null&&flight.seconds<flight.killedAt+TASK_PATIENCE,'scan completed by flying ('+flight.seconds.toFixed(0)+' s, shooting over at '+flight.killedAt?.toFixed(0)+' s)');
  }
});

// The hired Sentris and the Narn Frazi of 3.2, set up so that the friend really stands in the way: it hangs on the nearer Sentri, on the pilot's side.
test('a pilot whose line a friend keeps blocking takes the ship that is free instead of waiting',{timeout:120000},()=>{
  const fly=(seed,overrides)=>{
    const model=pilotModel({skill:'skilled',seed,random:rng(seed*7919+13),overrides}),fight=model.fight,out={held:0,freeAt:Infinity};
    model.fight=args=>{
      const ship=name=>args.world.traffic.find(row=>row.missionGroup===name),foe=ship('near'),friend=ship('narn'),{pilot}=args;
      if(foe&&friend&&!foe.destroyed){
        const to=[pilot.x-foe.x,pilot.y-foe.y,pilot.z-foe.z],length=Math.hypot(...to)||1,share=Math.min(150,length/2)/length;
        Object.assign(friend,{x:foe.x+to[0]*share,y:foe.y+to[1]*share,z:foe.z+to[2]*share,vx:0,vy:0,vz:0,speed:0});
      }
      const decision=fight(args);
      if(decision.holding)out.held+=1/30;
      if(decision.target?.missionGroup==='far'&&decision.cmd.fire)out.freeAt=Math.min(out.freeAt,args.t);
      return decision;
    };
    const {friendlyHits}=bench({skill:'skilled',seed,model,loadout:'aurora-standard',seconds:40,groups:[{name:'near',hullId:'sentri',position:[0,0,900],idle:true},
      {name:'far',hullId:'sentri',position:[900,0,1700],idle:true},{name:'narn',hullId:'frazi',position:[0,0,750],hostile:false}]});
    return {...out,friendlyHits};
  };
  for(const seed of [1,2,3]){
    const switching=fly(seed,null),waiting=fly(seed,{blockSwitch:999,wObjective:0});
    assert.ok(switching.freeAt<waiting.freeAt/2,'seed '+seed+': shoots at the free ship after '+switching.freeAt.toFixed(1)+' s, without the switch after '+waiting.freeAt.toFixed(1));
    assert.ok(switching.held<waiting.held,'seed '+seed+': held '+switching.held.toFixed(1)+' s against '+waiting.held.toFixed(1));
    assert.equal(switching.friendlyHits,0,'and never shoots the friend');
  }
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
