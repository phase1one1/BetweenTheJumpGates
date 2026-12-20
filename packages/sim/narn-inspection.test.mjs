import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot,setInput} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {tickRegion} from './regional.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {factionAlertApplies} from './faction-alert.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {place,newRegion,prepare} from './mission-autoplay-support.mjs';

const DT=1/30;
const chapter=missionDefinitions.find(definition=>definition.id==='ch2-twilight');
const commandHails=(region,pilot)=>missionHailsFor(region,pilot).filter(hail=>hail.speaker==='Occupation customs, open channel');
const totalHealth=ship=>ship.hull+ship.armor+ship.shield;

function fixture(choice='run'){
  const region=newRegion(),home=region.get('epsilon'),world=region.get('narn');
  addPilot(home,'carrier','Carrier');addPilot(home,'wing','Wing');
  const carrier=home.pilots.get('carrier'),wing=home.pilots.get('wing');
  carrier.legalId='seat:carrier';wing.legalId='seat:wing';
  prepare(region,chapter,carrier);
  place(region,carrier,'epsilon',{portId:'station'});
  place(region,wing,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,carrier,{action:'accept',missionId:chapter.id,offerRevision:region.missionGraph.worldRevision},missionDefinitions));
  const run=()=>region.missionGraph.runs.at(-1);
  assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run().id,runRevision:run().revision},missionDefinitions));
  const choose=(choiceId)=>assert.ok(missionOrder(region,carrier,{action:'choose',runId:run().id,runRevision:run().revision,choiceId},missionDefinitions),region.missionGraph.notice);
  const advance=(commit)=>advanceMissionSystem(region,DT,missionDefinitions,commit);
  const step=(seconds=DT)=>{for(let t=0;t<seconds-1e-9;t+=DT){advance();tickRegion(region,DT);}};
  choose('load');
  place(region,carrier,'narn',{position:chapter.nodes.narnApproach.objective.position});
  step();assert.equal(run().node,'surrender');
  choose(choice);
  const scanner=()=>findMissionEntities(region,run(),choice==='run'?'customs':'duty-post')[0];
  const seat=(pilot,dx,dy,dz,yaw=0)=>{
    const ship=scanner();
    place(region,pilot,'narn',{position:[ship.x+dx,ship.y+dy,ship.z+dz]});
    Object.assign(pilot,{yaw,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  };
  return {region,world,carrier,wing,run,scanner,choose,step,advance,seat};
}

function hitWithStockWeapon(c,pilot,ship){
  const initial=totalHealth(ship);
  assert.ok(setInput(c.world,pilot.id,{seq:pilot.seq+1,fire:true}));
  for(let i=0;i<24&&totalHealth(ship)===initial;i++)tickRegion(c.region,DT);
  assert.ok(totalHealth(ship)<initial,'the pilot hit the actual Vorchan using a stock weapon');
  assert.ok(setInput(c.world,pilot.id,{seq:pilot.seq+1,fire:false}));
}

test('a completed blockade scan takes the crate and the same armed inspector fights through the failure branch',()=>{
  const c=fixture(),ship=c.scanner();
  c.seat(c.carrier,0,0,290,Math.PI);
  c.seat(c.wing,650,0,400);
  assert.equal(ship.missionHostile,false);
  c.step(.75);
  assert.equal(c.carrier.account.missionCargo.detected,undefined);
  assert.equal(commandHails(c.region,c.carrier).length,0);
  for(let i=0;i<180&&c.run().node==='run';i++)c.step();
  assert.equal(c.run().node,'seized');
  assert.equal(c.carrier.account.missionCargo.detected,true);
  assert.equal(c.carrier.account.localHeat.narn,1);
  assert.equal(c.scanner(),ship);
  assert.equal(ship.missionHostile,true);
  assert.equal(ship.aggressor,c.carrier.id);
  assert.equal(ship.missionRetiring,undefined);
  const radar=trafficSnapshot(c.world).find(contact=>contact.id===ship.id);
  assert.equal(radar.missionRole,'target');
  assert.equal(radar.aggressor,c.carrier.id);
  assert.equal(radar.armed,true);
  assert.equal(Object.hasOwn(radar,'missionInspectionTarget'),false);
  assert.ok(factionAlertApplies(c.world,'centauri',c.carrier));
  assert.equal(factionAlertApplies(c.world,'centauri',c.wing),false);
  assert.equal(factionAlertApplies(c.region.get('epsilon'),'centauri',c.carrier),false);
  assert.match(commandHails(c.region,c.carrier)[0].text,/All Centauri vessels in this system/);
  assert.equal(commandHails(c.region,c.wing).length,1,'the wing hears the open band without becoming a target');
  assert.equal(missionHailsFor(c.region,c.carrier).some(hail=>hail.text.startsWith('Scan complete.')),false,'one transmission for this response');
  let fired=false;
  for(let i=0;i<150&&!fired;i++){
    c.step();
    if(c.world.shots.some(shot=>shot.ownerId===ship.id))fired=true;
  }
  assert.ok(fired,'the live inspector uses its fitted weapons after the node change');
  assert.equal(ship.aggressor,c.carrier.id);
  assert.equal(commandHails(c.region,c.carrier).length,1);
  // Since v50 `seized` is a dock leg back to the anchorage (Ha’Rin’s wounded); the fight still outlives the node change while the pilot flies.
  assert.equal(c.run().node,'seized');
  c.step();assert.equal(ship.aggressor,c.carrier.id,'moving on does not dismiss the active fight');
  place(c.region,c.carrier,'narn',{portId:'narn-port'});c.step();
  assert.equal(c.run().node,'seizedWounded');c.choose('turnHome');assert.equal(c.run().node,'homeward');
  place(c.region,c.carrier,'epsilon',{position:[800,200,600]});
  c.step(.2);
  assert.equal(ship.aggressor,null);
  assert.equal(ship.missionRetiring,true);
  assert.equal(commandHails(c.region,c.carrier).length,0,'the broadcast does not follow the pilot to another system');
});

test('leaving the partial scan and docking at the anchorage preserves the unregistered cargo route',()=>{
  const c=fixture(),ship=c.scanner();
  c.seat(c.carrier,0,0,300);
  c.seat(c.wing,0,80,350);
  c.step(.7);assert.ok(c.run().scanProgress>0);
  c.seat(c.carrier,0,0,1100);
  c.step(.3);assert.equal(c.run().scanProgress,0);
  assert.equal(ship.missionHostile,false);
  assert.equal(commandHails(c.region,c.carrier).length,0);
  const cargo=c.carrier.account.missionCargo;
  assert.equal(cargo.detected,undefined);
  assert.equal(cargo.registered,undefined);
  place(c.region,c.carrier,'narn',{portId:'narn-port'});
  c.step();assert.equal(c.run().node,'clinic');
  assert.equal(c.run().cargo['clinic-supplies'].delivered,true);
  assert.equal(ship.missionRetiring,true);
  assert.equal(factionAlertApplies(c.world,'centauri',c.carrier),false);
});

test('a genuine first shot provokes the inspector and one local response, including after a failed checkpoint',()=>{
  const c=fixture(),ship=c.scanner();
  c.seat(c.carrier,0,0,1000,Math.PI);
  c.seat(c.wing,0,0,-650);
  hitWithStockWeapon(c,c.wing,ship);
  c.advance(()=>{throw Error('temporary checkpoint failure');});
  assert.equal(factionAlertApplies(c.world,'centauri',c.wing),false,'rollback cannot publish the local faction alert');
  assert.equal(commandHails(c.region,c.wing).length,0);
  c.step();
  assert.equal(c.run().node,'run','a shot does not count as detection');
  const responseShip=c.scanner();
  assert.equal(responseShip.aggressor,c.wing.id);
  assert.equal(responseShip.missionInspectionTarget,c.wing.legalId);
  assert.equal(factionAlertApplies(c.world,'centauri',c.wing),true);
  assert.equal(factionAlertApplies(c.world,'centauri',c.carrier),false);
  let fired=false;
  for(let i=0;i<150;i++){
    c.step();
    if(c.world.shots.some(shot=>shot.ownerId===ship.id))fired=true;
  }
  assert.ok(fired,'the inspector answered the shot with its own fitted weapons');
  assert.equal(commandHails(c.region,c.wing).length,1);
  assert.equal(c.carrier.account.missionCargo.detected,undefined);
  place(c.region,c.wing,'epsilon',{position:[800,200,600]});
  c.step();assert.equal(c.run().node,'run');
  assert.equal(responseShip.missionInspectionTarget,undefined);
  assert.equal(responseShip.missionRole,'avoid');
});

test('an opening shot that takes the inspector out of the fight still triggers the local response',()=>{
  const c=fixture(),ship=c.scanner();
  c.seat(c.carrier,0,0,-650);
  Object.assign(ship,{hull:1,armor:0,shield:0});
  hitWithStockWeapon(c,c.carrier,ship);
  assert.ok(ship.disabled||ship.destroyed);
  c.step();
  assert.equal(c.run().node,'run');
  assert.equal(c.carrier.account.missionCargo.detected,undefined);
  assert.equal(factionAlertApplies(c.world,'centauri',c.carrier),true);
  assert.equal(commandHails(c.region,c.carrier).length,1);
  assert.equal(ship.missionInspectionTarget,undefined);
  assert.equal(c.world.shots.some(shot=>shot.ownerId===ship.id),false);
});

test('a carrier who starts the fight and then stays inside the scan ring loses the crate without a second order',()=>{
  const c=fixture(),ship=c.scanner();
  c.seat(c.carrier,0,0,-650);
  hitWithStockWeapon(c,c.carrier,ship);
  c.step();
  assert.equal(ship.aggressor,c.carrier.id);
  assert.equal(commandHails(c.region,c.carrier).length,1);
  c.seat(c.carrier,0,0,250);
  for(let i=0;i<80&&c.run().node==='run';i++)c.advance();
  assert.equal(c.run().node,'seized');
  assert.equal(c.carrier.account.missionCargo.detected,true);
  assert.equal(commandHails(c.region,c.carrier).length,1);
});

for(const sameTick of [false,true])test(`a confirmed scan marks the carrier when a wingmate ${sameTick?'fires on the same tick':'fired first'}`,()=>{
  const c=fixture(),ship=c.scanner();
  if(sameTick){
    c.seat(c.carrier,0,0,250);
    for(let i=0;i<59;i++)c.advance();
    assert.ok(c.run().scanProgress>1.9&&c.run().scanProgress<2);
  }else c.seat(c.carrier,0,0,1000);
  c.seat(c.wing,0,0,-650);
  hitWithStockWeapon(c,c.wing,ship);
  c.advance();
  if(!sameTick){
    assert.equal(ship.aggressor,c.wing.id);
    c.seat(c.carrier,0,180,0);
    for(let i=0;i<80&&c.run().node==='run';i++)c.advance();
  }
  assert.equal(c.run().node,'seized');
  assert.equal(c.carrier.account.missionCargo.detected,true);
  assert.equal(ship.aggressor,c.carrier.id);
  assert.equal(factionAlertApplies(c.world,'centauri',c.carrier),true);
  assert.equal(factionAlertApplies(c.world,'centauri',c.wing),true);
  assert.equal(commandHails(c.region,c.carrier).length,1);
  assert.equal(commandHails(c.region,c.wing).length,1);
});

test('a saved inspector waits for its target to reconnect and binds to that pilot’s new session',()=>{
  const c=fixture();
  c.seat(c.carrier,0,0,250);
  for(let i=0;i<80&&c.run().node==='run';i++)c.advance();
  assert.equal(c.run().node,'seized');
  // A restored world contains its mission ships and runs before any seats join.
  c.region.missionGraph=structuredClone(c.region.missionGraph);
  c.world.traffic=structuredClone(c.world.traffic);
  const ship=c.scanner(),remaining=ship.alertSeconds;
  c.world.pilots.delete(c.carrier.id);
  c.region.get('epsilon').pilots.delete(c.wing.id);
  c.step(.5);
  assert.equal(ship.missionInspectionTarget,c.carrier.legalId);
  assert.equal(ship.alertSeconds,remaining);
  assert.equal(ship.aggressor,null);
  assert.equal(ship.missionRetiring,undefined);
  const rejoined={...c.carrier,id:'carrier-reconnected'};
  c.world.pilots.set(rejoined.id,rejoined);
  c.step();
  assert.equal(ship.aggressor,rejoined.id);
  assert.equal(ship.startedFightWith,rejoined.id);
  assert.ok(ship.alertSeconds>0&&ship.alertSeconds<remaining);
  assert.equal(commandHails(c.region,rejoined).length,0,'an old transmission is not sent to a new session');
});

test('declaring the crate and cargo-less proximity never opt into the blockade broadcast',()=>{
  const c=fixture('declare'),ship=c.scanner();
  c.seat(c.carrier,0,0,290);
  c.seat(c.wing,0,0,-650);
  assert.ok(setInput(c.world,c.wing.id,{seq:1,fire:true}));
  c.step(3);
  assert.equal(c.run().node,'declared');
  assert.equal(c.carrier.account.missionCargo.registered,true);
  assert.equal(ship.missionInspectionTarget,undefined);
  assert.equal(factionAlertApplies(c.world,'centauri',c.carrier),false);
  assert.equal(factionAlertApplies(c.world,'centauri',c.wing),false);
  assert.equal(commandHails(c.region,c.carrier).length,0);
});

test('inspection response requires a real customs detector and bounded authored hail text',()=>{
  for(const edit of [item=>{delete item.detectorGroup;},item=>{item.mustAvoidDetection=false;},item=>{item.inspectionResponse.text='';}]){
    const def=structuredClone(chapter);
    edit(def.nodes.run.objective);
    const definitions=missionDefinitions.map(row=>row.id===def.id?def:row);
    assert.throws(()=>validateMissionDefinitions(definitions),/invalid inspection response|patrol cargo needs a real owned detector/);
  }
});
