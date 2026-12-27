// Story scene hold, set-piece fleet battle and cease-fire (engine features, spec "NPC engagement" and mission effects).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {testBrief} from './test-brief.mjs';

export const mission=(enter,objective={type:'wait',seconds:600},extra={})=>({id:'trial',version:1,brief:testBrief,kind:'campaign',title:'A real trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A crew needs help.',stakes:'The actual crew can be lost.',requirements:{},start:'work',rewards:{credits:80},nodes:{work:{title:'Watch',text:'Watch the fleets.',objective,enter,onSuccess:'success',onFailure:'failure',timeout:900,...extra}}});
export function context(definitions){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');Object.assign(lead,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:lead'});
  initializeMissionSystem(region,definitions);
  return {region,world,lead,definitions};
}
export function accept(c){assert.ok(missionOrder(c.region,c.lead,{action:'accept',missionId:c.definitions[0].id},c.definitions));return c.region.missionGraph.runs.at(-1);}
const step=(c,dt=.1)=>{advanceMissionSystem(c.region,dt,c.definitions);tickRegion(c.region,dt);};
const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const fleets=()=>[
  {type:'spawn',group:'fleet',systemId:'epsilon',position:[9000,0,7200],ships:[{hullId:'sharlin',name:'Minbari war cruiser',role:'support',count:2,invulnerable:true,faction:'minbari'}],hostile:false,formation:'line'},
  {type:'spawn',group:'shadow-fleet',systemId:'epsilon',position:[9000,0,9000],ships:[{hullId:'shadow-vessel',name:'Shadow vessel',role:'set-piece',count:2,invulnerable:true,faction:'shadow'}],hostile:false,attackGroup:'fleet',formation:'loose'},
  {type:'spawn',group:'vorlon-fleet',systemId:'epsilon',position:[9000,0,13000],ships:[{hullId:'vorlon-fighter',name:'Vorlon fighter',role:'set-piece',count:3,invulnerable:true,faction:'vorlon'}],hostile:false,attackGroup:'shadow-fleet',formation:'loose'}];
export function watch(c,run,seconds){
  const shadow=findMissionEntities(c.region,run,'shadow-fleet'),vorlon=findMissionEntities(c.region,run,'vorlon-fleet');
  const fleet=findMissionEntities(c.region,run,'fleet');
  const start=sep(shadow[0],vorlon[0]),startFleet=sep(shadow[0],fleet[0]);let closest=start,closestFleet=startFleet,shots=0;const seen=new Set(),firedBy=new Map();
  for(let i=0;i<seconds*10;i++){step(c);closest=Math.min(closest,sep(shadow[0],vorlon[0]));closestFleet=Math.min(closestFleet,sep(shadow[0],fleet[0]));for(const shot of c.world.shots)if(!seen.has(shot.id)){seen.add(shot.id);firedBy.set(shot.ownerId,(firedBy.get(shot.ownerId)??0)+1);}}
  const fired=group=>group.reduce((sum,ship)=>sum+(firedBy.get(ship.id)??0),0);shots=seen.size;
  return {shadow,vorlon,fleet,start,closest,startFleet,closestFleet,shots,fired};
}

test('two invulnerable non-hostile groups with attackGroup on each other close and fire; invulnerability absorbs it',()=>{
  const c=context([mission(fleets())]);const run=accept(c);
  const r=watch(c,run,150);
  assert.ok(r.closest<r.start*.6,'the fleets close on each other ('+Math.round(r.start)+' to '+Math.round(r.closest)+' m)');
  assert.ok(r.fired(r.vorlon)>0,'the Vorlons fire on the Shadows');
  assert.ok(r.fired(r.shadow)>0,'the Shadows fire back');
  assert.ok(r.fired(r.fleet)>0,'the attacked fleet fires back at the Shadows');
  for(const ship of [...r.shadow,...r.vorlon,...r.fleet])assert.ok(!ship.destroyed&&!ship.disabled&&ship.hull===ship.maxHull,ship.name+' takes no damage');
  for(const ship of [...r.shadow,...r.vorlon,...r.fleet])assert.equal(ship.aggressor??null,null,'no ship targets a pilot');
});

test('ceaseFire stops every gun of the named groups and keeps them held; validation needs spawned groups',()=>{
  const stop={type:'ceaseFire',groups:['shadow-fleet','vorlon-fleet','fleet']};
  const def=mission(fleets(),{type:'wait',seconds:600},{events:[{id:'stop',after:40,trigger:{kind:'elapsed'},effects:[stop]}]});
  validateMissionDefinitions([def]);
  const bad=structuredClone(def);bad.nodes.work.events[0].effects[0].groups=['nobody'];
  assert.throws(()=>validateMissionDefinitions([bad]),/ceaseFire of an unknown group/);
  const bad2=structuredClone(def);bad2.nodes.work.events[0].effects[0].groups=[];
  assert.throws(()=>validateMissionDefinitions([bad2]),/ceaseFire/);
  const c=context([def]);const run=accept(c);
  const ships=['fleet','shadow-fleet','vorlon-fleet'].flatMap(group=>findMissionEntities(c.region,run,group));
  const seen=new Set();let late=0;
  for(let i=0;i<1200;i++){
    step(c);
    if(i<450)continue;// the event fires at 40 s; shots already in flight (a few seconds) have landed by 45 s
    for(const shot of c.world.shots)if(!seen.has(shot.id)){seen.add(shot.id);late++;}
  }
  assert.equal(late,0,'no shot is fired after the cease-fire');
  for(const ship of ships){assert.ok(ship.missionCeased&&ship.missionHoldFire,ship.name+' is held');assert.equal(ship.npcTarget??null,null);assert.equal(ship.aggressor??null,null);assert.ok(ship.speed<1,ship.name+' holds position');}
});

// ---- the hold itself, on real content ----
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionSystemView} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {acquirePilotTarget} from './npc-engagement.mjs';
import {reactToAttack} from './flight-traffic.mjs';
import {applySceneHold,sceneHold} from './scene-hold.mjs';

const chapters123=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];
function story(resolved){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,4));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0');const pilot=epsilon.pilots.get('p0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});pilot.account.credits=1000;region.missionOnline.add(pilot.legalId);
  applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'command',grant:true},{kind:'access',stationId:'epsilon',zone:'red',grant:true}]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2261;state.resolved=[...resolved];
  return {region,state,pilot};
}
const place=(c,systemId,position)=>{for(const w of c.region.values())w.pilots.delete(c.pilot.id);c.region.get(systemId).pilots.set(c.pilot.id,c.pilot);Object.assign(c.pilot,{docked:false,portId:null,x:position[0],y:position[1],z:position[2],speed:0});};
const advance=c=>advanceMissionSystem(c.region,.05,missionDefinitions);
// Flies the accepted run to `target` by completing the simple objectives on the way (choices, travel, dock).
function advanceTo(c,run,target){
  for(let i=0;i<60&&run.node!==target;i++){
    const node=run.definitionSnapshot.nodes[run.node],objective=node.objective;
    if(objective.type==='choice'){
      const pick=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.find(a=>a.action==='choose'&&a.enabled);
      assert.ok(pick,'a choice is open at '+run.node);
      assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions));
    }else if(objective.type==='travel')place(c,objective.systemId,objective.position);
    else if(objective.type==='dock'){const site=c.region.get(objective.systemId).sites.find(s=>s.id===objective.portId);for(const w of c.region.values())w.pilots.delete(c.pilot.id);c.region.get(objective.systemId).pilots.set(c.pilot.id,c.pilot);Object.assign(c.pilot,{docked:true,portId:objective.portId,x:site.x,y:site.y,z:site.z});}
    else assert.fail('cannot pass '+run.node+' ('+objective.type+')');
    advance(c);
  }
  assert.equal(run.node,target);
}
const outlaw=(world,pilot)=>({id:'outlaw-test',kind:'raider',hullId:'frazi',name:'Smuggler',faction:'outlaw',x:pilot.x+900,y:pilot.y,z:pilot.z,hull:100,maxHull:100,alertSeconds:0});

test('4.1 at Kar’Desh preserves ambient acquisition, ongoing fights and retaliation while shielding the probe',()=>{
  const free=story(chapters123);place(free,'kar_desh_belt',[0,0,0]);
  assert.equal(acquirePilotTarget(free.region.get('kar_desh_belt'),outlaw(null,free.pilot),1500)?.id,'p0','without a run the outlaw acquires the pilot');
  const c=story(chapters123);
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch4-apotheosis',offerRevision:c.state.worldRevision},missionDefinitions),c.state.notice);
  const run=c.state.runs.at(-1);advanceTo(c,run,'belt');place(c,'kar_desh_belt',[3000,0,3000]);advance(c);
  const world=c.region.get('kar_desh_belt');assert.ok(world.pilots.has('p0'));
  assert.ok(!sceneHold(world)?.pilots.has('p0'),'the scene hold leaves the pilot exposed');
  const ship=outlaw(world,c.pilot);
  assert.equal(acquirePilotTarget(world,ship,1500),c.pilot);
  world.traffic.push(ship);applySceneHold(world);
  assert.equal(ship.aggressor,'p0');assert.ok(ship.alertSeconds>0);
  const ally={...outlaw(world,c.pilot),id:'ally',kind:'patrol',faction:'narn'};
  const patrol={...ally,id:'patrol',hullId:'sentri',faction:'centauri'};
  world.traffic.push(ally,patrol);
  reactToAttack(world,ally,c.pilot,1);
  assert.ok(!ally.aggressor,'a stray hit is still forgiven by the mission side');
  reactToAttack(world,patrol,c.pilot,50);
  applySceneHold(world);
  assert.equal(patrol.aggressor,'p0');assert.ok(patrol.alertSeconds>0);
  // A mission ship of the run is left alone too, except by a mission side's deliberate helper (assistTarget).
  const mine=[...Object.values(run.groups)].flatMap(record=>record.ids)[0];assert.ok(mine,'the run has ships here');
  Object.assign(ship,{npcTarget:mine});applySceneHold(world);assert.equal(ship.npcTarget,null,'ambient ship drops a mission ship');
  Object.assign(ship,{npcTarget:mine,assistTarget:mine});applySceneHold(world);assert.equal(ship.npcTarget,mine,'mission-side help keeps its target');
  // A generated contract keeps its danger.
  run.definitionSnapshot.kind='contract';advance(c);
  assert.equal(sceneHold(world),undefined,'a contract run holds nothing');
  assert.equal(acquirePilotTarget(world,outlaw(world,c.pilot),1500)?.id,'p0');
});

test('The Long Night holds only the live registry decision, from the transition tick until the pilot answers',()=>{
  const c=story([...chapters123,'ch4-apotheosis']);
  // The offer is made in the Copper Exchange bar, so the pilot is docked there.
  const port=c.region.get('copper_exchange').sites.find(s=>s.id==='copper_exchange-port');
  for(const w of c.region.values())w.pilots.delete(c.pilot.id);c.region.get('copper_exchange').pilots.set(c.pilot.id,c.pilot);Object.assign(c.pilot,{docked:true,portId:'copper_exchange-port',x:port.x,y:port.y,z:port.z});
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch4-long-night',offerRevision:c.state.worldRevision},missionDefinitions),c.state.notice);
  // As a run stored before the talk moved to the anchorage has it: the choice comes up in flight, beside Pale Coin.
  const run=c.state.runs.at(-1);run.definitionSnapshot=structuredClone(run.definitionSnapshot);delete run.definitionSnapshot.nodes.registry.at;advanceTo(c,run,'picketWatched');
  place(c,'kar_desh_belt',[3000,0,3000]);advance(c);
  const belt=c.region.get('kar_desh_belt');
  assert.equal(sceneHold(belt),undefined,'a system neither node stages holds nothing');
  place(c,'narn',[3000,0,3000]);advance(c);
  const narn=c.region.get('narn');
  assert.equal(acquirePilotTarget(narn,outlaw(narn,c.pilot),1500),c.pilot,'open to attack when approaching the picket');
  // Reach the boarding leg through rising so Pale Coin exists to hail us at timeout.
  run.node='rising';run.history.push({node:run.node,at:c.state.clock});run.elapsed=run.definitionSnapshot.nodes.rising.objective.seconds;
  advance(c);
  assert.equal(run.node,'stranded');
  assert.ok(findMissionEntities(c.region,run,'shuttle')[0]?.disabled);
  run.elapsed=run.definitionSnapshot.nodes.stranded.timeout;
  advance(c);
  assert.equal(run.node,'registry');
  assert.ok(sceneHold(narn)?.pilots.has('p0'));
  assert.equal(acquirePilotTarget(narn,outlaw(narn,c.pilot),1500),null);
  const ship={...outlaw(narn,c.pilot),aggressor:'p0',alertSeconds:12};narn.traffic.push(ship);
  applySceneHold(narn);
  assert.equal(ship.aggressor,null);assert.equal(ship.alertSeconds,0);
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'council'},missionDefinitions),c.state.notice);
  advance(c);
  assert.equal(run.node,'council');
  assert.equal(acquirePilotTarget(narn,ship,1500),c.pilot,'no carry-over into the flight to the council');
});

test('a mission run staged in another system holds nothing here; a missing pilot holds nothing',()=>{
  const c=story(chapters123);
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch4-apotheosis',offerRevision:c.state.worldRevision},missionDefinitions));
  const run=c.state.runs.at(-1);advanceTo(c,run,'belt');place(c,'kar_desh_belt',[3000,0,3000]);advance(c);
  place(c,'epsilon',[8000,0,8000]);advance(c);
  assert.equal(sceneHold(c.region.get('kar_desh_belt')),undefined);
  assert.equal(sceneHold(c.region.get('epsilon')),undefined,'Kar’Desh is where the node is staged, not Babylon 5');
});

// side-endgame is retired (never offered again; stored runs finish), so the run is started from a catalog that still offers it, the way a run stored before the retirement exists.
const storedEndgame=missionDefinitions.map(d=>d.id==='side-endgame'?{...d,retired:undefined}:d);
test('side-endgame at Meridian Spur: the local patrol leaves the scene’s ships alone; a mission side’s helper keeps its target',()=>{
  const c=story([...chapters123,'ch4-apotheosis','ch4-long-night','ch4-into-the-fire']);
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'side-endgame',offerRevision:c.state.worldRevision},storedEndgame),c.state.notice);
  const run=c.state.runs.at(-1);advanceTo(c,run,'records');place(c,'meridian_spur',[1200,0,2400]);advance(c);
  const world=c.region.get('meridian_spur'),ids=Object.values(run.groups).flatMap(record=>record.ids);assert.ok(ids.length>0);
  assert.ok(sceneHold(world)?.ships.has(ids[0]));
  const patrol={id:'patrol-meridian_spur-0-1',kind:'patrol',hullId:'sentri',faction:'earth',x:900,y:0,z:2400,hull:100,maxHull:100,npcTarget:ids[0],aggressor:'p0',alertSeconds:9};
  world.traffic.push(patrol);applySceneHold(world);
  assert.equal(patrol.npcTarget,null);assert.equal(patrol.aggressor,'p0');assert.ok(patrol.alertSeconds>0);
  Object.assign(patrol,{npcTarget:ids[0],assistTarget:ids[0]});applySceneHold(world);
  assert.equal(patrol.npcTarget,ids[0],'assistMissionSide help is deliberate and stays');
});
