// Guarded capital wrecks on the lane (owner 2026-12-05): the guards are either at the wreck when the pilot arrives ('waiting') or jump in through
// a vortex once the boarding starts ('ambush'), never both. Real content, real region, real entry points (tickRegion, boardPirate).
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,siteRules,sitesOf} from './hyperspace-sites.mjs';
import {eachLaneWorld,laneWorldOf,withLanePilot} from './hyperspace-lane-world.mjs';
import {advanceBoarding,boardPirate} from './boarding.mjs';
import {metresPerMilli} from './hyperspace-lane.mjs';
import {siteShipCount} from './hyperspace-site-ships.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
const tickBoard=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++){tickRegion(region,step);eachLaneWorld(region,world=>advanceBoarding(world));}};
after(()=>{forceAmbush(null);forceSites(null);});

function rig() {
  forceAmbush('none');forceSites('loot');
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2259;
  joinRegion(region,'p','p');tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination:'gorash'}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];
  instance.siteYear=2259;
  tickBoard(region,.2);
  return {region,pilot,instance,member:pilot.hyper,source,world:laneWorldOf(instance)};
}
const find=(instance,mode)=>{
  const live=new Set([instance.legs.length]);
  for(let seed=1;seed<4000;seed++) {
    const sites=sitesOf({...instance,seed,siteYear:2259});
    const index=sites.findIndex(s=>s.tier==='capital' && s.guardMode===mode && s.leg<=1);
    if(index>=0 && sites.filter(s=>s.leg<=1).length<=siteRules.maxSites)return {seed,id:sites[index].id};
  }
  throw new Error('no seed with a '+mode+' capital '+[...live]);
};
// Re-seed the trip so a chosen site is in the live legs, then let the lane world spawn it.
function reseeded(mode) {
  const r=rig(),pick=find(r.instance,mode);
  r.instance.seed=pick.seed;r.instance.siteState={};r.world.traffic=[];r.world.raiders=[];
  tickBoard(r.region,.3);
  const site=sitesOf(r.instance).find(s=>s.id===pick.id);
  return {...r,site,wreck:r.world.traffic.find(s=>s.siteId===site.id && s.siteWreck),guards:()=>r.world.raiders.filter(s=>s.siteId===site.id)};
}
function board(r) {
  const m=r.member,z=r.wreck.z-60,milli=z/metresPerMilli;
  m.s=Math.floor(milli);m.carry=milli-m.s;m.longitudinalOffsetM=0;
  m.u=m.ship.x=r.wreck.x;m.v=m.ship.y=r.wreck.y;m.ship.z=z;
  m.node=r.instance.nodes.findLastIndex(n=>n<=m.s);
  Object.assign(m.ship,{vx:0,vy:0,vz:0,speed:0,yaw:0,pitch:0,roll:0});
  tickBoard(r.region,.3);// the distress hail comes first, as it does on a real approach
  r.world.randomPrize=()=>0;
  withLanePilot(r.region,r.source,r.pilot,(lane,pilot)=>boardPirate(lane,pilot,{action:'plunder',attempt:1,targetId:r.wreck.id}));
}

test('both modes occur across seeds, only guarded capitals can ambush, and a site never has both',()=>{
  const r=rig(),counts={waiting:0,ambush:0,none:0},other=new Set();
  for(let seed=1;seed<=1500;seed++)for(const site of sitesOf({...r.instance,seed,siteYear:2259})) {
    if(site.kind!=='loot')continue;
    assert.equal(site.guarded,site.guardMode!=='none');
    if(site.tier==='capital' && site.guarded)counts[site.guardMode]++;
    else other.add(site.guardMode);
  }
  assert.ok(counts.waiting>20 && counts.ambush>20,'both scenarios happen: '+JSON.stringify(counts));
  assert.ok(!other.has('ambush'),'ordinary and champion sites keep their waiting guards');
});

test('an ambush capital has no guards until the boarding starts, then they jump in through a vortex and attack',()=>{
  const r=reseeded('ambush');
  assert.ok(r.wreck && r.site.guarded);
  assert.equal(r.guards().length,0,'nobody at the wreck on arrival');
  tickBoard(r.region,3);
  assert.equal(r.guards().length,0,'and none appear while no boarding is under way');
  board(r);
  tickBoard(r.region,.2);
  assert.equal(r.wreck.boardingState,'boarding');
  const guards=r.guards();
  assert.ok(guards.length>=1,'the guards came in');
  for(const g of guards) {
    const d=Math.hypot(g.x-r.wreck.x,g.y-r.wreck.y,g.z-r.wreck.z);
    assert.ok(d>=siteRules.ambushArrivalM[0]-250 && d<=siteRules.ambushArrivalM[1]+250,'2 to 3 km out: '+Math.round(d));
    assert.equal(g.guardAsleep,false);assert.ok(g.missionVortex,'through a jump point');
  }
  assert.match(r.member.hail?.text??'',/Jump points opening/,'the boarding pilot is told');
  tickBoard(r.region,8);
  assert.ok(r.guards().every(g=>!g.guardAsleep && g.aggressor==='p' && !g.missionVortex),'out of the vortex they hunt the boarding pilot');
  assert.ok(siteShipCount(r.world)<=siteRules.maxShips);
});

test('a waiting capital has its sleeping guards on arrival and nothing more jumps in when the boarding starts',()=>{
  const r=reseeded('waiting');
  const before=r.guards().length;
  assert.ok(before>=1 && r.guards().every(g=>!g.missionVortex),'guards are at the wreck');
  board(r);
  tickBoard(r.region,.2);
  assert.equal(r.wreck.boardingState,'boarding');
  tickBoard(r.region,6);
  assert.equal(r.guards().length,before,'no second group');
  assert.equal(r.world.siteReserve?.size??0,0);
});

test('ordinary guarded sites are unchanged: their guards are there from the start',()=>{
  const r=rig();
  const site=sitesOf(r.instance).find(s=>s.guarded && s.tier!=='capital' && s.leg<=r.member.node+1);
  assert.ok(site,'the route has an ordinary guarded site');
  tickBoard(r.region,.3);
  assert.equal(site.guardMode,'waiting');
  assert.ok(r.world.raiders.some(s=>s.siteId===site.id && s.guardAsleep));
});

test('a pilot can drift past the old 20 km without being thrown out, and is thrown out past the new limit',()=>{
  const r=rig();
  tickBoard(r.region,1);
  r.member.ship.x=r.member.u=21000;tickBoard(r.region,.5);
  assert.ok(inHyper(r.pilot),'21 km off the beam is still hyperspace');
  r.member.ship.x=r.member.u=25500;tickBoard(r.region,.5);
  assert.ok(!inHyper(r.pilot),'past 25 km the drive throws the ship out');
});
