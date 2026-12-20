import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {applyMissionEffect,findMissionEntities,rememberMissionEntities} from './mission-scenarios.mjs';

test('observation follows current rosters even on a same-tick transfer and replacement',()=>{
  const region=createRegion(),origin=region.get('epsilon'),destination=region.get('coriana');
  const run={id:'escort',stage:'active',groups:{},members:[],receipts:[]};
  const spawn=(group,hullId)=>applyMissionEffect(region,{},run,
    {type:'spawn',group,systemId:'epsilon',position:[0,6000,1000],ships:[{hullId,name:group}],hostile:false},group);
  spawn('ward','cargo');
  spawn('escort','white-star');
  const [ward]=findMissionEntities(region,run,'ward'),[escort]=findMissionEntities(region,run,'escort');
  ward.wardStrain=8;
  origin.traffic.reverse();
  assert.deepEqual(rememberMissionEntities(region,run),[ward,escort]);
  const replacement={...ward,x:ward.x+12,wardStrain:10};
  destination.traffic.push(replacement);
  run.groups.ward.systemId='coriana';
  origin.traffic.splice(origin.traffic.indexOf(escort),1);
  const observed=rememberMissionEntities(region,run);
  assert.equal(observed.length,1);
  assert.equal(observed[0],replacement);
  assert.equal(run.groups.ward.outcomes[ward.id].x,replacement.x);
  assert.equal(run.wardStrain.ward,10);
  destination.traffic[destination.traffic.indexOf(replacement)]={...replacement,wardStrain:2,disabled:true};
  rememberMissionEntities(region,run);
  assert.equal(run.groups.ward.outcomes[ward.id].disabled,true);
  assert.equal(run.wardStrain.ward,10);
});
