// Staged return from the Epsilon gate; earlier mission legs use real entry points but are not flown here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {addPilot,interactionPoint,withinSiteRange} from './flight.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {landmarkPoint} from './mission-routes.mjs';

const definition=missionDefinitions.find(d=>d.id==='ch1-chrysalis'),DT=1/30;
function start(choice,coop=false){
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'ace','Ace','meridian-courier');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';prepare(region,definition,pilot);region.missionGraph.year=2258;
  if(coop){addPilot(world,'wing','Wing','meridian-courier');world.pilots.get('wing').legalId='seat:wing';}
  place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},missionDefinitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);
  advanceMissionSystem(region,DT,missionDefinitions);assert.equal(run.node,'jammed');
  const choose=id=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:id},missionDefinitions),region.missionGraph.notice);
  choose('go');place(region,pilot,'wayfarer',{portId:'wayfarer-port'});advanceMissionSystem(region,DT,missionDefinitions);assert.equal(run.node,'rusk');
  choose(choice);assert.equal(run.node,'blackout');
  // The pilot starts just inside the gate, facing the station: points here follow the gate's own frame, whichever way it faces.
  const gate=world.gate,inside=gatePoint(gate,0,0,-23);place(region,pilot,'epsilon',{position:[inside.x,inside.y,inside.z]});Object.assign(pilot,{yaw:gateYaw(gate,Math.PI),pitch:0,speed:0});
  const wing=coop?world.pilots.get('wing'):null;
  return {region,world,pilot,wing,run,choose,driver:createFlightDriver(region,missionDefinitions,wing?[pilot,wing]:[pilot]),bot:createBot({tracking:false})};
}
const view=c=>missionSystemView(c.region,c.pilot,missionDefinitions,{run:c.run,raw:true}).active;
// The late wingmate arrives 1.5 km to the left of the gate's axis, a little inside it.
function placeWing(c){const at=gatePoint(c.world.gate,-1500,50,-322);place(c.region,c.wing,'epsilon',{position:[at.x,at.y,at.z]});}
function approach(c){
  const marker=missionNavigationObjective(view(c));assert.equal(marker.systemId,'epsilon');const shoulder=view(c).position;assert.ok(Array.isArray(shoulder)&&shoulder.length===3,'the marker is the lane shoulder');
  const freighter=findMissionEntities(c.region,c.run,'blackout-freighter')[0],begin=[freighter.x,freighter.y,freighter.z];
  for(let i=0;i<30*60&&c.run.node==='blackout';i++)c.driver.step([[c.pilot,c.bot.step(c.pilot,{goal:{x:shoulder[0],y:shoulder[1],z:shoulder[2]},dt:DT})]]);
  assert.equal(c.run.node,'home','lane shoulder reached');
  assert.ok(Math.hypot(freighter.x-begin[0],freighter.y-begin[1],freighter.z-begin[2])>25,'freighter actually moves');
  assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':lost-channel')));assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':waiting-freighter')));
  assert.ok(!(c.run.hailEvents??[]).some(event=>event.speaker==='Freighter Lantern'&&event.id.includes(':ward:')),'passing traffic does not ask for escort');
  assert.equal(view(c).objectiveType,'smuggle');assert.ok(missionNavigationObjective(view(c)),'station has a navigation marker');
  return findMissionEntities(c.region,c.run,'customs-cutter')[0];
}

test('the starter hears the blackout, sees moving traffic and can reach the detour from the gate',()=>{
  const c=start('turnover'),cutter=approach(c);assert.ok(cutter&&cutter.missionRole==='avoid');
  for(let i=0;i<30*5;i++)c.driver.step([[c.pilot,{thrust:0,brake:true}]]);
  assert.ok(cutter.missionPursuit?.active,'the scanner really pursues');
  assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':customs-order')));
});

test('a late wingmate can join, while the cutter tracks and scans the actual record carrier',()=>{
  const c=start('hide',true),cutter=approach(c);
  placeWing(c);
  assert.ok(missionOrder(c.region,c.wing,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions));
  for(let i=0;i<30*70&&c.run.node==='home';i++)c.driver.step([[c.pilot,{thrust:0,brake:true}],[c.wing,{thrust:0,brake:true}]]);
  assert.equal(c.run.node,'seized','an idle carrier is actually scanned');
  assert.equal(c.run.cargo['rusk-record'].carrier,c.pilot.legalId);assert.equal(c.region.missionGraph.flags['ch1.ruskHidden'],true);
  assert.ok(c.run.hailReceipts.some(id=>id.endsWith(':rusk-aboard')),'Rusk radios the wing before seizure if he is aboard');
  assert.ok(cutter.missionPursuit?.started);assert.ok(c.run.members.some(m=>m.id===c.wing.legalId));
});

for(const coop of [false,true])test('a starter can fly a wide detour to the station'+(coop?' with a late wingmate':''),()=>{
  const c=start('turnover',coop),cutter=approach(c),detourAt=landmarkPoint('epsilon','station',{across:4000,up:80,along:-1800}),detour={x:detourAt[0],y:detourAt[1],z:detourAt[2]},detourDepth=gateLocal(c.world.gate,detour).z+900,port=c.world.sites.find(s=>s.id==='station'),berth=interactionPoint(port);
  if(coop){placeWing(c);assert.ok(missionOrder(c.region,c.wing,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions));}
  let detoured=false,pursuit=false,closest=Infinity;
  for(let i=0;i<30*120&&c.run.node==='home';i++){
    const p=c.pilot;closest=Math.min(closest,Math.hypot(p.x-cutter.x,p.y-cutter.y,p.z-cutter.z));pursuit ||= !!cutter.missionPursuit?.active;
    if(!detoured&&gateLocal(c.world.gate,p).z<detourDepth)detoured=true;
    const goal=detoured?berth:detour,aim=steerToward(p,goal),inRange=withinSiteRange(p,port);
    const command={turn:aim.turn,look:aim.look,thrust:inRange?0:1,brake:inRange};
    if(inRange&&p.speed<35)command.interact=true;
    c.driver.step([[p,command]]);
  }
  assert.equal(c.run.node,'bar','wide route returns safely: '+JSON.stringify({detoured,pursuit,closest:Math.round(closest),node:c.run.node,position:[c.pilot.x,c.pilot.y,c.pilot.z],speed:c.pilot.speed}));
  assert.ok(detoured&&pursuit,'the pilot flew the detour and was pursued: '+JSON.stringify({detoured,pursuit,detourDepth:Math.round(detourDepth),end:Math.round(gateLocal(c.world.gate,c.pilot).z)}));assert.ok(c.pilot.docked);if(coop)assert.ok(c.run.members.some(m=>m.id===c.wing.legalId));
});
