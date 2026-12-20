import test from 'node:test';
import assert from 'node:assert/strict';
import {attachFlightComms} from './flight-comms.mjs';
import {openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';
import {createRegion,joinRegion,locate,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';

function enroll(region){
  const world=locate(region,'p'),pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=3000;
  for(let id=1;id<=4;id++)serviceOrder(pilot,{id,action:'hireHull',hullId:'frontier'},world);
  assert.equal(pilot.account.hires.length,4);
  return {world,pilot,hires:pilot.account.hires};
}

test('crew radio scopes orders to one captain, persists once and settles at expiry on the flight clock',()=>{
  const region=createRegion();
  for(const id of ['p','q'])joinRegion(region,id,id,'meridian-courier');
  const {pilot,hires}=enroll(region),first=hires[0],handlers={};
  let writes=0;
  attachFlightComms({region,onMessage:(kind,fn)=>handlers[kind]=fn},()=>writes++);
  const hail=(action,id=first.id,sessionId='p')=>handlers.hail({sessionId,send(){}},{kind:'hire',action,id});
  hail('release',first.id,'q');
  assert.equal(first.release,false);
  hail('release');hail('release');
  assert.equal(writes,1);
  assert.equal(first.release,true);
  assert.equal(hires[1].release,false);
  first.remaining=.5;
  first.commodityCargo={'preserved-food':2};
  first.marketOrigin={'preserved-food':{portId:'other',unitCost:20}};
  const credits=pilot.account.credits;
  tickRegion(region,.5);
  assert.equal(first.remaining,.5);
  pilot.docked=false;
  region.missionOnline=new Set();
  tickRegion(region,.5);
  assert.equal(first.remaining,.5);
  region.missionOnline.add(pilot.legalId||pilot.id);
  hail('hold','wing');assert.equal(pilot.hireHold,true);
  hail('engage','wing');assert.equal(pilot.hireHold,false);
  tickRegion(region,.25);
  const visible=regionalState(region,'p').pilots.find(p=>p.id==='p').account.hires[0];
  assert.ok(visible.used>0);
  assert.equal(visible.marketOrigin,undefined);
  assert.equal(visible.condition,undefined);
  assert.equal(regionalState(region,'q').pilots.find(p=>p.id==='p')?.account,undefined);
  tickRegion(region,.25);
  assert.equal(hires.length,3);
  assert.ok(pilot.account.credits>credits);
  const paid=pilot.account.credits;
  tickRegion(region,.25);
  assert.equal(pilot.account.credits,paid);
});

test('a cold v7 reload keeps paid duty, release choice, freight and market recovery',()=>{
  const key=saveSeatKey('ab'.repeat(32)),region=createRegion();
  let raw;
  const save=openMemoryPilotCampaign('crew',undefined,text=>{raw=text;});
  save.restore(region);
  assert.ok(save.join(region,'p',key,'Cargo','meridian-courier'));
  const {world,hires}=enroll(region);
  world.pilots.get('p').hireHold=true;
  Object.assign(hires[2],{remaining:343.5,release:true,commodityCargo:{'preserved-food':3}});
  world.marketRecovery={station:{'preserved-food':.72}};
  world.marketRelief={day:2,credited:{'preserved-food':1}};
  save.commit(region);
  const next=createRegion(),restored=openMemoryPilotCampaign('crew',JSON.parse(raw),()=>{});
  restored.restore(next);
  assert.ok(restored.join(next,'r',key,'Cargo','meridian-courier'));
  const home=locate(next,'r');
  assert.equal(home.pilots.get('r').hireHold,true);
  assert.deepEqual(home.pilots.get('r').account.hires,hires);
  assert.deepEqual(home.marketRecovery,world.marketRecovery);
  assert.deepEqual(home.marketRelief,world.marketRelief);
});
