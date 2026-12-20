// Armed navy warships in world.traffic (held-over prizes, patrol hulls) fight an opposing navy like fleet ships do (owner 2026-11-29:
// a Narn G'Quan and a Centauri Vorchan sat side by side in Kar'Desh Belt, year 2259, with the war on). Real region, real worlds.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {member,navyTrafficShip} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';

const DT=1/30;
function stage(systemId,{gap=1200,at={x:0,y:0,z:2600},a='gquan',b='vorchan',year=2259}={}){
  const region=createRegion();
  (region.missionGraph??={flags:{},resolved:[]}).year=year;
  const world=region.get(systemId);
  world.fleetWaves=[];world.traffic=[];world.ambientTraffic=[];world.targets=[];world.raiders=[];
  const ship=(id,hullId,faction,x)=>{
    const craft=member(id,hullId,id);
    Object.assign(craft,{x,y:at.y,z:at.z,yaw:x<at.x+gap/2?Math.PI/2:-Math.PI/2,fleetFaction:faction,faction,kind:'escort'});
    crewShip(craft,faction);commissionCaptain(craft,'civilian',()=>.5,'standard',systemId);
    return craft;
  };
  const first=ship('navy-narn',a,'narn',at.x),second=ship('navy-centauri',b,'centauri',at.x+gap);
  world.traffic.push(first,second);
  return {region,world,first,second};
}
const run=(region,seconds)=>{for(let t=0;t<seconds;t+=DT)tickRegion(region,DT);};
const hurt=craft=>craft.hull<craft.maxHull || craft.armor<craft.maxArmor || craft.shield<craft.maxShield;

test('Kar Desh Belt 2259: a Narn and a Centauri navy ship in ordinary traffic target each other and trade fire',()=>{
  const {region,world,first,second}=stage('kar_desh_belt');
  assert.ok(navyTrafficShip(first)&&navyTrafficShip(second));
  run(region,3);
  assert.equal(first.npcTarget,second.id);
  assert.equal(second.npcTarget,first.id);
  run(region,30);
  assert.ok(hurt(first)||hurt(second),'no damage was dealt in 33 s');
  assert.ok(hurt(first)&&hurt(second),'only one side was hurt: '+JSON.stringify([first.hull,second.hull]));
  assert.ok(world.traffic.includes(first));
});

test('the same pair does not fight at Babylon 5 (neutral) or on the wrong year',()=>{
  const {region,first,second}=stage('epsilon');
  run(region,20);
  assert.ok(!first.npcTarget&&!second.npcTarget&&!hurt(first)&&!hurt(second));
  const peace=stage('kar_desh_belt',{year:2258});
  run(peace.region,3);
  // 2258 has no Centauri-Narn war row, so the pair passes.
  assert.ok(!peace.first.npcTarget||peace.world.warLevel>0);
});

test('inside gate protection nobody fights',()=>{
  const region0=createRegion(),gate=region0.get('kar_desh_belt').sites.find(site=>site.kind==='gate');
  assert.ok(gate);
  const {region,first,second}=stage('kar_desh_belt',{at:{x:gate.x,y:gate.y,z:gate.z}});
  run(region,10);
  assert.ok(!first.npcTarget&&!second.npcTarget);
});

test('civilians, mission ships and pirates are not enlisted',()=>{
  const {first}=stage('kar_desh_belt');
  assert.ok(!navyTrafficShip({...first,fleetFaction:'civilian',faction:'civilian'}));
  assert.ok(!navyTrafficShip({...first,missionEntity:true}));
  assert.ok(!navyTrafficShip({...first,fleetFaction:'outlaw',faction:'outlaw'}));
  assert.ok(!navyTrafficShip({...first,hullId:'bulk-freighter',kind:'freighter'}));
});

test('a navy warship snapshot says it is a navy ship, not a protected civilian',()=>{
  const {world,first}=stage('kar_desh_belt');
  const view=trafficSnapshot(world).find(entry=>entry.id===first.id);
  assert.equal(view.navyShip,true);
});
