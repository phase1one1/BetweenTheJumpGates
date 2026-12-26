// Failure endings, 2026-11-26 (docs/reviews/mission-briefs-20261126.md, "Failure endings, 2026-11-26"). Each of the twelve
// authored missions that could only fail by abandonment now has one authored failure path. These tests drive each path through
// the real engine (missionOrder and advanceMissionSystem) and check that the run ends failed at the new node. Pilot movement,
// ship damage and elapsed time are staged by fixture; they are not a flight playthrough.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions,legacyMissionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {accountConsequences,peekAccountConsequences} from './consequences.mjs';
import {briefAudit} from './mission-brief.mjs';

const definition=id=>missionDefinitions.find(item=>item.id===id);
function context(id,{year,flags={}}={}){
  const target=definition(id),region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  for(let i=0;i<2;i++){const key='pilot-'+i;addPilot(world,key,'Pilot '+i);const p=world.pilots.get(key);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);}
  const pilots=[...world.pilots.values()],state=initializeMissionSystem(region,missionDefinitions);
  state.year=year??target.requirements.minYear??2258;state.resolved=missionDefinitions.filter(row=>row.id!==id).map(row=>row.id);state.completed=[...(target.requirements.completed??[])];
  Object.assign(state.flags,flags);
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:id,offerRevision:state.worldRevision},missionDefinitions),state.notice);
  return {region,state,run:state.runs.at(-1),pilots,target};
}
const choose=(c,choiceId)=>assert.ok(missionOrder(c.region,c.pilots[0],{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId},missionDefinitions),c.state.notice);
const step=(c,seconds=.05)=>advanceMissionSystem(c.region,seconds,missionDefinitions);
const move=(c,systemId,position)=>{const p=c.pilots[0];for(const world of c.region.values())world.pilots.delete(p.id);c.region.get(systemId).pilots.set(p.id,p);Object.assign(p,{x:position[0],y:position[1],z:position[2],docked:false,portId:null,speed:0});};
const wreck=(c,group)=>{const ships=findMissionEntities(c.region,c.run,group);assert.ok(ships.length,group+' present');for(const ship of ships){ship.hull=0;ship.destroyed=true;}};
const cripple=(c,group)=>{for(const ship of findMissionEntities(c.region,c.run,group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}};
function endsFailed(c,node,closeChoice){
  assert.equal(c.run.node,node,c.target.id+' reaches '+node);assert.equal(c.run.stage,'active');
  choose(c,closeChoice);
  assert.equal(c.run.stage,'failure',c.target.id+' ends failed');
  assert.equal(c.run.history.filter(entry=>entry.node).at(-1).node,node);
  assert.ok(c.state.resolved.includes(c.target.id));assert.ok(!c.state.completed.includes(c.target.id));
  assert.equal(c.run.rewardCredits,c.target.rewards.failureCredits??0);
}

// Missions that cannot fail on purpose. Their card has to say so.
const CANNOT_FAIL=new Map([['ch5-no-answer','the convoy comes through whether or not anybody answers; what the pilot does decides how many ships live']]);
test('no authored mission is left that can fail only by abandonment, and every brief still audits clean',()=>{
  const failing=definition=>{
    const seen=new Set(),queue=[definition.start];
    while(queue.length){const id=queue.shift();if(id==='failure')return true;if(id==='success'||seen.has(id))continue;seen.add(id);const node=definition.nodes[id];
      if(!node.onFailure&&['deliver','smuggle','escort','disable','destroy','all','any'].includes(node.objective.type))return true;
      queue.push(...[node.onSuccess,node.onFailure,...(node.choices??[]).map(c=>c.next),...(node.branches??[]).map(b=>b.next)].filter(Boolean));}
    return false;
  };
  // A compact scene has no failure by design: "Not yet" keeps the broker's offer open (compact-scenes.md).
  // A flight apart is an epilogue: there is nothing to fail, and leaving early closes it.
  assert.deepEqual(legacyMissionDefinitions.filter(item=>item.kind!=='compact'&&!item.apart&&!CANNOT_FAIL.has(item.id)&&!failing(item)).map(item=>item.id),[]);
  for(const id of CANNOT_FAIL.keys())assert.match(legacyMissionDefinitions.find(item=>item.id===id).brief.failure,/cannot fail/,id);
  const audit=briefAudit(legacyMissionDefinitions);
  assert.deepEqual([audit.total,audit.missing.length,audit.invalid.length,audit.spoilers.length],[legacyMissionDefinitions.length,0,0,0],JSON.stringify(audit.spoilers));
});

// (The campaign-witness hearing failure test went with that mission: Rusk's testimony is now side-endgame, whose failure is tested in chapter4.test.mjs.)
// P5 chapter 3 (pier-wayfarer went into Holding the Pier): 3.2 fails if the courier Ledger Nine is destroyed instead of disabled.
test('3.2 Ship of Tears: destroying the courier pays for a report; disabling alone does not recover it',()=>{
  const toIntercept=c=>{choose(c,'go');move(c,'riftwatch',[0,0,0]);step(c);assert.equal(c.run.node,'intercept');};
  let c=context('ch3-ship-of-tears');toIntercept(c);wreck(c,'ledger-nine');step(c);
  assert.equal(c.run.node,'wreckHome');for(const pilot of c.pilots){for(const world of c.region.values())world.pilots.delete(pilot.id);c.region.get('wayfarer').pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId:'wayfarer-port'});}step(c);assert.equal(c.run.node,'wreckReport');choose(c,'report');
  assert.equal(c.run.stage,'failure');assert.equal(c.run.rewardCredits,0);assert.equal(c.run.sharedBonus,325);
  for(const pilot of c.pilots){assert.equal(c.run.rewardV2.frozen.claims[pilot.legalId].credits,325);assert.equal(pilot.account.credits,1325);collectSharedRewards(c.region,c.run,pilot);assert.equal(pilot.account.credits,1325);}
  c=context('ch3-ship-of-tears');toIntercept(c);cripple(c,'ledger-nine');step(c);assert.equal(c.run.node,'intercept','disabling alone does not recover the manifest');
  c=context('ch3-ship-of-tears');toIntercept(c);for(const ship of findMissionEntities(c.region,c.run,'ledger-nine')){ship.escaped=true;ship.destroyed=true;}step(c);assert.equal(c.run.node,'intercept','escape cannot be reported as destruction');
});

test('3.2 wreck report pays the reporting pilot and excludes a pilot who stayed at Babylon 5',()=>{
  const c=context('ch3-ship-of-tears');
  choose(c,'go');
  move(c,'riftwatch',[0,0,0]);
  step(c);
  wreck(c,'ledger-nine');
  step(c);
  assert.equal(c.run.node,'wreckHome');
  assert.equal(c.pilots[0].account.credits,1000,'no payment before the report');
  move(c,'epsilon',[0,0,0]);
  Object.assign(c.pilots[0],{docked:true,portId:'station'});
  step(c);
  assert.equal(c.run.node,'wreckHome','docking at Babylon 5 cannot complete the Wayfarer report');
  assert.equal(c.pilots[0].account.credits,1000,'wrong berth does not pay');
  move(c,'wayfarer',[0,0,0]);
  Object.assign(c.pilots[0],{docked:true,portId:'wayfarer-port'});
  step(c);
  assert.equal(c.run.node,'wreckReport');
  assert.equal(c.pilots[0].account.credits,1000,'arriving does not pay before the report choice');
  choose(c,'report');
  assert.equal(c.pilots[0].account.credits,1325);
  assert.equal(c.pilots[1].account.credits,1000);
  assert.ok(c.run.rewardV2.frozen.claims[c.pilots[1].legalId].absent);
});

test('3.2 version 7 saved run retains its old mission snapshot and disable behavior',()=>{
  const c=context('ch3-ship-of-tears');const old=structuredClone(c.run.definitionSnapshot);
  old.version=6;old.nodes.intercept.objective={type:'disable',group:'ledger-nine'};old.nodes.intercept.failWhen={groupDestroyed:'ledger-nine'};old.nodes.intercept.onFailure='escaped';
  old.nodes.bester.choices[0].next='leg1';
  old.nodes.leg1={title:'Tau Ceti lane',text:'Pass the lane beacon.',objective:{type:'travel',systemId:'wayfarer',position:[0,0,0],radius:400},onSuccess:'intercept'};
  delete old.nodes.intercept.enterOnArrival;
  old.nodes.escaped={title:'Ledger Nine is gone',text:'The courier broke up, and its cargo with it.',objective:{type:'choice'},choices:[{id:'report',label:'Report to Garibaldi',consequence:'No fee.',next:'failure'}]};
  delete old.nodes.assess;delete old.nodes.wreckHome;delete old.nodes.wreckReport;
  c.run.definitionSnapshot=JSON.parse(JSON.stringify(old));c.run.definitionVersion=6;choose(c,'go');move(c,'wayfarer',old.nodes.leg1.objective.position);step(c);cripple(c,'ledger-nine');step(c);
  assert.equal(c.run.node,'seized');assert.equal(c.run.definitionSnapshot.version,6);
});

// 2.1 fails when a mage ship burns: while the pilot is the bait, or after the trick is over. Every mage ship survives either way.
test('2.1 The Geometry of Shadows: a burned mage ship ends the trick, during the hunt and after it',()=>{
  const c=context('ch2-geometry');choose(c,'accept');move(c,'epsilon',c.target.nodes.launch.objective.position);step(c);step(c);assert.equal(c.run.node,'bait');
  const burn=share=>{const [ship]=findMissionEntities(c.region,c.run,'last-mages');Object.assign(ship,{shield:0,armor:0,hull:Math.round((ship.maxHull+ship.maxArmor+ship.maxShield)*share)});assert.ok(ship.hull<=ship.maxHull);};
  burn(.4);step(c);step(c);
  endsFailed(c,'lost','pity');
  assert.ok(findMissionEntities(c.region,c.run,'last-mages').every(ship=>!ship.destroyed));
});

test('supply orders: the Kilo foundry order and the Narn clinic order lapse when the delivery window closes',()=>{
  for(const [id,node,close] of [['side-foundry','lapsed','close'],['convoy-clinic-stock','late','tell']]){
    const c=context(id);
    // side-foundry opens with Oren's Continue scene; the supply window starts at the next node.
    if(c.target.nodes[c.target.start].objective.type==='choice')choose(c,c.target.nodes[c.target.start].choices[0].id);
    const start=c.target.nodes[c.run.node];
    assert.equal(start.objective.type,'supply');assert.equal(start.timeout,1800);
    const open=c.run.node;c.run.elapsed=start.timeout-1;step(c);assert.equal(c.run.node,open,id+' still open before the window closes');
    step(c,1.05);
    endsFailed(c,node,close);
  }
});
