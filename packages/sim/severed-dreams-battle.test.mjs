// 3.1 Severed Dreams, the battle as designed (owner playtest 2026-12-06): focused tests that step only a few sim seconds, plus a static storyboard from the definition.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {gateLocal} from './gate-frame.mjs';
import {bayPoint} from './carrier-deck.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities,applyMissionEffect} from './mission-scenarios.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {stationBodies} from './station-bodies.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {arrivalWaiting} from './mission-gate-queue.mjs';
import {hullBound,hullDistance} from './compound-sweep.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {applyHit,strikeNpcResponse} from './combat-strike.mjs';
import {gridBonusCredits} from './mission-defense.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
// `call`: how many seconds the radio call before the battle takes, instead of the time its lines need.
function rig(seed=3,call){
  const region=createRegion();seedSimRandom(region,seed);attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const home=region.get('epsilon');addPilot(home,'p0','Pilot');const p=home.pilots.get('p0');p.legalId='seat-0';Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110});p.account.credits=1000;region.missionOnline.add(p.legalId);
  applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2260;state.resolved=['ch2-twilight'];
  assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch3-severed-dreams',offerRevision:state.worldRevision},missionDefinitions));
  const run=state.runs.at(-1);
  // transfer > cover > cutter (destroy) > secession > secede
  for(let i=0;i<40&&run.node!=='secede';i++){
    const node=run.definitionSnapshot.nodes[run.node],o=node.objective;
    if(o.type==='choice'){
      if(node.at)Object.assign(p,{docked:true,portId:node.at.portId});
      const options=missionSystemView(region,p,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=options.find(a=>a.choiceId==='destroy')??options[0];
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions));
    }else if(o.type==='wait'){
      Object.assign(p,{docked:false,portId:null,x:-120,y:40,z:200});
      if(call)node.objective={type:'wait',seconds:call};
      for(let t=0;t<40&&run.definitionSnapshot.nodes[run.node]===node;t+=.1)advanceMissionSystem(region,.1,missionDefinitions);
    }else{
      if(o.type==='travel')Object.assign(p,{docked:false,portId:null,x:o.position[0],y:o.position[1],z:o.position[2]});
      for(const s of ['vigil-cutter'])for(const ship of findMissionEntities(region,run,s)){ship.hull=0;ship.destroyed=true;}
      advanceMissionSystem(region,.05,missionDefinitions);
    }
  }
  assert.equal(run.node,'secede');
  Object.assign(p,{docked:false,portId:null,x:-120,y:40,z:200,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,home,driver:createFlightDriver(region,missionDefinitions,[p],{dt:1/30})};
}

const SD=missionDefinitions.find(d=>d.id==='ch3-severed-dreams');
const battle=SD.nodes.secede;
const sdEvent=id=>battle.events.find(event=>event.id===id);
const waves=[battle.enter,sdEvent('second-launch').effects,sdEvent('third-wave').effects];
const capitalGroups=waves.flat().filter(e=>e.type==='spawn'&&e.hostile&&e.ships[0].hullId==='omega').map(e=>e.group);
const wings=waves.flat().filter(e=>e.carrierGroup);
const impactsOf=(home,id)=>(home.impacts??[]).filter(impact=>impact.ownerId===id);
const pool=ship=>ship.hull+ship.armor+ship.shield;
const hit=(ctx,ship,pilot,damage)=>applyHit(ship,{...fleetWeapons.sharlinNeutron,damage},0,null,{world:ctx.home,attackerId:pilot.id});
const grid=(ctx,pilot=ctx.p)=>missionSystemView(ctx.region,pilot,missionDefinitions).active.objectives[0].grid;
const contribution=ctx=>battle.objective.groups.reduce((n,id)=>n+(ctx.run.defenseDamage?.[id]?.total??0),0);
const tick=(ctx,seconds)=>{for(let i=0;i<seconds*10;i++)advanceMissionSystem(ctx.region,.1,missionDefinitions);};
function beginCombat(ctx){
  for(let i=0;i<400&&ctx.run.clockStart===undefined;i++)tick(ctx,.1);
  assert.equal(ctx.run.clockStart,ctx.run.eventTimes['secede:grid-opens']);
  assert.ok(ctx.run.clockStart>0);
}

test('Babylon 5 calls available ships to protect its defense grid with an optional combat bonus',()=>{
  const ctx=rig(),{region,run,p}=ctx;
  tick(ctx,1);
  const view=missionSystemView(region,p,missionDefinitions).active;
  assert.equal(view.objectiveType,'defend');assert.deepEqual(view.objectives[0].position,battle.objective.position);
  assert.match(view.objectives[0].line,/defense grid/i);
  assert.equal(view.objectives[0].showProgressOnHud,true);
  assert.equal(grid(ctx).percent,100);
  assert.equal(view.timeLeft,undefined);
  assert.equal(grid(ctx).bonusEarned,false);
  assert.match(run.hailEvents.find(hail=>hail.id.endsWith(':all-ships')).text,/all available ships.*defense line/i);
  const ward=findMissionEntities(region,run,'open-hand')[0];
  assert.equal(ward.missionRoute.independent,true,'the carrier leaves without the player following');
});

test('the ultimatum waits for the gate, protects the staged ship and keeps its fighters aboard until weapons free',()=>{
  const ctx=rig(),{region,p,run,home}=ctx;
  const [lead]=findMissionEntities(region,run,'ef-destroyer');
  home.fleetGateBlocked=true;
  tick(ctx,4);
  assert.equal(run.eventTimes['secede:destroyer'],undefined);
  home.fleetGateBlocked=false;
  tick(ctx,12);
  assert.ok(run.eventTimes['secede:destroyer']>=4);
  assert.ok(!lead.inTransit&&lead.missionHold&&!lead.missionHostile);
  const health=pool(lead);
  hit(ctx,lead,p,100);
  assert.equal(pool(lead),health);
  assert.equal(findMissionEntities(region,run,'ef-furies').length,0);
  assert.equal(missionSystemView(region,p,missionDefinitions).active.timeLeft,undefined);
  beginCombat(ctx);
  const lines=['destroyer','illegal-orders','stand-down','refusal'];
  assert.ok(run.clockStart-run.eventTimes['secede:destroyer']>=lines.reduce((sum,id)=>sum+sdEvent(id).beat.seconds,0));
  for(const id of lines)assert.ok(run.hailEvents.find(h=>h.id.endsWith(':event:'+id)&&h.logOnly));
  assert.ok(run.hailEvents.find(h=>h.id.endsWith(':event:weapons-free')&&!h.logOnly),'the pilot has his view back by then');
  assert.ok(lead.missionHostile&&!lead.missionHold&&!lead.invulnerable&&!lead.boardable);
  assert.equal(missionSystemView(region,p,missionDefinitions).active.timeLeft,sdEvent('jump-points').after);
  tick(ctx,3);
  assert.equal(findMissionEntities(region,run,'ef-furies').length,2);
});

test('the lead Omega flies to a firing post, shells Babylon 5 and takes fire from its grid',()=>{
  const {region,run,p,home,driver}=rig();
  const [omega]=findMissionEntities(region,run,'ef-destroyer');
  const station=home.sites.find(site=>site.id==='station');
  const range=trafficWeapon(omega).range;
  assert.ok(omega.inTransit&&omega.missionGateIncoming&&!omega.missionVortex);
  // Outside the interceptor's reach, the main gun falls back to bombardment.
  Object.assign(p,{x:12000,y:6000,z:10000});
  let fastest=0,directHits=0,gridHits=0;
  const serial=new Set();
  for(let frame=0;frame<30*44;frame++){
    driver.step([[p,{}]]);
    fastest=Math.max(fastest,omega.speed??0);
    for(const impact of home.impacts??[]){
      if(serial.has(impact.id))continue;
      serial.add(impact.id);
      if(impact.ownerId===omega.id&&String(impact.targetId).startsWith('station'))directHits++;
      if(impact.targetId===omega.id&&impact.ownerId!==p.id)gridHits++;
    }
  }
  assert.ok(fastest>20&&omega.missionAnchored,'it left the gate and reached its post');
  assert.ok(dist(omega,station)<range);
  assert.ok(directHits>0&&gridHits>0,'both sides exchanged fire');
});

test('interceptors shoot at the pilot while siege destroyers hit the grid and idle fire credit stops short of the bonus',()=>{
  const ctx=rig(),{region,run,p,home}=ctx;
  const [x,y,z]=battle.objective.position;
  // Hold the pilot at the marker through all waves without firing back.
  region.measureFocus=true;
  Object.assign(p,{x,y,z,shield:1e7,maxShield:1e7});
  beginCombat(ctx);
  const fire=new Map(),siege=new Set();
  const ships=[];
  for(let frame=0;frame<30*battle.timeout&&!run.eventTimes['secede:jump-points'];frame++){
    ctx.driver.step([[p,{}]]);
    for(const ship of home.traffic)if(ship.missionRun===run.id&&ship.hullId==='omega'&&ship.missionGroup!=='churchill'&&!ships.includes(ship))ships.push(ship);
    for(const impact of home.impacts??[])if(String(impact.targetId).startsWith('station'))siege.add(impact.ownerId);
    for(const shot of home.shots){
      if(shot.npcTrafficVictim!==p.id)continue;
      if(!fire.has(shot.ownerId))fire.set(shot.ownerId,new Set());
      fire.get(shot.ownerId).add(shot.weaponId);
    }
  }
  assert.equal(ships.length,6);
  for(const [launch,arrival,reply] of [['second-launch','second-wave','siege-warning'],['third-wave','third-arrival','three-more']]){
    const times=run.eventTimes;
    assert.ok(times['secede:'+arrival]>=times['secede:'+launch]);
    assert.ok(times['secede:'+reply]>=times['secede:'+arrival]+3);assert.ok(!sdEvent(arrival).beat,'no shot in the middle of the fight');
  }
  assert.ok(ships.every(s=>s.captainTier!=='champion'),'no destroyer is tougher than the others');
  assert.ok(ships.filter(s=>siege.has(s.id)).length>=2,'siege destroyers hit the station; the Roanoke may be rammed before she does');
  for(const ship of ships){
    if(ship.missionGroup==='ef-pair-b')continue;// the Churchill reaches her as she takes up her post
    if(ship.missionPost)continue;// the last of the third wave can still be on her way when the relief comes
    if(ship.name.includes('siege')){
      assert.ok(siege.has(ship.id),ship.id+' hit the station');
      continue;
    }
    assert.ok(fire.get(ship.id)?.size,ship.id+' directed its guns at the pilot: '+JSON.stringify([...fire].map(([id,set])=>[id,...set])));
  }
  assert.equal(contribution(ctx),battle.objective.grid.drawFireCap);
assert.equal(grid(ctx).percent,0,'drawing fire alone leaves the siege destroyers free to bombard');
  assert.equal(grid(ctx).bonusEarned,false);
});

test('a pilot can put an attacking Omega down with weapons and cannot damage Delenn’s fleet',()=>{
  const ctx=rig(),{region,run,p,driver}=ctx;
  const [omega]=findMissionEntities(region,run,'ef-destroyer');
  beginCombat(ctx);
  assert.equal(omega.canDisable,false,'its hull can run all the way to destruction');
  const before=pool(omega);
  hit(ctx,omega,p,80);
  assert.ok(pool(omega)<before,'pilot damage penetrates');
  // Set up a finishing pass against the actual ship spawned by this mission.
  Object.assign(omega,{shield:0,armor:0,hull:1,missionPost:null,missionAnchored:true,vx:0,vy:0,vz:0});
  Object.assign(p,{x:omega.x,y:omega.y,z:omega.z-440,yaw:0,pitch:0,vx:0,vy:0,vz:0});
  for(let i=0;i<30*3&&!omega.destroyed;i++)driver.step([[p,{fire:true}]]);
  assert.equal(omega.destroyed,true,'a live player shot destroyed the Omega');
  assert.ok(impactsOf(ctx.home,p.id).some(impact=>impact.targetId===omega.id));
  for(const [index,effect] of sdEvent('jump-points').effects.filter(effect=>effect.type==='spawn').entries()){
    applyMissionEffect(region,ctx.state,run,effect,run.id+':minbari-test:'+index);
    const [ship]=findMissionEntities(region,run,effect.group);
    const health=pool(ship);
    hit(ctx,ship,p,100000);
    assert.equal(pool(ship),health,ship.name+' stays protected');
  }
});

test('attackers nobody troubles hit the grid harder, until the crew has done its share',()=>{
  const loss=worked=>{
    const {run,item,impact}=gridTrial();
    item.grid.unopposed=2;
    if(worked)(run.defenseDamage??={})[item.groups[0]]={total:item.minDamage};
    impact(.1);
    return run.defenseDamage[item.groups[0]].gridLoss;
  };
  const worked=loss(true);
  assert.ok(worked>0);assert.ok(Math.abs(loss(false)-2*worked)<1e-6);
});
test('two co-op pilots can share the defense; idle crews see Delenn and fail the defense assignment',()=>{
  for(const active of [false,true]){
    const ctx=rig(),{region,run,p,home}=ctx;
    addPilot(home,'wing','Wing');
    const wing=home.pilots.get('wing');wing.legalId='seat-1';region.missionOnline.add(wing.legalId);
    assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
    const [x,y,z]=battle.objective.position;
    for(const pilot of [p,wing])Object.assign(pilot,{x,y,z,docked:false,portId:null});
    const [target]=findMissionEntities(region,run,'ef-destroyer');
    const [ally]=findMissionEntities(region,run,'b5-wing');
    beginCombat(ctx);
    tick(ctx,5);
    assert.ok(!target.inTransit);
    hit(ctx,target,ally,50);// a bigger gift would sink her early and spare the grid
    assert.equal(contribution(ctx),0,'supporting NPC fire cannot qualify');
    if(active){
      p.x=x+battle.objective.radius+1;
      hit(ctx,target,p,50);
      p.x=x;
      assert.equal(contribution(ctx),0,'shots outside the defense area cannot qualify');
      hit(ctx,target,p,35);
      const one=contribution(ctx);
      assert.ok(one>0&&!grid(ctx).bonusEarned);
      assert.ok(missionOrder(region,p,{action:'leave',runId:run.id,runRevision:run.revision},missionDefinitions));
      assert.equal(contribution(ctx),one,'damage already flown for the wing stays credited when its pilot leaves');
      hit(ctx,target,p,100);
      assert.equal(contribution(ctx),one,'new hits from an unenrolled pilot do not qualify');
      assert.ok(missionOrder(region,p,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
      tick(ctx,48);
      const [second]=findMissionEntities(region,run,'ef-pair');
      assert.ok(!second.inTransit);
      hit(ctx,second,wing,35);
      assert.ok(grid(ctx,wing).bonusEarned);
    }else{
      for(const pilot of [p,wing])Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:0});
      region.measureFocus=true;
      for(let frame=0;frame<30*112&&run.elapsed-run.clockStart<111&&run.node==='secede';frame++)ctx.driver.step([[p,{}],[wing,{}]]);
      assert.equal(grid(ctx).percent,0);
    }
    for(let second=0;second<=battle.timeout&&run.node==='secede';second++)tick(ctx,1);
    assert.ok(run.groups['minbari-fleet'],'Delenn arrived regardless of crew participation');
    assert.ok(run.receipts.some(id=>id.endsWith(':event:withdraw')),'Earthforce withdrew in either outcome');
    if(active)assert.equal(run.node,'after');
    else {
      assert.equal(run.node,'defenseFailed');
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'report'},missionDefinitions));
      assert.equal(run.stage,'failure');
      assert.equal(run.rewardCredits,0);
      assert.match(run.epilogue,/Delenn’s fleet secured Babylon 5/);
    }
  }
});

test('shooting out a siege destroyer’s turrets turns the station’s whole grid on it, and only before relief',()=>{
  const ctx=rig(),{region,run,home}=ctx;beginCombat(ctx);
  for(let i=0;i<900&&!run.eventTimes['secede:third-arrival'];i++)tick(ctx,.1);
  assert.ok(!run.eventTimes['secede:ivanova-hit'],'Ivanova still flies when the last wave comes in');
  const siege=findMissionEntities(region,run,'ef-line-b')[0];
  assert.ok(siege);assert.notEqual(run.stationFire?.group,'ef-line-b');
  siege.partWear={turrets:.9};tick(ctx,.2);
  assert.notEqual(run.stationFire?.group,'ef-line-b','a worn turret still screens the ship');
  siege.partWear.turrets=1;tick(ctx,.2);
  assert.equal(run.stationFire.group,'ef-line-b');
  assert.ok(run.hailEvents.some(hail=>hail.id.endsWith(':ef-line-b-exposed')&&/Corwin/.test(hail.speaker)),'C&C tells the crew why the grid moved');
  const before=pool(siege);
  for(let i=0;i<900&&pool(siege)>=before;i++)ctx.driver.step([[ctx.p,{}]]);
  assert.ok(pool(siege)<before,'the grid hits the exposed ship');
  const late=rig();beginCombat(late);
  for(let i=0;i<1500&&!late.run.eventTimes['secede:jump-points'];i++)tick(late,.1);
  for(const ship of findMissionEntities(late.region,late.run,'ef-line-b'))ship.partWear={turrets:1};
  tick(late,.5);assert.equal(late.run.stationFire,undefined,'nobody fires once the Minbari have arrived');
});

const spoken=(run,id)=>run.hailEvents.find(hail=>hail.id.endsWith(':event:'+id));
// Runs to a time on the battle clock.
const until=(ctx,seconds)=>{for(let i=0;i<4000&&ctx.run.elapsed-ctx.run.clockStart<seconds;i++)ctx.driver.step([[ctx.p,{}]]);};
function park(ctx){
  const [x,y,z]=battle.objective.position;
  ctx.region.measureFocus=true;
  Object.assign(ctx.p,{x,y:y+1500,z,shield:1e7,maxShield:1e7});
  beginCombat(ctx);
}
test('Open Hand is safe behind the planet before the battle can reach her, and says so',()=>{
  const ctx=rig(),{region,run}=ctx;park(ctx);until(ctx,6);
  assert.ok(Object.values(run.groups['open-hand'].outcomes).some(ship=>ship.departed));
  assert.ok(!findMissionEntities(region,run,'open-hand').some(ship=>!ship.destroyed));
  assert.match(spoken(run,'ward-clear').text,/We’re safe/);
});
test('the Churchill joins the line, is gutted, and takes the Roanoke with her before the last wave',()=>{
  const ctx=rig(),{region,run}=ctx;park(ctx);
  until(ctx,14);
  const [churchill]=findMissionEntities(region,run,'churchill');
  assert.ok(!churchill.missionHostile&&churchill.missionAnchored&&!churchill.missionVortex,'she stands on the line');
  assert.match(spoken(run,'churchill-joins').text,/we’re staying/);
  until(ctx,58);
  assert.ok(churchill.battleDamage>0&&!churchill.disabled&&!churchill.crippled,'burning, with her helm still answering');
  assert.ok(churchill.missionCeased,'her guns are gone');
  const [roanoke]=findMissionEntities(region,run,'ef-pair-b');
  assert.equal(roanoke.name,'EAS Roanoke');
  const start=dist(churchill,roanoke);
  until(ctx,66.5);
  assert.ok(dist(churchill,roanoke)<start);
  until(ctx,74);
  const at=id=>run.eventTimes['secede:'+id];
  assert.ok(churchill.destroyed&&roanoke.destroyed);
  assert.ok(at('churchill-runs')<at('churchill-rams')&&at('churchill-rams')<at('churchill-runs')+sdEvent('churchill-runs').beat.seconds,'the pilot is watching when they meet');
  assert.match(spoken(run,'churchill-gone').text,/rammed the Roanoke/);
  assert.ok(!at('churchill-lost')&&!at('third-wave'),'over before three more arrive');
  until(ctx,86);
  assert.match(spoken(run,'three-more').speaker,/Corwin/);
  assert.ok(!at('ivanova-hit'),'her call waits until the count of three more is over');
  until(ctx,97);
  assert.ok(at('ivanova-hit')<at('ivanova-ejects')&&!at('we-hold'),'she is hit and out before Sheridan calls the ships together');
  assert.equal(run.kills?.length??0,0);
});
test('the Churchill waits for a Roanoke that a crowded gate has kept, and is lost alone when she never comes',()=>{
  for(const free of [70,Infinity]){
    const ctx=rig(),{region,run}=ctx;park(ctx);until(ctx,40);
    // Kept waiting: her turn at the gate does not come.
    const keep=seconds=>{while(run.elapsed-run.clockStart<seconds){for(const ship of findMissionEntities(region,run,'ef-pair-b'))if(ship.missionGateIncoming)ship.missionGateIncoming={phase:'waiting',elapsed:0};ctx.driver.step([[ctx.p,{}]]);}};
    keep(free<Infinity?free:93);
    const at=id=>run.eventTimes['secede:'+id];assert.ok(!at('churchill-stays'),'there is nobody to ram yet');
    until(ctx,free<Infinity?102:98);
    if(free<Infinity)assert.ok(at('churchill-rams')&&!at('churchill-lost'),'she still takes the Roanoke with her');
    else{assert.ok(at('churchill-lost')&&!at('churchill-rams'));assert.match(spoken(run,'churchill-gone-alone').text,/off my board/);}
  }
});
test('ships on their own business wait while a mission’s ship is waiting for the gate',()=>{
  const ship={missionGateIncoming:{phase:'waiting'},hull:10};
  assert.equal(arrivalWaiting({traffic:[ship]}),true);
  assert.equal(arrivalWaiting({traffic:[{...ship,destroyed:true},{hull:10}]}),false);
});
test('nobody speaks over Corwin while he tells the ships that the Churchill is gone',t=>{
  const ctx=rig(),{run}=ctx;park(ctx);until(ctx,84);
  const at=id=>run.eventTimes['secede:'+id];
  t.diagnostic('blow '+(at('churchill-rams')-run.clockStart).toFixed(1)+' s, his line '+(at('third-arrival')-at('churchill-gone')).toFixed(1)+' s');
  assert.ok(at('churchill-gone')>at('churchill-rams'));
  assert.ok(at('third-arrival')-at('churchill-gone')>=5,'time to read it');
});
test('the Churchill makes her run when a pilot who was shot down is back in flight, and does not wait for ever',()=>{
  for(const back of [67,Infinity]){
    const ctx=rig(),{region,run,p}=ctx;park(ctx);until(ctx,60);
    Object.assign(p,{docked:true,portId:'station'});
    const [churchill]=findMissionEntities(region,run,'churchill'),at=id=>run.eventTimes['secede:'+id];
    until(ctx,Math.min(back-1,75));assert.ok(!churchill.destroyed&&!at('churchill-stays'),'she holds on');
    if(back<Infinity){const [x,y,z]=battle.objective.position;Object.assign(p,{docked:false,portId:null,x,y:y+1500,z});}
    until(ctx,107);
    assert.ok(churchill.destroyed,'she is gone before the relief comes');
    // Nobody comes: Babylon 5 may have sunk the Roanoke by then, and the Churchill is lost where she stands.
    if(back<Infinity)assert.ok(at('churchill-rams')>at('churchill-runs')&&at('churchill-stays')-run.clockStart<73);
  }
});
test('turrets shot out before the station answers keep the station’s fire on that ship',()=>{
  const ctx=rig(),{region,run}=ctx;park(ctx);until(ctx,48);
  findMissionEntities(region,run,'ef-pair')[0].partWear={turrets:1};until(ctx,58);
  assert.ok(run.eventTimes['secede:ef-pair-exposed']);assert.equal(run.stationFire.group,'ef-pair');
});
test('turrets shot out just before the relief comes turn the station’s fire without a line that Corwin would have to break off',()=>{
  for(const [second,line] of [[92,true],[104,false]]){
    const ctx=rig(),{region,run}=ctx;park(ctx);until(ctx,second);
    findMissionEntities(region,run,'ef-line-b')[0].partWear={turrets:1};until(ctx,second+2);
    assert.equal(run.stationFire.group,'ef-line-b');assert.equal(!!spoken(run,'ef-line-b-exposed'),line);
  }
});
test('a pilot who comes in close does not stop the Churchill reaching the Roanoke',()=>{
  // The Roanoke turns to face a pilot who is near her, so the two hulls meet bow to bow, far outside the authored distance.
  for(const [along,side] of [[200,0],[40,110],[-250,0]]){
    const ctx=rig(),{region,run,p}=ctx;park(ctx);until(ctx,62);
    const [churchill]=findMissionEntities(region,run,'churchill'),[roanoke]=findMissionEntities(region,run,'ef-pair-b');
    const gap=dist(churchill,roanoke),[x,y,z]=['x','y','z'].map(k=>(roanoke[k]-churchill[k])/gap);
    Object.assign(p,{x:churchill.x+x*along+z*side,y:churchill.y+y*along,z:churchill.z+z*along-x*side,vx:0,vy:0,vz:0,speed:0});
    until(ctx,74);
    assert.ok(churchill.destroyed&&roanoke.destroyed,'the pilot at '+along+','+side);
    assert.match(spoken(run,'churchill-gone').text,/rammed the Roanoke/);
  }
});
test('with the Roanoke already sunk, or her own engines gone, the Churchill is lost where she stands',()=>{
  for(const group of ['ef-pair-b','churchill']){
    const ctx=rig(),{region,run}=ctx;park(ctx);until(ctx,61);
    const [victim]=findMissionEntities(region,run,group),[churchill]=findMissionEntities(region,run,'churchill');
    if(group==='churchill')hit(ctx,victim,{id:'nobody'},1e6);else Object.assign(victim,{hull:0,destroyed:true});
    if(group==='churchill')assert.ok(victim.disabled&&!victim.destroyed,'the battle alone cannot sink her');
    until(ctx,74);
    assert.ok(churchill.destroyed);
    const last=spoken(run,'churchill-gone-alone');
    assert.ok(last&&!spoken(run,'churchill-gone'));assert.doesNotMatch(last.text,/Roanoke/);
    if(group==='churchill')assert.ok(!findMissionEntities(region,run,'ef-pair-b')[0].destroyed);
  }
});

test('Delenn and the Earth captain stay on one shot through the complete exchange before withdrawal',()=>{
  const ctx=rig(),{run}=ctx;
  beginCombat(ctx);
  tick(ctx,111);
  assert.ok(!run.bombard&&!run.stationFire,'both station orders fall silent at stand-down');
  tick(ctx,32);
  const sequence=['relief-read','more-earthforce','minbari','delenn','earth-reply','black-star','somewhere-else','withdraw'];
  for(let i=1;i<sequence.length;i++){
    const previous=sdEvent(sequence[i-1]),next=sdEvent(sequence[i]);
    assert.equal(previous.beat.focus,'minbari-fleet');
    assert.ok(previous.beat.line&&!previous.hail);assert.deepEqual([previous.beat.position,previous.beat.radius,previous.beat.from],[sdEvent('relief-read').beat.position,sdEvent('relief-read').beat.radius,sdEvent('relief-read').beat.from],'one picture');
    assert.equal(next.following,previous.id);
    assert.ok(next.afterBeat&&next.after===0);
    const elapsed=run.eventTimes['secede:'+next.id]-run.eventTimes['secede:'+previous.id];
    assert.ok(elapsed>=previous.beat.seconds&&elapsed<previous.beat.seconds+.11,'the complete line plays once before '+next.id);
  }
  assert.equal(sdEvent('black-star').beat.line.text,'Only one Earth captain faced our fleet and lived to tell of it. His name is John Sheridan.');
  assert.match(sdEvent('somewhere-else').beat.line.text,/He is behind me/);
  assert.equal(JSON.stringify(SD).split('He is behind me').length,2);
});

test('Earthforce shares clear departure lanes while Babylon 5 recovers its fighters at the berth',()=>{
  let parallel=false;
  // Whether two of them reach the gate together depends on the second at which the battle began.
  for(const call of [undefined,18]){
    const ctx=rig(3,call),{region,run,home,driver}=ctx;
    // Stage a full surviving fleet, then run the regional clock with actual
    // collision response and gate traffic from the end of Delenn's line.
    region.measureFocus=true;
    for(let i=0;i<30*battle.timeout&&!run.eventTimes['secede:withdraw'];i++){
      run.stationFire=null;
      advanceMissionSystem(region,1/30,missionDefinitions);
    }
    const earth=battle.objective.groups.flatMap(group=>findMissionEntities(region,run,group));
    const capitals=earth.filter(ship=>ship.hullId==='omega');
    const locals=findMissionEntities(region,run,'b5-wing'),berth=home.sites.find(site=>site.id==='station');
    assert.equal(capitals.length,5,'the Churchill took the Roanoke');
    assert.equal(locals.length,3);
    for(let frame=0;frame<30*100;frame++){
      driver.step();
      const crossing=capitals.filter(ship=>ship.missionGateRun&&!ship.missionDeparted);
      for(const [i,a] of crossing.entries())for(const b of crossing.slice(i+1)){
        parallel=true;
        const one=gateLocal(home.gate,a),two=gateLocal(home.gate,b);
        assert.ok(Math.hypot(one.x-two.x,one.y-two.y)>100,'separate lanes through the full crossing');
      }
      if([...earth,...locals].every(ship=>ship.missionDeparted))break;
    }
    assert.ok(capitals.every(ship=>ship.missionGateRun&&ship.missionDeparted),'all surviving carriers cross, none expire in a queue');
    const furies=earth.filter(ship=>ship.hullId==='starfury');
    assert.equal(furies.length,7);
    assert.ok(!furies.some(ship=>ship.missionGroup==='ef-second-b'),'the Roanoke’s fighters left when she was lost');
    for(const fighter of furies){
      const parent=capitals.find(s=>s.id===fighter.carrierId);
      assert.deepEqual(fighter.missionExit,{kind:'carrier',target:parent.missionGroup},fighter.id);
    }
    for(const ship of locals){
      assert.ok(ship.missionDeparted&&dist(ship,berth)<=berth.radius);
      assert.ok(!ship.missionGateApproach&&!ship.missionGateRun&&!ship.missionVortex);
    }
  }
  assert.ok(parallel);
});

test('all six Omegas use the gate and launch their wings from the bays before recovering them',()=>{
  const ctx=rig(),{region,run,home}=ctx;
  const groups=capitalGroups;
  const launched=new Set();
  const minbari=sdEvent('jump-points').effects.filter(e=>e.type==='spawn').map(e=>e.group);
  const apertures=new Map(),arrivals=new Set(),exits=new Set(),blue=new Map();
  const station=stationBodies(home).find(body=>body.id==='station');
  const berth=home.sites.find(site=>site.id==='station');
  const bound=ship=>hullBound(shipBoxes(ship));
  let formed=false;
  for(let frame=0;frame<10*260;frame++){
    // Keep the whole Earth formation alive so the withdrawal check covers its busiest traffic.
    run.stationFire=null;
    advanceMissionSystem(region,.1,missionDefinitions);
    for(const wing of wings)for(const fighter of findMissionEntities(region,run,wing.group)){
      if(launched.has(fighter.id))continue;
      const [parent]=findMissionEntities(region,run,wing.carrierGroup);
      assert.equal(fighter.carrierId,parent.id);
      assert.ok(!parent.missionGateIncoming&&!fighter.missionGateIncoming);
      assert.ok(dist(fighter,bayPoint(parent,fighter.carrierSlot))<60,'fighter emerged from its own bay');
      launched.add(fighter.id);
    }
    for(const group of groups)for(const ship of findMissionEntities(region,run,group)){
      assert.ok(!ship.missionVortex,'no independent jump for '+ship.id);
      if(ship.missionGateIncoming?.phase==='emerge')arrivals.add(ship.id);
      if(ship.missionGateRun){
        assert.ok(run.receipts.some(id=>id.endsWith(':event:withdraw')),'Earthforce waits for the withdrawal order');
        exits.add(ship.id);
      }
    }
    const fleet=minbari.flatMap(group=>findMissionEntities(region,run,group));
    const atRest=fleet.length===4&&fleet.every(ship=>!ship.missionVortex);
    if(!formed&&atRest){
      assert.equal(fleet.filter(ship=>ship.hullId==='sharlin').length,3);
      assert.equal(fleet.filter(ship=>ship.hullId==='white-star').length,1);
      for(const ship of fleet)assert.ok(dist(ship,berth)<800,ship.id+' frames the bow');
    }
    if(!atRest||!formed)for(const ship of fleet){
      assert.ok(hullDistance(station,ship,station.boxes)>bound(ship),ship.id+' clears Babylon 5');
      const posts=home.traffic.filter(other=>other.missionRun===run.id&&(other.missionAnchored||other.missionGroup==='prize'));
      for(const other of [...fleet,...posts])if(ship!==other){
        assert.ok(dist(ship,other)>bound(ship)+bound(other),ship.id+' clears '+other.id);
      }
      if(!ship.missionVortex)continue;
      const {anchor,radius,kind}=ship.missionVortex;
      const points=kind==='arrive'?blue:apertures;
      if(points.has(ship.id))continue;
      if(kind==='depart')assert.ok(run.receipts.some(id=>id.endsWith(':event:minbari-withdraw')));
      const [x,y,z]=anchor;
      assert.ok(hullDistance(station,{x,y,z},station.boxes)>radius,ship.id+' opens clear of the station');
      points.set(ship.id,{anchor,radius,time:frame/10});
    }
    formed||=atRest;
    if(run.node!=='secede'&&groups.every(group=>!findMissionEntities(region,run,group).length))break;
  }
  const ids=groups.flatMap(group=>run.groups[group].ids);
  assert.equal(launched.size,9);
  assert.deepEqual(waves.map(wave=>wave.filter(e=>e.carrierGroup).reduce((n,e)=>n+run.groups[e.group].ids.length,0)),[2,4,3]);
  assert.deepEqual(arrivals,new Set(ids),'every incoming ship physically emerges');
  assert.deepEqual(exits,new Set(ids.filter(id=>!run.groups['ef-pair-b'].ids.includes(id))),'every survivor crosses the gate even after the node ends');
  assert.ok(formed,'the relief fleet held formation');
  assert.equal(apertures.size,4,'only the White Star and three Sharlins opened independent points');
  assert.deepEqual(new Set(blue.keys()),new Set(apertures.keys()));
  for(const points of [[...blue.values()],[...apertures.values()]])for(const [i,a] of points.entries())for(const b of points.slice(i+1)){
    if(Math.abs(a.time-b.time)>3)continue;
    const gap=Math.hypot(...a.anchor.map((number,axis)=>number-b.anchor[axis]));
    assert.ok(gap>a.radius+b.radius,'simultaneous jump apertures clear each other: '+gap.toFixed(1));
  }
  assert.ok([...groups,...minbari].every(group=>!home.traffic.some(ship=>ship.missionRun===run.id&&ship.missionGroup===group&&!ship.destroyed)));
});

// Mission-local station defense. Exercise the same contact path as an NPC beam
// hitting a station between it and its intended target.
function gridTrial(){
  const ctx=rig(),{region,run,p,home}=ctx;
  const item=run.definitionSnapshot.nodes.secede.objective;
  item.grid={portId:'station',label:'Docking Bays',capacity:210,bonusCredits:150,until:'jump-points'};
  const [x,y,z]=item.position;
  Object.assign(p,{x,y,z});
  beginCombat(ctx);
  tick(ctx,5);
  const station=stationBodies(home).find(body=>body.id===item.grid.portId);
  const omega=findMissionEntities(region,run,item.groups[0])[0];
  const row=()=>missionSystemView(region,p,missionDefinitions).active.objectives[0];
  const impact=(fraction,ship=omega,port=station)=>strikeNpcResponse(home,ship.id,port,p,
    {...fleetWeapons.omegaLaser,damage:item.grid.capacity*fraction},0,{x:port.x,y:port.y,z:port.z});
  return {ctx,run,item,omega,row,impact,station};
}

test('station defense counts contacts once, isolates the port and run, and waits for rescue before reporting a loss',()=>{
  const {ctx,run,omega,row,impact,station}=gridTrial();
  const {region,home,p}=ctx;
  assert.equal(row().grid.percent,100);
  const current=run.definitionSnapshot.nodes.secede.objective;
  const {seconds,until}=current;
  current.seconds=1;
  delete current.until;
  assert.equal(row().status,'active','time alone cannot succeed before relief');
  Object.assign(current,{seconds,until});
  const ally=findMissionEntities(region,run,'b5-wing')[0];
  impact(.5,ally);
  impact(.5,p);
  impact(.5,omega,{...station,id:'another-port'});
  const other={...omega,id:'another-omega',missionRun:'another-run'};
  home.traffic.push(other);impact(.5,other);home.traffic.pop();
  assert.equal(row().grid.percent,100);
  hit(ctx,omega,p,250);
  assert.equal(row().grid.bonusEarned,true);
  impact(.5);
  assert.equal(row().grid.percent,50);
  assert.equal(row().progress,'Docking Bays: 50%');
  assert.equal(row().line,'Keep the Docking Bays online');
  tick(ctx,.2);
  assert.equal(row().grid.percent,50,'lingering impact FX cannot bill the same hit again');
  run.defenseDamage=JSON.parse(JSON.stringify(run.defenseDamage));
  impact(.25);impact(.1);
  const warnings=run.hailEvents.filter(hail=>hail.speaker==='Docking Bays');
  assert.deepEqual(warnings.map(hail=>hail.text),['Integrity at 50%.','Integrity at 25%.']);
  assert.ok(warnings.every(hail=>hail.urgent));
  impact(.5);
  assert.equal(row().grid.percent,0);
  assert.equal(missionSystemView(region,p,missionDefinitions).active.timeLeft,undefined);
  assert.equal(row().grid.bonusEarned,false);
  tick(ctx,1);
  assert.equal(run.node,'secede');
  for(let second=0;second<=battle.timeout&&run.node==='secede';second++)tick(ctx,1);
  assert.ok(run.receipts.some(id=>id.endsWith(':event:minbari-clear')));
  assert.equal(run.node,'defenseFailed');
  assert.equal(gridBonusCredits(run),0);
});

test('station defense locks the grid and contribution bonus at relief, even when the pilot never qualified',()=>{
  for(const qualify of [false,true]){
    const {ctx,run,item,omega,row,impact}=gridTrial();
    item.grid.capacity=1000000;// isolate the reward gate from ordinary bombardment
    if(qualify)hit(ctx,omega,ctx.p,250);
    assert.equal(row().grid.bonusEarned,qualify);
    assert.equal(gridBonusCredits(run),0,'unsettled until relief');
    for(let second=0;second<=battle.timeout&&!run.eventTimes['secede:'+item.grid.until];second++)tick(ctx,1);
    assert.ok(run.eventTimes['secede:'+item.grid.until]);
    const locked=row().grid;
    assert.equal(locked.bonusEarned,qualify);
    impact(1);hit(ctx,omega,ctx.p,250);
    assert.deepEqual(row().grid,locked);
    for(let second=0;second<=battle.timeout&&run.node==='secede';second++)tick(ctx,1);
    assert.equal(run.node,'after');
    assert.equal(gridBonusCredits(run),qualify?item.grid.bonusCredits:0);
  }
});
