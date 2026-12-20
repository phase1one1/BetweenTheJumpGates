import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {resolvePilotLoadout} from '../../packages/sim/flight-content.mjs';
import {transactionalPortOrder} from './retrofit-transaction.mjs';
test('reserve load and replay fence roll back together when the save fails',()=>{
  const w=createWorld();addPilot(w,'a','Ada');const p=w.pilots.get('a');Object.assign(p,{docked:true,portId:'station',ammo:0});
  const gun=resolvePilotLoadout(p).secondary;p.account.ammoReserve={[gun.ammo]:3};let uncertain=false;
  const result=transactionalPortOrder(p,{id:1,action:'loadReserve',mountId:gun.mountId,ammoId:gun.ammo,quantity:3},w,{},()=>{throw Error('offline');},()=>{uncertain=true;});
  assert.equal(result.committed,false);assert.equal(uncertain,true);assert.equal(p.ammo,0);assert.equal(p.account.ammoReserve[gun.ammo],3);assert.equal(p.account.lastOrder,0);
});
