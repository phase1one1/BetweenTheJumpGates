import test from 'node:test';
import assert from 'node:assert/strict';
import {oreWanted} from './mining-view.js';
import {missionDefinitions} from '../../content/missions/index.mjs';

const state=(objective,rest={})=>({systemId:'epsilon',missionSystem:{active:{status:'active',systemId:'epsilon',objectives:[objective],...rest}}});

test('the course panel offers ore when nothing else is wanted of the pilot in this system',()=>{
  assert.equal(oreWanted({systemId:'epsilon'}),true,'no mission');
  assert.equal(oreWanted(state({objectiveType:'wait'})),false);
  assert.equal(oreWanted(state({objectiveType:'wait'},{systemId:'narn'})),true,'the mission is in another system');
  for(const urgent of [{alert:'If she is lost, the job fails.'},{radio:{dead:true,label:'Radio dead'}},{guard:{ids:['ward']}},{objectiveType:'wait'}])assert.equal(oreWanted(state({objectiveType:'wait'},{systemId:'narn',...urgent})),false,JSON.stringify(urgent));
  assert.equal(oreWanted(state({objectiveType:'wait'},{joined:false})),true,'the wing’s mission, not his');
  assert.equal(oreWanted(state({objectiveType:'wait'}),{oreRock:true,id:'rock'}),true,'he has picked a rock himself');
});

test('a job that wants ore keeps the offer, one that wants other goods does not',()=>{
  const rows=missionDefinitions.flatMap(row=>Object.values(row.nodes)).map(node=>node.objective).filter(item=>item.type==='supply');
  const mined=rows.filter(item=>item.mined),bought=rows.filter(item=>!item.mined);
  assert.ok(mined.length&&bought.length);
  for(const item of mined)assert.equal(oreWanted(state({objectiveType:'supply'})),true,item.commodityId);
  for(const item of bought)assert.equal(oreWanted(state({objectiveType:'supply',commodityId:item.commodityId})),item.commodityId==='tungsten-concentrate',item.commodityId);
});
