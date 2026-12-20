import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {advanceEliteClock} from './elite-state.mjs';
import {eliteSystemMotion,stepEliteSystemTraits} from './elite-system-traits.mjs';
import {eliteUtilityMotion,stepEliteUtilities} from './elite-utility-traits.mjs';
import {TICK_HZ} from './tick-rate.mjs';

// Hold speed constant to isolate the response at the same point in a manoeuvre.
function rig(ids,aux){
  const world=createWorld();
  const items=[],hardwareMounts={};
  let fit=describeLoadout('meridian-courier');
  for(const id of ids){
    const item=eliteInstanceForBase(id,'test-'+id);
    fit=replacementFit(fit,item.outfitId);
    assert.ok(fit,id+' fits');
    const mount=fit.installed.find(part=>part.id===item.outfitId).mountId;
    hardwareMounts[mount]={mount,itemId:item.id};
    items.push(item);
  }
  addPilot(world,'test','Test',fit.id);
  const pilot=world.pilots.get('test');
  Object.assign(pilot.account,{items,hardwareMounts});
  if(aux){
    const item=eliteInstanceForBase(aux,'aux');
    items.push(item);
    pilot.account.installedItemId=item.id;
  }
  Object.assign(pilot,{docked:false,jump:null,capacitor:10,speed:80,speedLimit:100,vx:0,vy:0,vz:80});
  return (seconds,input,overdrive=false)=>{
    Object.assign(pilot,{input,overdrive,yawLimit:1,pitchLimit:1,rollLimit:1});
    for(let i=0;i<Math.round(seconds*TICK_HZ);i++){
      world.tick++;
      advanceEliteClock(world,1/TICK_HZ);
      stepEliteSystemTraits(world,pilot,1/TICK_HZ);
      stepEliteUtilities(world,pilot,1/TICK_HZ);
    }
    const motion=eliteUtilityMotion(pilot,eliteSystemMotion(pilot,{braking:0,lateralAcceleration:0,driftCorrection:0}));
    return {...motion,charge:pilot.capacitor,roll:pilot.rollLimit};
  };
}

test('Dispatch covers both Debris Curtain and Induction Coil braking penalties during a burn reversal',()=>{
  const brake={brake:true};
  const alone=rig(['ablativePlating'],'capacitor');
  const combo=rig(['ablativePlating','houseDrive'],'capacitor');
  for(const step of [alone,combo])step(2.2,{thrust:1},true);
  const slow=alone(1,brake),boost=combo(1,brake);
  assert.ok(slow.braking<0 && boost.braking>0);
  assert.ok(boost.charge>10 && boost.charge===slow.charge);
  assert.ok(combo(6,brake).braking<0,'armour still costs braking after the burn window');
});

test('Tight-Line covers Loaded Tug lateral loss only on a fast strafe',()=>{
  const input={strafe:1};
  const tug=rig(['pivotJets'])(1,input);
  const paired=rig(['pivotJets'],'drive-speed');
  assert.ok(paired(.2,{}).lateralAcceleration<0);
  const turn=paired(1,input);
  assert.ok(tug.lateralAcceleration<0 && turn.lateralAcceleration>0);
  assert.ok(turn.roll>1 && turn.roll===tug.roll);
  assert.ok(paired(6,{}).lateralAcceleration<0);
});
