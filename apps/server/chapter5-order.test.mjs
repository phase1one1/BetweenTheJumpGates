// The chapter 5 order on real saves: 5.1 Tragedy, 5.2 The Lady in the Veil, 5.3 The Ragged Edge, 5.4 No Answer, 5.5 Movements. A save written before
// this order is never sent back to a mission it has passed, and never left without a next one. Ending a mission in any way opens the next.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {openMemoryPilotCampaign} from './sortie-save.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {createRegion,locate,requestJump,tickRegion} from '../../packages/sim/regional.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {flyUnderCover,shelterShip} from '../../packages/sim/cover-pilot.mjs';
import {navigationPoint} from '../../packages/sim/mission-combat-flight.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {place} from '../../packages/sim/mission-autoplay-support.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const ORDER=['ch5-tragedy','ch5-veil','ch5-ragged-edge','ch5-no-answer','ch5-movements','ch5-fall'];
function open(name,change=()=>{}){
  const saved=JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/'+name+'.json',import.meta.url),'utf8'));change(saved.missionGraph);
  const save=openMemoryPilotCampaign('order',saved,()=>{}),region=createRegion();
  attachMissionRewardAdapter(region);attachRewardLedger(region);save.restore(region);
  const engine=attachMissionEngine({region,onMessage(){},commsLog:undefined},missionDefinitions,()=>save.commit(region));save.migrateRegion(region,missionDefinitions);
  const [[key,seat]]=Object.entries(saved.seats);assert.ok(save.join(region,'p',key,seat.name,seat.loadoutId));
  const pilot=()=>locate(region,'p').pilots.get('p'),graph=()=>region.missionGraph,running=()=>graph().runs.find(run=>run.stage==='active'&&ORDER.includes(run.definitionId));
  const home=()=>{place(region,pilot(),'epsilon',{portId:'station'});};
  return {region,pilot,graph,running,
    next(){home();return missionSystemView(region,pilot(),missionDefinitions).offers.filter(row=>row.eligible&&ORDER.includes(row.id)).map(row=>row.id);},
    act(order){const ok=missionOrder(region,pilot(),{offerRevision:graph().worldRevision,...order},missionDefinitions);assert.ok(ok,JSON.stringify(order)+': '+graph().notice);},
    tick(dt=.05){engine.tick(dt);},close(){save.close?.();}};
}
// Walks on from where the save is: accept what is offered, give it up, and see what comes next.
function walk(name,change){
  const s=open(name,change),seen=[];
  try{
    for(let i=0;i<14;i++){
      const run=s.running();
      if(run){seen.push(run.definitionId);s.act({action:'abandon',runId:run.id,...(run.revision!==undefined&&{runRevision:run.revision})});s.tick();assert.ok(s.graph().resolved.includes(run.definitionId),run.definitionId+' is over');continue;}
      const next=s.next();if(!next.length)break;
      assert.equal(next.length,1,name+': one main mission at a time, '+next.join(', '));s.act({action:'accept',missionId:next[0]});
    }
    return seen;
  }finally{s.close();}
}
test('each mission opens the next, also when it is given up',()=>{
  assert.deepEqual(walk('telepaths-rebuilt-telepaths-lock'),ORDER);
  assert.deepEqual(walk('veil-under-cover'),ORDER.slice(1));
});
test('a save inside or past The Ragged Edge without the Veil goes on to No Answer, and is not sent back',()=>{
  for(const name of ['edge-ragged-raid','edge-ragged-signal'])assert.deepEqual(walk(name),['ch5-ragged-edge','ch5-no-answer','ch5-movements','ch5-fall'],name);
  const past=graph=>{const run=graph.runs.find(row=>row.definitionId==='ch5-ragged-edge');graph.runs.splice(graph.runs.indexOf(run),1);graph.resolved.push('ch5-ragged-edge');};
  assert.deepEqual(walk('edge-ragged-raid',past),['ch5-no-answer','ch5-movements','ch5-fall']);
});
test('a save that already holds or has passed Movements never sees 5.2 to 5.4',()=>{
  for(const name of ['movements-old-movements-mid','movements-new-movements-mid'])assert.deepEqual(walk(name),['ch5-movements','ch5-fall'],name);
  const past=graph=>{graph.runs.splice(graph.runs.findIndex(row=>row.definitionId==='ch5-movements'),1);graph.resolved.push('ch5-movements');};
  assert.deepEqual(walk('movements-new-movements-mid',past),['ch5-fall']);
});
// The run keeps the mission as it was accepted (version 2: one long step beneath a slower column), and is flown on that.
// Its pilot is 4 km from the column with two thirds of a scan against it, so the Guard finishes the scan and the story goes on from there.
test('a save made beneath the battleship before the flight was shortened still goes on to the transport',()=>{
  const s=open('veil-under-cover'),DT=1/30,run=s.running(),bot=createBot();
  try{
    assert.equal(run.definitionVersion,2);assert.equal(run.node,'column');
    for(let t=0;t<600&&['column','run','caught'].includes(run.node);t+=DT){
      const pilot=s.pilot(),world=locate(s.region,'p'),leaf=run.definitionSnapshot.nodes[run.node].objective;
      if(!pilot.jump&&!pilot.gateStage){
        if(leaf.systemId!==world.systemId)requestJump(world,'p',{destination:leaf.systemId});
        if(!pilot.gateStage){
          const shelter=shelterShip(s.region,run,leaf,pilot,world),goal=shelter?null:navigationPoint(s.region,pilot,()=>run,missionDefinitions);
          setInput(world,'p',{seq:(pilot.seq??0)+1,...(shelter?flyUnderCover(pilot,shelter,leaf.cover,DT):goal?bot.step(pilot,{hostiles:[],goal,hold:0,dt:DT}):{brake:true})});
        }
      }
      s.tick(DT);tickRegion(s.region,DT);
    }
    assert.equal(run.node,'caughtVeil','the lady is aboard the transport');assert.equal(run.stage,'active');
  }finally{s.close();}
});
