import assert from 'node:assert/strict';
import test from 'node:test';
import {drawItem} from '../../apps/server/reward-ledger.mjs';
import {addPilot,createWorld,snapshot,stepPilotMotion} from './flight.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {hardwareGrades} from './hardware-inventory.mjs';
import {serviceOrder} from './port-services.mjs';
import {limitTrafficAttitude} from './hull-handling.mjs';

function session(loadout){
  const world=createWorld();
  addPilot(world,'pilot','Test pilot',loadout);
  return {world,pilot:world.pilots.get('pilot')};
}
function rollFor(pilot,roll,seconds,hz){
  pilot.input={...pilot.input,roll};
  for(let i=0;i<Math.round(seconds*hz);i++)stepPilotMotion(pilot,1/hz);
}

test('aim taps ramp immediately, stop on release and predict equally at different frame rates',()=>{
  for(const [input,angle,limit,state] of [['turn','yaw','yawLimit','yawCommand'],['look','pitch','pitchLimit','pitchCommand']]){
    for(const hz of [30,60,120]){
      const {world,pilot}=session(),start=pilot[angle];
      pilot.input={...pilot.input,[input]:1};
      for(let i=0;i<hz/15;i++)stepPilotMotion(pilot,1/hz);
      const arc=pilot[angle]-start;
      assert.ok(Math.abs(arc-pilot[limit]/(2*.22*15**2))<1e-8);
      const remote=snapshot(world).pilots[0];
      remote.input={...pilot.input};
      stepPilotMotion(remote,1/hz);stepPilotMotion(pilot,1/hz);
      assert.ok(Math.abs(remote[angle]-pilot[angle])<1e-8);
      for(let i=0;i<hz/3;i++)stepPilotMotion(pilot,1/hz);
      assert.equal(pilot[state],1);
      pilot.input[input]=-1;
      const before=pilot[angle];stepPilotMotion(pilot,1/hz);
      assert.ok(pilot[angle]<before && pilot[state]>-.2);
      pilot.input[input]=0;
      const released=pilot[angle];stepPilotMotion(pilot,1/hz);
      assert.ok(Math.abs(pilot[angle]-released)<1e-9);
    }
  }
});

test('release carries the bank, counterjets fire and prediction retains the spin from the server',()=>{
  const results=[];
  for(const hz of [30,60,120]){
    const {world,pilot}=session();
    rollFor(pilot,1,.5,hz);
    const start=pilot.roll,initial=pilot.rollVelocity;
    const remote=snapshot(world).pilots[0];
    assert.equal(remote.rollVelocity,initial);
    remote.input=pilot.input;
    rollFor(remote,0,.5,hz);
    rollFor(pilot,0,.5,hz);
    assert.ok(Math.abs(remote.roll-pilot.roll)<1e-8);
    assert.ok(pilot.maneuver[4]>0);
    assert.ok(pilot.rollVelocity<initial*.025);
    rollFor(pilot,0,1,hz);
    results.push((pilot.roll-start)*180/Math.PI);
    assert.ok(results.at(-1)>10 && results.at(-1)<12);
    assert.equal(pilot.rollVelocity,0);
  }
  assert.ok(Math.max(...results)-Math.min(...results)<.001);
});

test('heavier fitted hulls slew more slowly and NPC freighters take longer to face a threat',()=>{
  const scale=id=>describeLoadout(id).drive.turnScale;
  assert.ok(scale('swift-standard')>scale('meridian-courier'));
  assert.ok(scale('meridian-courier')>scale('frontier-hauler'));
  assert.ok(scale('meridian-surveyor')<scale('meridian-courier'));
  const start={yaw:0,pitch:0};
  const fighter={hullId:'starfury',kind:'patrol',yaw:Math.PI,pitch:0};
  const freighter={hullId:'bulk-freighter',kind:'cargo',yaw:Math.PI,pitch:0};
  for(const ship of [fighter,freighter])limitTrafficAttitude(ship,start,.2);
  assert.ok(fighter.yaw<.3 && fighter.yaw>2*freighter.yaw);
});

test('three dealer thrusters swap in one mount and a mission can award the tradeable Mothwing Crown',()=>{
  const {world,pilot}=session(),a=pilot.account;
  Object.assign(pilot,{docked:true,portId:'station'});a.credits=900;
  let seq=0;
  const harbor=createWorld('new_harbor');
  const order=(action,fields)=>serviceOrder(pilot,{id:++seq,action,...fields},pilot.portId==='harbor'?harbor:world);
  const current=()=>describeLoadout(pilot.loadoutId);
  const stock=current();
  for(const [outfitId,portId] of [['vernierJets','station'],['pivotJets','harbor'],['gimbalJets','station']]){
    pilot.portId=portId;
    order('buyOutfit',{outfitId});
    assert.equal(current().installed.filter(m=>m.mountId==='thrusters').length,1);
    assert.equal(current().installed.find(m=>m.mountId==='thrusters').id,outfitId);
    assert.ok(current().drive.rollScale>stock.drive.rollScale);
  }
  assert.equal(a.credits,900-52-73-128);
  const uniquePool=hardwareGrades().filter(g=>g.rarity==='Unique');
  const index=uniquePool.findIndex(g=>g.id==='gimbalJets_u');
  const roll=Buffer.alloc(32,255);
  roll.writeUInt32BE(Math.floor((index+.5)/uniquePool.length*2**32),4);
  roll.fill(0,13,16); // Keep the ordinary Unique when its independent Elite promotion is rolled.
  const item=drawItem(roll,{family:'mission'});
  assert.equal(item.name,'Mothwing Crown');assert.ok(item.tradeable);
  a.items.push(item);order('fitItem',{itemId:item.id});
  assert.equal(current().id,replacementFit(stock,item.outfitId).id,'a Unique is fitted under its boosted outfit id');
  const caps=driveCapability(pilot.allocation,current().drive);
  // The drop rolled its own roll-rate boost on top of the published value (item boosts), so only the floor is fixed.
  assert.ok(caps.rollLimit>1.27*1.5);
});

