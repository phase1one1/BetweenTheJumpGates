import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,retireMissionEntities} from './mission-scenarios.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {validateSharedPoints} from './mission-transit.mjs';
import {transitAudit} from './mission-transit-audit.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {OPEN_SECONDS,VORTEX_HOLD_SECONDS,vortexRadius} from './jump-fx.mjs';
import {hullBound,hullExtents} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';

const definitionSnapshot=missionDefinitions.find(d=>d.id==='ch3-severed-dreams');
const b5=definitionSnapshot.nodes.secede.enter.find(s=>s.group==='b5-wing');
const army={type:'spawn',group:'army-leaving',systemId:'silent_spire',position:[1220,118,951],hostile:false,formation:'line',
  ships:[{hullId:'white-star',name:'White Star',role:'support',count:2,invulnerable:true,faction:'minbari'},{hullId:'sharlin',name:'Minbari war cruiser',role:'support',invulnerable:true,faction:'minbari'}]};
const point={type:'spawn',systemId:b5.systemId,position:[12000,8000,17000],hold:true,hostile:false};
const lead={...point,group:'lead',arrival:'auto',ships:[{...army.ships[0],count:1}]};
const wing={...point,group:'wing',arrival:'shared',sharedPoint:'lead',ships:b5.ships};
const scout={...wing,group:'scout',ships:[{...b5.ships[0],count:1}]};
const jump={type:'jumpOut',group:'lead',withGroups:['wing','scout']};
const effects=[lead,wing,scout];
const xyz=s=>[s.x,s.y,s.z];
function setup(wave=effects){
  const region=createRegion(),world=region.get(point.systemId);
  const run={id:'shared',title:definitionSnapshot.title,stage:'active',node:'secede',members:[],groups:{},receipts:[],definitionSnapshot};
  const apply=effect=>applyMissionEffect(region,{},run,effect,'effect-'+run.receipts.length);
  for(const effect of wave)apply(effect);
  const ships=wave.flatMap(effect=>findMissionEntities(region,run,effect.group));
  const tick=(n=1,dt=.1)=>{for(let i=0;i<n;i++)moveMissionEntities(region,run,dt);};
  const snapshot=()=>trafficSnapshot(world).filter(row=>ships.some(ship=>row.id===ship.id));
  const depart=()=>apply(jump);
  return {ships,tick,depart,snapshot,run,region,world};
}

test('individual apertures clear the full rotated bounds of the actual hulls',()=>{
  for(const hullId of ['white-star','omega','sharlin','hyperion','gquan']){
    const ship={hullId};
    const {z,transverse}=hullExtents(shipBoxes(ship));
    assert.ok(vortexRadius(ship)*1.25>Math.max(z,transverse),hullId);
  }
  assert.ok(vortexRadius({hullId:'sharlin'})>vortexRadius({hullId:'white-star'}));
});

test('two ranks reuse one mouth without overtaking on arrival or recall',()=>{
  const eight={...wing,ships:[{...b5.ships[0],count:8}]};
  const {ships,tick,depart}=setup([lead,eight]);
  assert.equal(ships.length,9);
  const radii=ships.map(ship=>hullBound(shipBoxes(ship)));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const check=()=>{
    for(let i=0;i<ships.length;i++)for(let j=0;j<i;j++)
      assert.ok(distance(ships[i],ships[j])>radii[i]+radii[j],i+' clears '+j);
  };
  const [first,second]=[ships[1],ships[5]];
  assert.deepEqual(first.missionVortex.anchor,second.missionVortex.anchor);
  const separation=distance(first,second);
  for(let i=0;i<30;i++){check();tick();}
  assert.ok(Math.abs(distance(first,second)-separation)<.1);
  tick(12);depart();tick();
  for(let n=0;n<150&&!first.missionVortex;n++)tick();
  assert.equal(first.missionVortex?.kind,'depart');
  for(let i=0;i<29;i++){check();tick();}
  tick(2);
  assert.ok(ships.every(s=>s.missionDeparted));
});

test('a capable opener and two fighter groups share one blue aperture with staggered lanes',()=>{
  const {ships,tick,snapshot}=setup();
  const [leader,first]=ships;
  assert.equal(ships.length,5);
  const rows=snapshot();
  assert.equal(rows.length,ships.length);
  for(const row of rows){
    assert.equal(row.vortex.kind,'arrive');
    assert.equal(row.vortex.shared,leader.id);
    assert.deepEqual(row.vortex,rows[0].vortex);
  }
  assert.equal(new Set(ships.map(ship=>xyz(ship).join(','))).size,ships.length);
  const origins=ships.map(xyz),destination=leader.missionVortex.shared.target;
  assert.ok(Math.hypot(...lead.position.map((v,i)=>v-destination[i]))<50,'leader retains the formation exit');
  tick(1,OPEN_SECONDS+.05);
  assert.notDeepEqual(xyz(leader),origins[0]);
  assert.deepEqual(xyz(first),origins[1]);
  for(const ship of ships)ship.missionVortex=JSON.parse(JSON.stringify(ship.missionVortex));
  tick(30);
  assert.deepEqual(xyz(leader),destination);
  assert.ok(ships.every(s=>!s.missionVortex&&!s.inTransit&&!s.missionExit));
});

test('escorts physically assemble then cross together before the leader, even on terminal cleanup',()=>{
  const {ships,tick,depart,snapshot,run,region}=setup();
  tick(45);
  const [leader,first]=ships;
  first.x+=450;
  const x=first.x;
  depart();tick();
  assert.ok(first.missionForming&&!leader.missionVortex&&first.x<x);
  run.stage='complete';retireMissionEntities(region,run);
  for(const ship of ships)ship.missionForming=JSON.parse(JSON.stringify(ship.missionForming));
  for(let i=0;i<200&&!leader.missionVortex;i++)tick();
  assert.ok(snapshot().every(s=>s.vortex?.kind==='depart'&&s.vortex.shared===leader.id));
  const target=xyz(leader);
  tick(1,OPEN_SECONDS+.05-leader.missionVortex.age);
  assert.deepEqual(xyz(leader),target);
  assert.ok(first.speed>0);
  tick(1,VORTEX_HOLD_SECONDS-.05-leader.missionVortex.age);
  assert.ok(!leader.missionDeparted&&first.missionDeparted);
  tick(2);
  for(const ship of ships){
    assert.equal(run.groups[ship.missionGroup].outcomes[ship.id].exit.kind,'jump');
    assert.ok(ship.missionDeparted&&!ship.missionForming);
  }
});

for(const phase of ['missing','forming','charging'])test('opener lost while '+phase+' sends fighters to the gate without false jump credit',()=>{
  const {ships,tick,depart,world}=setup();
  const [leader,...escorts]=ships;
  tick(45);
  if(phase==='missing')world.traffic.splice(world.traffic.indexOf(leader),1);
  if(phase==='forming')escorts[0].x+=700;
  depart();tick();
  if(phase==='charging')assert.equal(leader.missionVortex.kind,'depart');
  leader.disabled=true;
  tick(3);
  assert.ok(escorts.every(s=>s.missionRetiring&&!s.missionVortex&&!s.missionForming&&!s.missionExit));
});

test('a surviving member of a drive-equipped group opens for its fleet after the first ship is lost',()=>{
  const wave=[{...lead,arrival:undefined,ships:army.ships},{...wing,arrival:undefined,sharedPoint:undefined},
    {...scout,arrival:undefined,sharedPoint:undefined}];
  validateSharedPoints({nodes:{test:{enter:[...wave,jump]}}},message=>assert.fail(message));
  const {ships,tick,depart}=setup(wave);
  const [lost,opener,...fleet]=ships;
  lost.destroyed=true;
  depart();
  for(let i=0;i<600&&!opener.missionVortex;i++)tick();
  assert.ok(fleet.every(s=>s.missionVortex?.shared?.id===opener.id));
  tick(40);
  assert.ok(!lost.missionExit&&[opener,...fleet].every(s=>s.missionExit?.kind==='jump'));
});

test('a straggler cannot hold the point open indefinitely',()=>{
  const {ships,tick,depart}=setup();
  tick(45);
  const [leader,straggler,...others]=ships;
  straggler.x+=1e6;
  depart();tick(660);
  assert.ok(straggler.missionRetiring&&!straggler.missionVortex&&!straggler.missionExit);
  assert.ok([leader,...others].every(ship=>ship.missionExit.kind==='jump'));
});

function chapterScene(id,node,systemId){
  const region=createRegion(),world=region.get(systemId);
  const def=missionDefinitions.find(d=>d.id===id);
  addPilot(world,'pilot','Pilot');
  Object.assign(world.pilots.get('pilot'),{legalId:'seat',docked:false});
  const run={id,title:def.title,stage:'active',node,members:[{id:'seat'}],groups:{},receipts:[],definitionSnapshot:def};
  const enter=key=>{
    run.node=key;
    for(const effect of def.nodes[key].enter??[]){
      if(['spawn','jumpOut','ceaseFire','release'].includes(effect.type))applyMissionEffect(region,{},run,effect,'effect-'+run.receipts.length);
    }
  };
  enter(node);
  return {run,enter,group:key=>findMissionEntities(region,run,key),tick:()=>moveMissionEntities(region,run,.1),
    finish:()=>{run.stage='success';retireMissionEntities(region,run);}};
}
test('the Writ fails its hunt on a physical gate crossing, never on approach',()=>{
  const {run,enter,group,tick}=chapterScene('ch5-movements','yard','zhabar');
  enter('hunt');// she wakes
  const [writ]=group('writ'),failed=()=>testMissionPredicate(run.definitionSnapshot.nodes.hunt.failWhen,{},run);
  let entered=false;
  for(let i=0;i<1800&&!writ.missionDeparted;i++){
    assert.equal(failed(),false);
    tick();
    entered||=!!writ.missionGateRun;
    assert.ok(!writ.missionVortex);
  }
  assert.ok(entered&&failed()&&writ.missionExit.kind==='gate');
});

for(const node of ['caught','drop'])test('Cutter Anchorage '+node+' recovers Lightnings before the Hyperion retires, even on immediate settlement',()=>{
  const {enter,group,tick,finish}=chapterScene('ch5-tragedy','chase','wayfarer');
  const [ship]=group('pursuit-carrier'),fighters=group('hounds');
  enter(node);finish();
  for(let i=0;i<1800&&!ship.missionDeparted;i++){
    tick();
    assert.ok(!ship.missionVortex);
  }
  assert.ok(fighters.every(s=>s.missionExit?.kind==='carrier'));
  assert.equal(ship.missionExit?.kind,'gate');
});

test('the surviving battle line at Centauri Prime shares a single exit',()=>{
  const {enter,group,tick}=chapterScene('ch5-fall','approach','centauri_prime');
  const [first,...survivors]=['fleet','bombardment','drazi'].flatMap(group);
  first.destroyed=true;
  enter('crowning');
  for(let i=0;i<650&&!survivors[0].missionVortex;i++)tick();
  assert.ok(survivors.every(s=>s.missionVortex?.shared?.id===survivors[0].id));
  for(let i=0;i<35;i++)tick();
  assert.ok(survivors.every(s=>s.missionExit?.kind==='jump'));
});

test('shared orders require a stable single drive, a matching side and system and bounded groups',()=>{
  const scene=enter=>({nodes:{test:{enter}}});
  const check=enter=>validateSharedPoints(scene(enter),message=>{throw Error(message);});
  check([...effects,jump]);
  assert.deepEqual(transitAudit([scene([...effects,jump])]),[]);
  assert.deepEqual(transitAudit([scene([wing,lead])])[0].orders,['arrival=shared without opener']);
  for(const invalid of [
    [wing,lead],[{...lead,ships:scout.ships},wing],[{...lead,ships:army.ships},wing],
    [lead,{...wing,systemId:'silent_spire'}],[lead,{...wing,hostile:true}],
    [lead,{...wing,ships:[{...wing.ships[0],count:9}]}],[{...lead,chance:.5},wing],
    [...effects,{...jump,withGroups:['wing','wing']}],[...effects,{...jump,group:'wing',withGroups:['scout']}],
    [...effects,{...scout,group:'aboard',carrierGroup:'lead'},jump]
  ])assert.throws(()=>check(invalid),/shared/);
});
