import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot,interactionPoint} from '../../packages/sim/flight.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';
import {attachFlightComms} from './flight-comms.mjs';

function approach(standing=-60,system='sol'){
  const region=createRegion(),world=region.get(system);
  const site=world.sites.find(s=>s.kind==='port'&&!s.surface);
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p'),{x,y,z}=interactionPoint(site);
  Object.assign(pilot,{x,y,z,speed:0,docked:false});
  Object.assign(pilot.account,{missionStanding:{earth:standing},credits:500});
  const handlers=new Map(),messages=[];
  const client={sessionId:'p',send:(type,msg)=>{assert.equal(type,'comms');messages.push(msg);}};
  let commits=0;
  attachFlightComms({region,clients:[client],onMessage:(type,handler)=>handlers.set(type,handler)},()=>commits++);
  function hail(order={kind:'port',id:site.id}){
    const index=messages.length;
    handlers.get('hail')(client,order);
    return messages[index];
  }
  return {world,pilot,site,hail,commits:()=>commits};
}

test('regular approach instructions survive at a neutral standing and at Babylon 5 even for enemies',()=>{
  for(const {hail,site} of [approach(0),approach(-100,'epsilon')]){
    const reply=hail();
    assert.equal(reply.name,site.name);
    assert.match(reply.line,/request docking/);
    assert.equal(reply.dockBribe,undefined);
  }
});

test('port hails allow immediate counteroffers, only charging for the accepted quote once',()=>{
  const {world,pilot,site,hail,commits}=approach();
  const first=hail().dockBribe;
  assert.ok(first);
  assert.equal(first.kind,'port');
  assert.equal(first.id,site.id);
  assert.equal(first.action,'dock-bribe');
  for(const forged of [{tier:0},{tier:4},{tier:1.5},{tier:'1'},{kind:'traffic'},{token:null}]){
    assert.equal(hail({...first,...forged}),undefined);
  }
  // The first two rolls in this system decline the first two prices.
  seedSimRandom(world,7);
  const second=hail(first).dockBribe;
  const third=hail(second).dockBribe;
  assert.deepEqual([first,second,third].map(q=>[q.tier,q.price,q.chance]),[[1,100,50],[2,200,75],[3,400,100]]);
  assert.equal(pilot.account.credits,500);
  assert.equal(commits(),0);
  assert.equal(hail(third).dockBribe,undefined);
  assert.equal(pilot.account.credits,100);
  assert.equal(commits(),1);
  hail(third);
  assert.equal(pilot.account.credits,100);
  assert.equal(commits(),1);
});

test('radio negotiation works anywhere in system without docking remotely',()=>{
  const {world,pilot,hail,commits}=approach();
  pilot.z+=50000;
  const offer=hail().dockBribe;
  assert.ok(offer);
  pilot.x+=30000;
  seedSimRandom(world,0);
  let reply=hail(offer);
  for(let i=0;i<2&&reply.dockBribe;i++)reply=hail(reply.dockBribe);
  assert.match(reply.line,/Cleared/);
  assert.ok(pilot.account.credits<500);
  assert.equal(commits(),1);
  assert.equal(pilot.docked,false);
});
