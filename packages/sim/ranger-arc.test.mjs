// The chapter 3 Ranger side arc (content/missions/rangers.mjs, owner 2026-12-11), through the real entry points and the real content:
// Marcus Cole's approach and its gates, both forks of both missions to their endings, the pull marks against patron-camps.json, the
// Ranger commission earned by 'The Long Watch' and claimed at the Minbar Shipyard, and one flight per mission from the dock (Quiet Cargo's
// escort, The Long Watch's run for the gate).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,locate,requestJump} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {landWard} from './mission-autoplay-support.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {sceneOf} from './mission-offers.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {rangerQualified,rangerFitId} from './white-star.mjs';
import {serviceOrder} from './port-services.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createBot,botAlive} from './combat-bot.mjs';
import {createExperienceTracker} from './mission-experience.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {clearAim,friendlyShips,escapeLeg,STARTER_LOADOUT} from './mission-combat-flight.mjs';

const CARGO='ranger-quiet-cargo',WATCH='ranger-long-watch';
const byId=id=>missionDefinitions.find(definition=>definition.id===id);
const camps=JSON.parse(readFileSync(new URL('../../content/consequences/patron-camps.json',import.meta.url),'utf8'));

function world({year=2260,resolved=['ch3-severed-dreams'],completed=[],flags={},compact,pull={order:4,ambition:1},loadout}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,7));region.missionOnline=new Set();
  seedSimRandom(region,17);
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0',loadout);const p=epsilon.pilots.get('p0');p.legalId='seat-0';
  Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});p.account.credits=1000;p.account.pull={...pull};region.missionOnline.add(p.legalId);
  if(compact)p.account.patrons={...(p.account.patrons??{}),compact};
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];state.completed=[...completed];Object.assign(state.flags,flags);
  return {region,state,pilot:p};
}
const move=(c,pilot,systemId,{portId,position=[0,0,0]}={})=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);
  const site=portId&&c.region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});};
const offer=(c,id)=>missionSystemView(c.region,c.pilot,missionDefinitions).offers.find(row=>row.id===id);
const eligible=(c,id)=>offer(c,id)?.eligible===true;
const accept=(c,id)=>missionOrder(c.region,c.pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
const choose=(c,run,choiceId)=>missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions);

// Objectives done the quick way (flown checks are below). An escort that a transit follows is a gate hop: the ward has gone through with the pilot.
function achieve(c,run,objective){
  for(const item of leafObjectives(objective)){
    if(item.type==='travel')move(c,c.pilot,item.systemId,{position:item.position});
    if(item.type==='dock')move(c,c.pilot,item.systemId,{portId:item.portId});
    if(item.type==='escort'){move(c,c.pilot,item.systemId,{position:item.destination});for(const ship of findMissionEntities(c.region,run,item.group)){landWard(ship,item.destination);ship.missionGateDone=true;}}
    if(item.type==='destroy'||item.type==='down')for(const ship of findMissionEntities(c.region,run,item.group)){ship.hull=0;ship.destroyed=true;}
    if(item.type==='wait'){run.elapsed=Math.max(run.elapsed,item.until?30:item.seconds);if(item.position){move(c,c.pilot,item.systemId,{position:item.position});run.holdSeconds=item.seconds;}}
  }
}
function play(c,id,picks={},{breakWard,timeOut}={}){
  assert.ok(accept(c,id),c.state.notice);
  const run=c.state.runs.at(-1),visited=[];
  for(let i=0;i<120&&run.stage==='active';i++){
    const node=run.definitionSnapshot.nodes[run.node];if(visited.at(-1)!==run.node)visited.push(run.node);
    if(node.objective.type==='choice'){
      const scene=sceneOf(run.definitionSnapshot,run.node);
      if(scene?.kind==='landing')move(c,c.pilot,scene.systemId,{portId:scene.portId});
      const options=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];assert.ok(pick,id+'/'+run.node+' offers '+picks[run.node]);
      assert.ok(choose(c,run,pick.choiceId),c.state.notice);continue;
    }
    if(breakWard===run.node){for(const ship of findMissionEntities(c.region,run,leafObjectives(node.objective).find(item=>item.type==='escort')?.group??'arashan')){ship.hull=0;ship.destroyed=true;}}
    else if(timeOut===run.node)run.elapsed=Math.max(run.elapsed,node.timeout+1);// the time limit runs out before the objective is met
    else achieve(c,run,node.objective);
    advanceMissionSystem(c.region,.05,missionDefinitions);
  }
  assert.notEqual(run.stage,'active',id+' stuck at '+run.node);
  const claim=run.rewardV2?.frozen?.claims?.[c.pilot.legalId];if(claim?.finish?.kind==='dock')move(c,c.pilot,claim.finish.systemId,{portId:claim.finish.portId});
  collectSharedRewards(c.region,run,c.pilot);
  return {run,visited};
}

test('Marcus Cole walks up after 3.1 to an order-leaning pilot, never to a Shadow-compact holder; The Long Watch only after Quiet Cargo',()=>{
  assert.equal(eligible(world({resolved:[]}),CARGO),false,'not before Severed Dreams');
  const c=world();
  const row=offer(c,CARGO);assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Marcus Cole');assert.equal(row.approach,'bar');
  assert.ok(missionSystemView(c.region,c.pilot,missionDefinitions).residents.includes('Marcus Cole'),'Marcus is in the Zócalo');
  assert.equal(eligible(world({pull:{order:1,ambition:5}}),CARGO),false,'not to an ambition-leaning pilot');
  assert.equal(eligible(world({pull:{order:0,ambition:0}}),CARGO),false,'not to a pilot with no pull yet');
  assert.ok(eligible(world({pull:{order:0,ambition:3},compact:'vorlon'}),CARGO),'a Vorlon-compact holder is always approached');
  assert.equal(eligible(world({compact:'shadow'}),CARGO),false,'never a Shadow-compact holder, whatever the pull');
  assert.equal(eligible(world({compact:'shadow',resolved:['ch3-severed-dreams',CARGO],completed:[CARGO]}),WATCH),false);
  assert.equal(eligible(world({flags:{'canon.marcusDied':true},year:2261}),CARGO),false,'not after Marcus dies');
  assert.equal(eligible(c,WATCH),false,'The Long Watch waits for Quiet Cargo');
  assert.ok(eligible(world({resolved:['ch3-severed-dreams',CARGO],completed:[CARGO]}),WATCH));
});

test('both missions validate, every fork matches its patron camp, and every escort node has a navigation target in flight',()=>{
  validateMissionDefinitions(missionDefinitions);
  for(const id of [CARGO,WATCH]){
    const definition=byId(id),forks=Object.entries(definition.nodes).filter(([,node])=>node.choices?.some(choice=>choice.pull));
    assert.ok(forks.length>=1&&forks.length<=3,id+' forks');
    for(const [nodeId,node] of forks){
      assert.equal(node.choices.length,2,id+'/'+nodeId+' has two options');
      for(const choice of node.choices){
        const row=camps.forks[id+'/'+nodeId+'/'+choice.id];assert.ok(row,'classified: '+id+'/'+nodeId+'/'+choice.id);
        if(row.camp==='shadow')assert.equal(choice.pull,'ambition');
        if(row.camp==='vorlon')assert.equal(choice.pull,'order');
      }
      assert.ok(node.choices.some(choice=>camps.forks[id+'/'+nodeId+'/'+choice.id].camp==='vorlon'),'the Rangers’ side is ◇');
    }
    if(id===CARGO)assert.ok(Object.values(definition.nodes).some(node=>leafObjectives(node.objective).some(item=>item.type==='escort')),id+' is an escort');
  }
  // The Long Watch (version 3) has no ward: every flight is the pilot's own, and both forks end in a run for the gate (hostiles spawned in
  // Psi Draconis, the objective out at Sigma Draconis), each with its own time limit and failure.
  const watch=byId(WATCH);
  assert.ok(Object.values(watch.nodes).every(node=>!leafObjectives(node.objective).some(item=>item.type==='escort')),'no escort ward');
  for(const nodeId of ['hold','rejoin','gotAway']){
    const node=watch.nodes[nodeId],leg=escapeLeg(node);
    assert.ok(leg&&leg.systemId==='teshar_gate'&&node.objective.systemId==='luminous_reach',nodeId+' is a run for the gate');
    assert.ok(node.timeout>0&&node.onFailure==='lost'&&node.onSuccess==='jump',nodeId+' can fail on time and succeeds at the jump');
  }
  assert.deepEqual(watch.nodes.kell.choices.map(choice=>choice.id),['hold','hunt'],'the choice ids the White Star commission and older saves key on');
  assert.equal(camps.forks[CARGO+'/whisper/deal'].camp,'shadow','Kell’s deal serves the Shadows’ camp');
});

test('Quiet Cargo: refusing Kell fights the raiders through to Minbar; taking his credits leaves the transport alone and late',()=>{
  const held=world();const before=held.pilot.account.credits;
  const a=play(held,CARGO,{whisper:'refuse'});
  assert.equal(a.run.stage,'success');assert.equal(held.state.flags['rangers.quietCargo'],'held');
  assert.ok(a.visited.includes('raid')&&a.visited.includes('crossing')&&a.visited.includes('arrived'),a.visited.join(' > '));
  assert.ok(held.pilot.account.credits>=before+800,'the 800 cr fee is paid');
  assert.ok(held.pilot.account.pull.order>4,'◇ pull for refusing');
  const ranger=c=>c.pilot.account.missionStanding?.ranger??0;assert.equal(ranger(held),8,'the Rangers thank the pilot at Minbar');assert.equal(held.pilot.account.missionResult.items.length,1,'a part from the Ranger stores');
  const sold=world();const was=sold.pilot.account.credits;
  const b=play(sold,CARGO,{whisper:'deal'});
  assert.equal(b.run.stage,'success');assert.equal(sold.state.flags['rangers.quietCargo'],'sold');
  assert.ok(b.visited.includes('drift')&&b.visited.includes('lateArrival')&&!b.visited.includes('raid'),b.visited.join(' > '));
  assert.ok(sold.pilot.account.credits>=was+1200,'fee plus Kell’s 400 cr');assert.equal(sold.pilot.account.missionResult.items?.length??0,0,'no part from the Ranger stores');
  assert.ok(sold.pilot.account.pull.ambition>1,'◆ pull for the deal');
  const lost=world();const c=play(lost,CARGO,{whisper:'refuse'},{breakWard:'raid'});
  assert.equal(c.run.stage,'failure');assert.ok(c.visited.includes('lost'));assert.equal(ranger(lost),0,'and not for a transport that is lost');
  assert.equal(rangerQualified(held.pilot.account)||rangerQualified(sold.pilot.account),false,'Quiet Cargo alone earns no commission');
});

test('The Long Watch: either answer to Kell earns the Ranger commission once the pilot jumps clear, and the claim at Minbar works',()=>{
  for(const pick of ['hold','hunt']){
    const c=world({resolved:['ch3-severed-dreams',CARGO],completed:[CARGO],flags:{'rangers.quietCargo':'held'}});
    const before=c.pilot.account.credits;
    const {run,visited}=play(c,WATCH,{kell:pick});
    assert.equal(run.stage,'success',pick);assert.ok(visited.includes(pick==='hold'?'hold':'rejoin'),visited.join(' > '));
    assert.ok(c.pilot.account.credits>=before+1200+(pick==='hunt'?500:0),pick+' pays the fee'+(pick==='hunt'?' and Kell’s price':''));
    assert.equal(rangerQualified(c.pilot.account),true,pick+' qualifies');
    // Claim at the Minbar Shipyard through the real service order.
    const minbar=c.region.get('minbar');move(c,c.pilot,'minbar',{portId:'minbar-port'});
    serviceOrder(c.pilot,{id:1,action:'claimRangerCommission'},minbar);
    assert.equal(c.pilot.account.rangerCommissionClaimed,true,c.pilot.account.receipt);
    assert.equal(c.pilot.account.parkedShips.at(-1).loadoutId,rangerFitId);
  }
  // The black ship reaches the gate first (the time limit of either run): failure, no commission.
  for(const [pick,node] of [['hold','hold'],['hunt','rejoin']]){
    const c=world({resolved:['ch3-severed-dreams',CARGO],completed:[CARGO]});
    const {run,visited}=play(c,WATCH,{kell:pick},{timeOut:node});
    assert.equal(run.stage,'failure',node);assert.ok(visited.includes('lost'),visited.join(' > '));assert.equal(rangerQualified(c.pilot.account),false);
  }
});

// ---------- flown checks: from the dock, steering only by the objective marker ----------
const DT=1/30,distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function marker(region,pilot,run){
  const view=missionSystemView(region,pilot,missionDefinitions,{run,raw:true}).active;
  const target=view&&missionNavigationObjective(view);
  if(!target)return null;
  const w=region.get(target.systemId);
  const ship=target.entityId&&w?.traffic.find(s=>s.id===target.entityId&&!s.destroyed&&s.hull>0);
  if(ship)return {systemId:target.systemId,x:ship.x,y:ship.y+80,z:ship.z-300};
  const site=target.siteId&&w?.sites.find(s=>s.id===target.siteId);
  if(site)return {systemId:target.systemId,x:site.x,y:site.y,z:site.z};
  return view.position?{systemId:target.systemId,x:view.position[0],y:view.position[1],z:view.position[2]}:null;
}
// Accepts at Babylon 5, takes the opening scenes, arrives docked at the escort's port (the untimed transit there is not flown), then
// undocks and flies: the bot follows the marker and fights what is near; the fork is answered `pick`. Stops at `stopAt` or the time limit.
function fly(id,{port,ward,pick,fork,stopAt,seconds,jumpTo}){
  const c=world({resolved:id===WATCH?['ch3-severed-dreams',CARGO]:['ch3-severed-dreams'],completed:id===WATCH?[CARGO]:[],loadout:STARTER_LOADOUT});// the ship the storyboard and the combat sweep prove winnable in (the Frazi retrofit loses both fights in these bots: see the status entry)
  assert.ok(accept(c,id),c.state.notice);
  const run=c.state.runs.at(-1),pilot=c.pilot;
  for(let i=0;i<6&&run.definitionSnapshot.nodes[run.node].objective.type!=='escort'&&!['screen'].includes(run.node);i++){
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='dock'){move(c,pilot,node.objective.systemId,{portId:node.objective.portId});advanceMissionSystem(c.region,.05,missionDefinitions);continue;}
    const scene=sceneOf(run.definitionSnapshot,run.node);if(scene?.kind==='landing')move(c,pilot,scene.systemId,{portId:scene.portId});
    assert.ok(choose(c,run,run.definitionSnapshot.nodes[run.node].choices[0].id),c.state.notice);
  }
  assert.equal(pilot.docked,true,'the flight starts docked');assert.equal(pilot.portId,port);
  const driver=createFlightDriver(c.region,missionDefinitions,[pilot]),bot=createBot(),tracker=createExperienceTracker({definitions:missionDefinitions});
  for(const interact of [true,false])driver.step([[pilot,{interact}]]);
  assert.equal(pilot.docked,false,'normal undock');
  const hostileIds=new Set(),hostiles=new Map(),marked=new Map(),events=[];let goal=null,closest=Infinity,wardStartHull=null,wardLow=Infinity,lastNode=null,jumped=false;
  for(let n=0;n<seconds/DT&&run.stage==='active'&&run.node!==stopAt&&pilot.hull>0;n++){
    const w=locate(c.region,pilot.id),node=run.definitionSnapshot.nodes[run.node];
    if(run.node!==lastNode){lastNode=run.node;const ws=findMissionEntities(c.region,run,ward)[0];events.push({node:run.node,t:Math.round(n*DT),pilotHull:Math.round(pilot.hull),ward:ws?Math.round(ws.hull+ws.armor+ws.shield):null});}
    if(node.objective.type==='choice'&&node.choices.some(choice=>choice.id===pick)){assert.ok(choose(c,run,pick),c.state.notice);continue;}
    if(n%6===0){tracker.sample(c.region,6*DT);goal=marker(c.region,pilot,run);
      if(node.objective.type!=='choice')marked.set(run.node,(marked.get(run.node)??true)&&!!goal);}
    const wardShip=findMissionEntities(c.region,run,ward)[0];
    // The normal gate action once the ward holds at the gate (a gate hop goes through with the pilot's jump).
    if(jumpTo&&wardShip?.missionAtGate&&!jumped&&!pilot.jump&&!pilot.gateStage&&w.systemId!==jumpTo&&leafObjectives(node.objective).some(item=>item.type==='escort')){
      jumped=true;driver.step([[pilot,{}]]);requestJump(locate(c.region,pilot.id),pilot.id,{destination:jumpTo});events.push({request:jumpTo,t:Math.round(n*DT),message:pilot.jumpMessage??null});continue;}
    // A run for the gate (The Long Watch): the marker is out at the far system, so the pilot heads for this system's gate and presses jump near it.
    const leg=escapeLeg(node);
    if(leg&&!jumped&&!pilot.jump&&!pilot.gateStage&&w.systemId===leg.systemId&&distance(pilot,w.gate)<1500){
      jumped=true;driver.step([[pilot,{}]]);requestJump(w,pilot.id,{destination:node.objective.systemId});events.push({request:node.objective.systemId,t:Math.round(n*DT),pilotHull:Math.round(pilot.hull),message:pilot.jumpMessage??null});continue;}
    // The gate autopilot owns the controls once staged, as for a player who let go of the stick.
    if(pilot.gateStage||pilot.jump){driver.step([]);continue;}
    if(wardShip){const health=wardShip.hull+wardShip.armor+wardShip.shield;wardStartHull??=wardShip.maxHull+wardShip.maxArmor+wardShip.maxShield;wardLow=Math.min(wardLow,health);}
    for(const ship of w.traffic.filter(s=>s.missionRun===run.id&&s.missionHostile)){
      if(!hostileIds.has(ship.id)){hostileIds.add(ship.id);hostiles.set(ship.id,ship.maxHull+ship.maxArmor+ship.maxShield);}
      // How close the attackers came to what they hunt: the ward, or the pilot when there is none.
      if(botAlive(ship)&&(wardShip||!ward))closest=Math.min(closest,distance(ship,wardShip??pilot));
    }
    const near=w.traffic.filter(s=>s.missionHostile&&botAlive(s)&&distance(pilot,s)<2500);
    // The shared harness's pilot (mission-combat-flight.mjs fly): the same bot, and it holds fire while a friendly ship (the ward) is in the line.
    const friends=friendlyShips(w,pilot),aims=new Map(near.map(s=>[s.id,clearAim(pilot,s,friends)]));
    const steer=goal?.systemId===w.systemId?goal:leg&&w.gate?{x:w.gate.x,y:w.gate.y,z:w.gate.z}:null;
    const cmd=bot.step(pilot,{hostiles:near.map(s=>aims.get(s.id).target),goal:steer,hold:450,dt:DT});
    driver.step([[pilot,aims.get(cmd.target)?.blocked?{...cmd,fire:false,kinetic:false}:cmd]]);
  }
  const wardShip=findMissionEntities(c.region,run,ward)[0];
  events.push({end:run.node,jumpMessage:pilot.jumpMessage??null,gateStage:!!pilot.gateStage,jump:pilot.jump?.phase??null,aliveHostiles:locate(c.region,pilot.id).traffic.filter(s=>s.missionRun===run.id&&s.missionHostile&&botAlive(s)).length,wardDisabled:!!wardShip?.disabled});
  return {run,pilot,node:run.node,history:run.history.map(h=>h.choice).filter(Boolean),wardAlive:!!wardShip&&botAlive(wardShip),
    wardArrived:!!wardShip?.missionArrived,wardLoss:wardStartHull?1-wardLow/wardStartHull:0,closest,
    opposition:{count:hostiles.size,strength:[...hostiles.values()].reduce((a,b)=>a+b,0)},marked,events,experience:tracker.report(),fork};
}

test('flown from the dock, by the marker: Quiet Cargo’s raid engages the ward; The Long Watch’s pursuers engage the pilot, who jumps clear',{timeout:600000},()=>{
  const cargo=fly(CARGO,{port:'luminous_reach-port',ward:'quiet-transport',pick:'refuse',stopAt:'land',seconds:420,jumpTo:'minbar'});
  const watch=fly(WATCH,{port:'teshar_gate-port',ward:null,pick:'hold',stopAt:'jump',seconds:420});
  console.log('ranger arc flown '+JSON.stringify({seed:17,ship:STARTER_LOADOUT,cargo:{node:cargo.node,stage:cargo.run.stage,choices:cargo.history,wardAlive:cargo.wardAlive,wardArrived:cargo.wardArrived,wardLoss:+cargo.wardLoss.toFixed(2),closest:Math.round(cargo.closest),opposition:cargo.opposition,pilotHull:Math.round(cargo.pilot.hull),events:cargo.events},
    experience:[cargo.experience,watch.experience].map(r=>r.map(x=>x.nodes.map(n=>({node:n.node,unmarked:n.unmarked,stall:n.worstStall})))),watch:{node:watch.node,stage:watch.run.stage,choices:watch.history,wardAlive:watch.wardAlive,wardLoss:+watch.wardLoss.toFixed(2),closest:Math.round(watch.closest),opposition:watch.opposition,pilotHull:Math.round(watch.pilot.hull),events:watch.events}}));
  for(const [name,result] of [['Quiet Cargo',cargo],['The Long Watch',watch]]){
    assert.ok(result.history.length>=1,name+' reached its fork in flight');
    // mission-experience: no objective without a navigation target, and the ward never stalls (a marker missing only on the tick a target dies is not a gap).
    for(const report of result.experience)for(const node of report.nodes)assert.ok(!node.unmarked&&node.worstStall<=20,name+'/'+node.node+' '+JSON.stringify(node));
    assert.ok([...result.marked.keys()].length>=2,name+' sampled its flight nodes');
    assert.ok(result.closest<1500,name+': the attackers engaged '+(name==='Quiet Cargo'?'the ward':'the pilot'));
  }
  assert.ok(cargo.wardArrived||cargo.node==='land'||cargo.wardLoss>0,'Quiet Cargo: the ward reached its destination or took the attack');
  assert.ok(cargo.history.includes('refuse')&&watch.history.includes('hold'));
  // The Long Watch has no ward: the pilot ran for the gate under attack, pressed jump, and came out at Sigma Draconis.
  assert.ok(watch.opposition.count>=1,'pursuers were spawned');
  assert.ok(watch.events.some(event=>event.request==='luminous_reach'),'the pilot pressed jump at the Psi Draconis jumpgate');
  assert.equal(watch.node,'jump','the pilot jumped clear: '+JSON.stringify(watch.events.at(-1)));
});
