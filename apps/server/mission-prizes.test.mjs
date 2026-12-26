// Every prize list the missions carry (rewards.pool): each entry can really be granted, none is weaker than an ordinary part from a shop,
// and a pilot who has it all is paid. The drawing rules themselves are in reward-pool.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {getFittingOutfit,outfitStock} from '../../packages/sim/flight-content.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {collectSharedRewards,sharedClaimCollectible} from '../../packages/sim/mission-shared-rewards.mjs';
import {rewardLine} from '../../packages/sim/mission-brief.mjs';
import {toldRewards} from '../../packages/sim/gear-offer.mjs';
import {drawFromPool,poolValue} from '../../packages/sim/reward-draw.mjs';
import {poolItem,poolKind,poolProblem} from '../../packages/sim/reward-pool.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {poolMission} from './reward-pool-fixture.mjs';

const listed=missionDefinitions.filter(mission=>mission.rewards?.pool);
const systems=new Set(['shield','plating','drive','reactor','thrusters','marines','scanner']);

/** One pilot takes and finishes a mission that pays only `row`; returns what the server put in the locker. */
function granted(row,poolFrom){
  const region=createRegion(),world=region.get('epsilon'),definition=poolMission({rewards:{pool:[{...row,odds:100}],poolFrom}});
  attachRewardLedger(region,Buffer.alloc(32,9));attachMissionRewardAdapter(region);
  addPilot(world,'a','Pilot');
  const pilot=Object.assign(world.pilots.get('a'),{legalId:'seat-a',docked:true,portId:'station'});
  region.missionOnline=new Set(['seat-a']);initializeMissionSystem(region,[definition]);
  const graph=region.missionGraph;
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},[definition]),graph.notice);
  const run=graph.runs[0];
  assert.ok(missionOrder(region,pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:'done'},[definition]),graph.notice);
  if(sharedClaimCollectible(region,run,pilot))collectSharedRewards(region,run,pilot);
  return (pilot.account.items??[]).filter(item=>item.id.startsWith('drop-'));
}

test('every entry on every mission’s list exists and reaches the pilot’s locker',()=>{
  assert.ok(listed.length>=20);
  for(const mission of listed){
    assert.equal(poolProblem(mission.rewards.pool),'',mission.id);
    for(const row of mission.rewards.pool){
      const label=mission.id+' '+(row.hull??row.grade+' '+row.outfit),items=granted(row,mission.rewards.poolFrom);
      assert.equal(items.length,1,label);
      if(row.hull){assert.equal(items[0].category,'certificate',label);assert.equal(items[0].template,row.hull,label);}
      else{assert.equal(items[0].baseOutfitId??items[0].template,row.outfit,label);assert.equal(items[0].rarity??'Regular',row.grade,label);}
    }
  }
});

test('after chapter 1 no system part on a list is out of reach of the best ordinary part any shop sells for that slot',()=>{
  const best={};
  for(const {id,permit} of outfitStock){
    const part=getFittingOutfit(id),figure=part?.[part.quality?.property];
    if(!permit&&systems.has(part?.category)&&(part.tier??'Regular')==='Regular'&&Number.isFinite(figure))best[part.category]=Math.max(best[part.category]??0,figure);
  }
  assert.deepEqual(new Set(Object.keys(best)),systems);
  for(const mission of listed)if((mission.chapter??4)>1)for(const row of mission.rewards.pool){
    const design=row.outfit&&getFittingOutfit(row.outfit);
    if(!systems.has(design?.category))continue;
    const figure=getFittingOutfit(poolItem(row,{id:'x',quality:.999}).outfitId)[design.quality.property];
    assert.ok(figure>best[design.category],mission.id+' '+row.grade+' '+row.outfit+': '+figure+' against '+best[design.category]);
  }
});

test('a pilot who already has the whole list is paid its value, on every list',()=>{
  const everything={hulls:{has:()=>true},grades:{get:()=>3},fitted:[]};
  for(const mission of listed){
    const {pool}=mission.rewards,paid=drawFromPool(pool,{pick:.5,quality:.5,id:'x'},everything);
    assert.equal(paid.item,undefined,mission.id);assert.equal(paid.credits,poolValue(pool),mission.id);assert.ok(paid.credits>0,mission.id);
  }
});

test('the offer names every kind of prize, and never a prize or an enemy ship by name',()=>{
  for(const mission of listed){
    const line=rewardLine(toldRewards(mission,{compact:null}));
    assert.ok(line.includes('one thing from '+mission.rewards.poolFrom+': '),mission.id+': '+line);
    for(const row of mission.rewards.pool)assert.ok(line.includes(poolKind(row)),mission.id+': '+line);
    assert.match(line,mission.rewards.gearWhen&&!mission.rewards.rewardFamily?/depending on what you do/:/chance decides/,mission.id);
  }
  // A mission with a patron's gift and a list pays one or the other, and says so.
  const either=listed.filter(mission=>mission.rewards.rewardFamily);
  assert.ok(either.length);
  for(const mission of either)assert.match(rewardLine(toldRewards(mission,{compact:'vorlon'})),/\(chance decides\), or equipment .*instead, depending on what you do/,mission.id);
});
