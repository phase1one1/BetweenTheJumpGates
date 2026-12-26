// Trip time for legs the harness places instead of flying (2026-12-12): the player-model path advances the mission clock by the trip, the
// scripted path does not. Real content through the real entry points (playFlown).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {playFlown,chargeLeg,createCharge,JUMP_ALLOWANCE} from './mission-combat-flight.mjs';
import {definitions as sweepDefinitions} from './mission-autoplay-support.mjs';
import {locate} from './regional.mjs';

const mission=missionDefinitions.find(entry=>entry.id==='ch3-shadow-dancing');
const options={loadout:'aurora-standard',stopAt:'salvage',focus:true};

test('real content: the model path charges the trip to the field and the muster point, the scripted path charges nothing',{timeout:300000},()=>{
  const model=playFlown(mission,{...options,pilot:{skill:'skilled',seed:1}});
  assert.equal(model.error,undefined);
  assert.ok(model.chargedSeconds>0,'charged '+model.chargedSeconds);
  assert.ok(model.legs.length>=2&&model.legs.every(leg=>Number.isFinite(leg.seconds)&&leg.seconds>0&&Number.isFinite(leg.metres)),JSON.stringify(model.legs));
  assert.ok(model.legs.some(leg=>leg.seconds>=JUMP_ALLOWANCE),'the leg through the gate carries the jump allowance');
  assert.ok(Math.abs(model.chargedSeconds-model.legs.reduce((sum,leg)=>sum+leg.seconds,0))<.01,'the total is the sum of the legs');
  const scripted=playFlown(mission,{...options,human:{aimer:'two',seed:1}});
  assert.equal(scripted.error,undefined);
  assert.equal(scripted.chargedSeconds,undefined,'the scripted path charges nothing');
  assert.equal(scripted.legs,undefined);
  const optedOut=playFlown(mission,{...options,pilot:{skill:'skilled',seed:1},chargeTravel:false});
  assert.equal(optedOut.chargedSeconds,undefined,'chargeTravel:false turns the charge off on the model path');
});

test('a longer leg costs more mission-clock time than a shorter one, at the ship\'s own speed',{timeout:300000},()=>{
  const start=playFlown(mission,{...options,pilot:{skill:'skilled',seed:1}});
  const {region,pilot,run}=start,here=locate(region,pilot.id);
  const leg=metres=>{
    const charge=createCharge(sweepDefinitions);
    const before=region.missionGraph.clock;
    assert.ok(chargeLeg(region,pilot,run(),{systemId:here.systemId,x:pilot.x+metres,y:pilot.y,z:pilot.z},charge,'test leg'));
    assert.ok(Math.abs(region.missionGraph.clock-before-charge.ledger.seconds)<1,'the mission clock advanced by the charged time');
    return charge.ledger.legs[0];
  };
  const short=leg(1000),long=leg(6000);
  assert.ok(Number.isFinite(short.seconds)&&long.seconds>short.seconds,short.seconds+' s then '+long.seconds+' s');
  assert.ok(Math.abs(long.seconds/short.seconds-6)<.01,'proportional to the distance, so a speed of '+(1000/short.seconds).toFixed(0)+' m/s from the hull');
});

test('real content: a node whose timeout is shorter than its trip fails and is named, not passed silently',{timeout:300000},()=>{
  const tight=structuredClone(mission);
  tight.nodes.field.timeout=3;tight.nodes.field.onFailure='failure';
  // The shipped clock starts on arrival and running out leads on into the battle; here the trip itself counts and running out fails.
  delete tight.nodes.field.clockFrom;delete tight.nodes.field.failureBranches;
  const catalog=[...sweepDefinitions.filter(entry=>entry.id!==tight.id),tight];
  const model=playFlown(tight,{...options,definitions:catalog,pilot:{skill:'skilled',seed:1}});
  assert.match(model.error??'',/outlasted the timeout of node field/);
  const free=playFlown(tight,{...options,definitions:catalog,pilot:{skill:'skilled',seed:1},chargeTravel:false});
  assert.equal(free.error,undefined,'with no charge the same node passes');
});
