import assert from 'node:assert/strict';
import test from 'node:test';
import {friendChips,friendIdsInFlight} from './friend-chips.mjs';
import {createRegion,joinRegion,locate,pilotRoster} from '../../packages/sim/regional.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';

test('chips attach each friend to the system a click should route to, with plain status text',()=>{
  const chips=friendChips([
    {id:'a',name:'ANN',status:'docked',systemId:'epsilon',portName:'Babylon 5 · Civilian arrivals'},
    {id:'b',name:'BOB',status:'flight',systemId:'new_harbor',sameSystem:false},
    {id:'c',name:'CY',status:'hyperspace',systemId:null,destination:'centauri_prime',destinationName:'Centauri Prime'},
    {id:'d',name:'DEE',status:'flight',systemId:null},
  ],id=>systemNames[id]);
  assert.deepEqual(chips.map(c=>c.systemId+'|'+c.callsign+'|'+c.text),[
    'centauri_prime|CY|in hyperspace to Centauri Prime','epsilon|ANN|docked at Babylon 5 · Civilian arrivals','new_harbor|BOB|in flight']);
  assert.deepEqual(friendChips(undefined),[]);
});

test('real roster: only friends flying in the recipient system get flight markers',()=>{
  const region=createRegion();
  for(const id of ['ann','bob','cy'])joinRegion(region,id,id.toUpperCase());
  const epsilon=region.get('epsilon'),cy=epsilon.pilots.get('cy');
  epsilon.pilots.delete('cy');region.get('new_harbor').pilots.set('cy',cy);
  const roster=pilotRoster(region,'ann');
  assert.deepEqual([...friendIdsInFlight(roster)],['bob']);
  const chips=friendChips(roster,id=>systemNames[id]);
  assert.deepEqual(chips.map(c=>c.callsign).sort(),['BOB','CY']);
  assert.ok(chips.every(c=>!/[a-z]+_[a-z]+/.test(c.text)),'no raw system ids in chip text');
  assert.ok(locate(region,'ann'));
});
