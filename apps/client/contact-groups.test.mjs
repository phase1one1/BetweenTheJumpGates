import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {tick} from '../../packages/sim/flight.mjs';
import {trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';
import {TICK_HZ} from '../../packages/sim/tick-rate.mjs';
import {contactGroup} from './contact-groups.mjs';

const pilot={id:'pilot',account:{}};

test('Hail groups port, pilot, target and merchant channels by their wire data',()=>{
  const region=createRegion();
  const merchant=[...region.values()].flatMap(world=>trafficSnapshot(world)).find(ship=>ship.merchant);
  assert.ok(merchant,'the real shipping routes include a merchant');
  const state={};
  for(const kind of ['port','pilots','targets'])assert.equal(contactGroup(kind,{},state,pilot),kind);
  assert.equal(contactGroup('traffic',merchant,state,pilot),'trade');
  assert.equal(contactGroup('traffic',{...merchant,disabled:true},state,pilot),'traffic');
  assert.equal(contactGroup('traffic',{...merchant,withdrawal:'approach'},state,pilot),'traffic');
});

test('Hail puts Sol patrol members together and leaves unrelated or unavailable ships in traffic',()=>{
  const world=createRegion().get('sol');
  tick(world,1/TICK_HZ);
  const patrol=trafficSnapshot(world).find(ship=>ship.status==='Station patrol');
  assert.ok(patrol,'Sol has a standing patrol');
  const state={systemId:world.systemId};
  const group=ship=>contactGroup('traffic',ship,state,pilot);
  assert.equal(group(patrol),'patrol');
  for(const [field,value] of Object.entries({
    disabled:true,withdrawal:'approach',aggressor:pilot.id,hostileNavy:true,
    flightPlan:'Battle line',phase:'departing',missionRole:'protect',
    bountyContract:'hunt',status:'Earthforce capital on a station call'
  }))assert.equal(group({...patrol,[field]:value}),'traffic',field);
  assert.equal(contactGroup('traffic',patrol,{...state,systemStance:{sol:{stance:'hostile'}}},pilot),'traffic');
  assert.equal(contactGroup('traffic',patrol,state,{...pilot,account:{missionStanding:{earth:-45}}}),'traffic');
  assert.equal(contactGroup('traffic',patrol,state,{...pilot,account:{attackedFactions:{earth:10}}}),'traffic');
});
