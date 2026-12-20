import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot,tick} from '../../packages/sim/flight.mjs';
import {ensureStandingPatrols} from '../../packages/sim/fleet-ops.mjs';
import {dispatchFor} from '../../packages/sim/patrol-dispatch.mjs';
import {TICK_HZ} from '../../packages/sim/tick-rate.mjs';
import {attachFlightComms} from './flight-comms.mjs';

test('a distant navy hail binds the paid request and delivery to the caller',()=>{
  const region=createRegion(),w=region.get('sol');
  ensureStandingPatrols(w);
  const ship=w.fleetWaves.find(wave=>wave.standing&&wave.faction==='earth').members[1];
  const handlers={},messages=[],clients=['lead','wing'].map(sessionId=>({
    sessionId,send:(type,message)=>messages.push({sessionId,type,...message})
  }));
  const incoming=attachFlightComms({region,clients,onMessage:(type,fn)=>handlers[type]=fn});
  for(const client of clients){
    addPilot(w,client.sessionId,client.sessionId);
    const p=w.pilots.get(client.sessionId);
    Object.assign(p,{x:ship.x+11000,y:ship.y+1000,z:ship.z+(p.id==='lead'?0:500),ammo:0});
    p.account.missionStanding={earth:40};
  }
  const p=w.pilots.get('lead'),balance=p.account.credits;
  const hail={kind:'traffic',id:ship.id};
  handlers.hail(clients[0],hail);
  const quote=messages.at(-1).patrol;
  const price=Number(quote.choices.find(c=>c.service==='supply').label.match(/(\d+) cr/)[1]);
  const order={...hail,action:'patrol',service:'supply',token:quote.token,price:0};
  handlers.hail(clients[1],order);
  handlers.hail(clients[0],{...order,kind:'port'});
  assert.equal(messages.length,1);
  handlers.hail(clients[0],order);
  handlers.hail(clients[0],order);
  assert.equal(messages.length,2);
  assert.match(messages.at(-1).line,/inbound/);
  assert.equal(p.account.credits,balance);
  const [responder]=dispatchFor(w,p).ships;
  Object.assign(responder,{x:p.x+300,y:p.y,z:p.z});
  tick(w,1/TICK_HZ);
  incoming(clients[1],w);incoming(clients[0],w);incoming(clients[0],w);
  assert.equal(messages.length,3);
  assert.equal(messages.at(-1).sessionId,'lead');
  assert.match(messages.at(-1).line,/paid/);
  assert.equal(p.account.credits,balance-price);
  assert.ok(p.ammo>0);
  assert.equal(w.pilots.get('wing').ammo,0);
});
