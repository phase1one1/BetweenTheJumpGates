// Hyperspace loot sites and nav beacons (owner 2026-12-04). Real content, real region, real entry points.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,requestBeacon,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {exportMember,exportRegionHyper,inHyper} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {bandOf,captainOf,depthOf,forceSites,guardCountOf,siteRules,sitesOf,siteStateOf,transmissionOf} from './hyperspace-sites.mjs';
import {laneWorldOf,withLanePilot} from './hyperspace-lane-world.mjs';
import {findLock} from './player-fire.mjs';
import {lockCapOf} from './lock-cap.mjs';
import {hyperLockRangeM} from './hyperspace-pull.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {rewardOdds} from './loot-sources.mjs';
import {siteShipCount} from './hyperspace-site-ships.mjs';
import {beaconKit,beaconRules} from './hyperspace-beacons.mjs';
import {beamDistance,laneMetres,metresPerMilli,nearestReference} from './hyperspace-lane.mjs';
import {pullRadiusOf,zoneOf} from './hyperspace-pull.mjs';
import {nearbyAsteroids} from './outer-asteroids.mjs';
import {beaconQuote,serviceOrder} from './port-services.mjs';
import {ammoReserveLimit} from './boarding-ammo.mjs';
import {advanceBoarding,boardPirate} from './boarding.mjs';
import {describeLoadout,replacementPreview,ammunition,getFittingOutfit} from './flight-content.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {validateShip} from './ship-invariants.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
after(()=>{forceAmbush(null);forceSites(null);});

function rig({sites=null,year=2259,destination='gorash',launcher=false,beacons=0}={}) {
  forceAmbush('none');forceSites(sites);
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=year;
  joinRegion(region,'p','p');tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  if(launcher){
    const fit=replacementPreview(describeLoadout(pilot.loadoutId),'navBeaconLauncher').fit;
    assert.ok(fit,'the launcher fits the starter ship');
    pilot.loadoutId=fit.id;
  }
  if(beacons)(pilot.account.ammoReserve ??= {}).navBeacon=beacons;
  assert.equal(plotCourse(source,'p',{destination}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];
  instance.siteYear=year; // what the first tick would read from the mission graph; the sites are cached against it
  return {region,pilot,instance,member:pilot.hyper,source};
}
const laneOf=r=>laneWorldOf(r.instance);
// A stand-off position `d` metres short of (or, at the start of a leg, past) the site along the beam, always inside the leg.
const standoff=(r,site,d)=>{
  const start=r.instance.nodes[site.leg]*metresPerMilli+50,end=r.instance.nodes[site.leg+1]*metresPerMilli-50;
  if(site.z-d>=start)return {dz:-d};
  if(site.z+d<=end)return {dz:d};
  return {dx:(site.x>=0?1:-1)*d,dz:0};
};
const guardsOf=world=>world.raiders.filter(s=>s.siteId && s.hull>0 && !s.destroyed);
// Put the lane ship at a site's flank (lane metres), at rest, and let the sim notice.
function flyTo(r,site,{dx=0,dy=0,dz=-800}={}) {
  const m=r.member,z=site.z+dz;
  const milli=z/metresPerMilli;
  m.s=Math.floor(milli);m.carry=milli-m.s;m.longitudinalOffsetM=0;
  m.u=m.ship.x=site.x+dx;m.v=m.ship.y=site.y+dy;m.ship.z=z;
  m.node=r.instance.nodes.findLastIndex(n=>n<=m.s);
  Object.assign(m.ship,{vx:0,vy:0,vz:0,speed:0});
}

test('content: the launcher and its ammunition exist, five beacons at most are carried, psi-starfury is a real hull',()=>{
  assert.equal(getFittingOutfit('navBeaconLauncher').navBeacons,true);
  assert.equal(ammunition.navBeacon.category,'ammunition');
  assert.equal(ammoReserveLimit('navBeacon'),5);
  assert.equal(beaconRules.max,5);
  assert.equal(beaconRules.rangeM,10000);
  const fit=fleetFits['psi-starfury'];
  assert.ok(fit && fit.hull===fleetFits.starfury.hull && fit.weapon===fleetFits.starfury.weapon);
  assert.equal(shipBoxes({hullId:'psi-starfury'}),shipBoxes({hullId:'starfury'}),'the Starfury boxes are reused');
});

test('nav beacons: the launcher is fitted and ammunition is capped at five',()=>{
  const r=rig({launcher:true,beacons:9});
  const kit=beaconKit(r.pilot);
  assert.equal(kit.launcher,true);
  assert.equal(kit.carried,5,'never more than five count');
  const bare=rig({beacons:3});
  assert.equal(beaconKit(bare.pilot).launcher,false);
  requestBeacon(bare.source,'p');tickN(bare.region,.2);
  assert.equal(bare.instance.beacons ?? undefined,undefined,'no launcher, no beacon');
});

test('buying beacons: only with the launcher, never past five, paid in credits',()=>{
  const r=rig({launcher:true});
  const hangar={rearm:true,outfitter:true};
  assert.equal(beaconQuote(r.pilot,hangar,6),undefined);
  assert.equal(beaconQuote(r.pilot,hangar,5).quantity,5);
  r.pilot.account.ammoReserve={navBeacon:3};
  assert.equal(beaconQuote(r.pilot,hangar,3),undefined,'only two fit');
  assert.equal(beaconQuote(r.pilot,hangar,undefined).quantity,2);
  const bare=rig({});
  assert.equal(beaconQuote(bare.pilot,hangar,1),undefined,'no launcher');
});

test('a nav beacon extends Clear: far from the beam but near your own beacon you are Clear, and the HUD lists it',()=>{
  const r=rig({launcher:true,beacons:3});
  const m=r.member;
  // Drift 9 km off the beam, launch a beacon there, then fly 6 km further out.
  m.u=m.ship.x=9000;m.v=m.ship.y=0;Object.assign(m.ship,{vx:0,vy:0,vz:0});
  requestBeacon(r.source,'p');tickN(r.region,.2);
  assert.equal(r.instance.beacons.length,1);
  assert.equal(r.pilot.account.ammoReserve.navBeacon,2);
  const z=laneMetres(m);
  assert.equal(nearestReference(r.instance,m,9000,0,z).kind,'beacon');
  const beaconZone=zoneOf(nearestReference(r.instance,m,13000,0,z).distanceM).id;
  assert.equal(beaconZone,'clear','4 km from the beacon is Clear');
  const beamZone=zoneOf(beamDistance(13000,0,z,0,r.instance.totalMilli*metresPerMilli)).id;
  assert.notEqual(beamZone,'clear','without the beacon 13 km out is not Clear');
  assert.equal(nearestReference(r.instance,m,21000,0,z).kind,'beam','out of the beacon range the beam counts again');
  // A beacon belongs to its owner: another slot gets no reference from it.
  assert.equal(nearestReference(r.instance,{...m,slot:m.slot+1},9000,0,z).kind,'beam');
  tickN(r.region,.5);
  const view=regionalState(r.region,'p').hyper;
  assert.equal(view.nav.placed,1);assert.equal(view.nav.carried,2);assert.ok(view.nav.nearest.inRange);
  assert.equal(view.zone.referenceKind,'beacon');
  assert.equal(view.zone.id,'clear');
  // the launcher cycles
  requestBeacon(r.source,'p');tickN(r.region,.1);
  assert.equal(r.instance.beacons.length,1,'still cycling');
  tickN(r.region,beaconRules.cooldownSeconds+.2);
  requestBeacon(r.source,'p');tickN(r.region,.2);
  assert.equal(r.instance.beacons.length,2);
});

test('beacons and sites are transient: nothing of them is in the saved trip state',()=>{
  const r=rig({launcher:true,beacons:2});
  requestBeacon(r.source,'p');tickN(r.region,.2);
  assert.ok(r.instance.beacons.length);
  assert.deepEqual(exportMember(r.region,r.pilot),{version:2,transient:true});
  const saved=exportRegionHyper(r.region);
  assert.deepEqual(saved.instances,{});
  assert.equal(JSON.stringify(saved).includes('beacons'),false);
});

// Owner 2026-12-05: disabled ships never spawn anywhere near the beam. Every ship a site spawns (wreck, guards, Psi wing, Shadow)
// sits far outside the widest drive's pull, so nothing waits on the line the pilot rides.
test('every ship a site spawns sits far from the beam, outside any pull',()=>{
  const widestPull=pullRadiusOf(Number.MAX_VALUE);
  for(const kind of ['loot','psi','shadow']) {
    const r=rig({sites:kind});
    // Sites spawn in the instance's lane world when a leg starts (hyperspace-site-ships.mjs).
    tickN(r.region,.5);
    const world=laneOf(r);
    assert.ok(world,kind+' lane world open');
    const ships=[...(world.traffic??[]),...(world.raiders??[])].filter(ship=>ship.id.startsWith('site-'));
    assert.ok(ships.length>0,kind+' site spawned ships');
    for(const ship of ships)assert.ok(Math.hypot(ship.x,ship.y)>widestPull*3,ship.id+' sits '+Math.round(Math.hypot(ship.x,ship.y))+' m off the beam');
  }
});

test('sites are deterministic per instance seed, in range and well formed',()=>{
  const r=rig();
  const a=sitesOf(r.instance),b=sitesOf({...r.instance});
  assert.deepEqual(a,b);
  assert.ok(a.length>=r.instance.legs.length*siteRules.perLeg[0]);
  for(const site of a) {
    assert.ok(Math.hypot(site.x,site.y)>=siteRules.offsetM[0]-2 && Math.hypot(site.x,site.y)<=siteRules.offsetM[1]+2,site.id);
    assert.ok(site.z>=r.instance.nodes[site.leg]*metresPerMilli && site.z<=r.instance.nodes[site.leg+1]*metresPerMilli);
  }
  assert.notDeepEqual(sitesOf({...r.instance,seed:r.instance.seed+1}).map(s=>[s.x,s.y]),a.map(s=>[s.x,s.y]),'another trip has other sites');
});

test('tiers by distance: far sites are guarded more often and are richer than mid, and mid than near (relations, not numbers)',()=>{
  const r=rig();
  const worth={ordinary:1,champion:3,capital:6},stats={near:{n:0,value:0,guarded:0,odds:0},mid:{n:0,value:0,guarded:0,odds:0},far:{n:0,value:0,guarded:0,odds:0}};
  for(let seed=1;seed<=1500;seed++) {
    for(const site of sitesOf({...r.instance,seed,siteYear:null})) {
      if(site.kind!=='loot')continue;
      const bucket=stats[site.band];
      assert.equal(site.band,bandOf(site.offsetM));
      bucket.n++;bucket.value+=worth[site.tier];bucket.guarded+=site.guarded?1:0;
      const odds=rewardOdds({family:'boarding',key:'site',captainTier:site.captain});bucket.odds+=odds.Rare+odds.Unique;
    }
  }
  const mean=(bucket,key)=>bucket[key]/bucket.n;
  for(const bucket of Object.values(stats))assert.ok(bucket.n>200);
  for(const key of ['value','guarded','odds']) {
    assert.ok(mean(stats.far,key)>mean(stats.mid,key),'far beats mid in '+key);
    assert.ok(mean(stats.mid,key)>mean(stats.near,key),'mid beats near in '+key);
  }
  assert.ok(mean(stats.near,'guarded')>0 && mean(stats.far,'guarded')>.8,'raiders guard most far sites');
  assert.ok(depthOf(siteRules.offsetM[0])===0 && depthOf(siteRules.offsetM[1])===1);
  // Far guards are more numerous than near ones.
  const far=sitesOf({...r.instance,seed:5}).find(s=>s.band==='far' && s.guarded) ?? {band:'far',guardRoll:.99},near={band:'near',guardRoll:.99};
  assert.ok(guardCountOf({...far,band:'far',guardRoll:.99})>guardCountOf(near));
  assert.ok(guardCountOf({band:'far',guardRoll:.99},3)<=siteRules.guardsMax,'the wing bonus is capped');
  assert.ok(captainOf(1,'x','far') in {veteran:1,elite:1,champion:1});
});

test('the rare Shadow and Psi outcomes happen, rarely, and the Shadow only in its years',()=>{
  const r=rig();
  let shadow=0,psi=0,total=0,shadow2258=0;
  for(let seed=1;seed<=800;seed++) {
    for(const site of sitesOf({...r.instance,seed,siteYear:2260})){total++;if(site.kind==='shadow')shadow++;if(site.kind==='psi')psi++;}
    for(const site of sitesOf({...r.instance,seed,siteYear:2258}))if(site.kind==='shadow')shadow2258++;
  }
  assert.ok(shadow>0 && shadow<total*.1,'shadow '+shadow+'/'+total);
  assert.ok(psi>0 && psi<total*.15,'psi '+psi+'/'+total);
  assert.equal(shadow2258,0);
});

test('sites exist from the moment the leg begins, before any pilot is within 10 km, and only for the legs ahead',()=>{
  const r=rig({sites:'loot'});
  tickN(r.region,.2);
  const world=laneOf(r);
  assert.ok(world,'the instance has its lane world');
  const live=sitesOf(r.instance).filter(s=>siteStateOf(r.instance,s.id)==='live');
  assert.ok(live.length>0);
  const leg=r.member.node;
  for(const site of sitesOf(r.instance)) {
    const expected=site.leg===leg || site.leg===leg+1;
    assert.equal(siteStateOf(r.instance,site.id)==='live',expected,site.id+' live '+expected);
  }
  assert.ok(sitesOf(r.instance).some(s=>s.leg===leg && Math.hypot(s.x-r.member.u,s.z-laneMetres(r.member))>10000 || s.leg===leg+1),'some are far from the pilot');
  for(const site of live)assert.ok(world.traffic.some(s=>s.siteId===site.id && s.siteWreck),'a wreck for '+site.id);
  assert.ok(world.traffic.filter(s=>s.siteWreck).every(s=>s.disabled && s.boardingRetry===undefined),'site wrecks are ordinary disabled ships: a failed boarding scuttles them');
});

test('guards wait idle at their wreck until a pilot is within 3 km or fires on them, then attack',()=>{
  const r=rig({sites:'loot'});tickN(r.region,.2);
  const world=laneOf(r);
  const site=sitesOf(r.instance).find(s=>s.leg===r.member.node && s.guarded) ?? sitesOf(r.instance).find(s=>s.guarded && s.leg<=r.member.node+1);
  assert.ok(site,'a guarded site in the live legs');
  const guards=world.raiders.filter(s=>s.siteId===site.id);
  assert.ok(guards.length>=1);
  const before=guards.map(g=>({x:g.x,y:g.y,z:g.z}));
  flyTo(r,site,standoff(r,site,siteRules.wakeM+500));
  tickN(r.region,6);
  assert.ok(guards.every(g=>g.guardAsleep && !g.aggressor),'idle at 3.5 km');
  assert.ok(guards.every((g,i)=>Math.hypot(g.x-before[i].x,g.y-before[i].y,g.z-before[i].z)<1),'they have not moved');
  flyTo(r,site,standoff(r,site,siteRules.wakeM-300));
  tickN(r.region,.5);
  assert.ok(guards.every(g=>!g.guardAsleep && g.aggressor==='p'),'awake and on the pilot inside 3 km');
  tickN(r.region,8);
  assert.ok(guards.some(g=>Math.hypot(g.x-before[0].x,g.z-before[0].z)>20),'they come for the pilot');
  // Fired on: a guard hit from far away wakes (shots land on any ship in the lane world).
  const r2=rig({sites:'loot'});tickN(r2.region,.2);
  const world2=laneOf(r2),site2=sitesOf(r2.instance).find(s=>s.guarded && s.leg<=r2.member.node+1),guard=world2.raiders.find(s=>s.siteId===site2.id);
  flyTo(r2,site2,standoff(r2,site2,siteRules.wakeM+1500));
  tickN(r2.region,.2);
  assert.equal(guard.guardAsleep,true);
  guard.hull-=1;tickN(r2.region,.1);
  assert.equal(guard.guardAsleep,false,'hit, so awake');
});

test('lock range on the lane: refused at 3.5 km, allowed at 2.5 km in clear space, shrinking with the zone; NPC missiles follow the same rule',()=>{
  const r=rig({sites:'loot'});tickN(r.region,.2);
  const world=laneOf(r);
  const weapon={range:7500,armingRange:0,acquisitionCos:.5};
  const probe=(distance,zone='clear')=>{
    r.member.zone=zone;
    return withLanePilot(r.region,r.source,r.pilot,(lane,pilot)=>{
      const target=lane.traffic.find(s=>s.siteWreck);
      Object.assign(pilot,{x:target.x,y:target.y,z:target.z-distance,yaw:0,pitch:0});
      const from={x:pilot.x,y:pilot.y,z:pilot.z},axis={x:0,y:0,z:1};
      return {lock:findLock(lane,from,axis,weapon,[target.id],lockCapOf(pilot)),cap:lockCapOf(pilot),pilot,lane};
    });
  };
  assert.ok(world.traffic.some(s=>s.siteWreck));
  assert.equal(probe(3500).lock,null,'no lock at 3.5 km');
  assert.ok(probe(2500).lock,'lock at 2.5 km');
  assert.ok(probe(2500).cap===hyperLockRangeM({zone:'clear'}) && hyperLockRangeM({zone:'lost'})<hyperLockRangeM({zone:'fading'}) && hyperLockRangeM({zone:'fading'})<hyperLockRangeM({zone:'clear'}));
  assert.equal(probe(2500,'lost').lock,null,'the zone shortens the range');
  // NPC guided launch: refused beyond the same range, flown inside it.
  r.member.zone='clear';
  const npc=distance=>withLanePilot(r.region,r.source,r.pilot,(lane,pilot)=>{
    const craft=lane.traffic.find(s=>s.siteWreck);
    Object.assign(pilot,{x:craft.x,y:craft.y,z:craft.z+distance});
    const weaponProfile={id:'dagkarMissile',primitive:'guided_projectile',speed:420,range:7500,damage:24,battery:[{id:'m',offset:[0,0,0]}]};
    const shots=lane.shots.length;
    fireTrafficWeapon(lane,craft,pilot,weaponProfile);
    return lane.shots.length-shots;
  });
  assert.equal(npc(3500),0,'an NPC cannot launch a guided missile at 3.5 km');
  assert.ok(npc(2500)>0,'it can at 2.5 km');
});

test('the lane world ticks the ordinary world: the pilot is fired on by an awake guard, and the guard is a real ship (validateShip)',()=>{
  const r=rig({sites:'loot'});tickN(r.region,.2);
  const world=laneOf(r),site=sitesOf(r.instance).find(s=>s.guarded && s.leg<=r.member.node+1);
  for(const ship of [...world.traffic,...world.raiders].filter(s=>s.siteId)) {
    const problems=validateShip(ship,{world});
    assert.deepEqual(problems?.filter?.(p=>!/flightCrew|crew/.test(String(p))) ?? [],[],ship.id);
  }
  flyTo(r,site,standoff(r,site,siteRules.wakeM-500));
  const hull=r.pilot.hull+r.pilot.shield+r.pilot.armor;
  tickN(r.region,25);
  assert.ok(r.pilot.hull+r.pilot.shield+r.pilot.armor<hull || world.shots.length>0 || world.impacts.length>0,'the guards fight');
});

test('caps hold over a whole trip: at most 9 sites with ships and 30 site ships, and a leg left behind is set aside, not lost',()=>{
  const r=rig({sites:'loot',destination:'sol'});
  tickN(r.region,.2);
  const world=laneOf(r);
  let peakSites=0,peakShips=0;
  const legs=r.instance.legs.length;
  for(let leg=0;leg<legs;leg++) {
    const z=r.instance.nodes[leg]*metresPerMilli+100,milli=z/metresPerMilli;
    r.member.s=Math.floor(milli);r.member.carry=milli-r.member.s;r.member.u=r.member.ship.x=0;r.member.v=r.member.ship.y=0;r.member.ship.z=z;
    r.member.node=leg;
    tickN(r.region,.3);
    peakSites=Math.max(peakSites,new Set([...world.traffic,...world.raiders].map(s=>s.siteId).filter(Boolean)).size);
    peakShips=Math.max(peakShips,siteShipCount(world));
    for(const site of sitesOf(r.instance))if(site.leg<leg-1 && !world.raiders.some(s=>s.siteId===site.id && !s.guardAsleep))assert.ok(!world.traffic.some(s=>s.siteId===site.id),'leg '+site.leg+' dropped at leg '+leg);
  }
  assert.ok(legs>=3,'a multi-hop trip');
  // Back at the start, the first leg's wrecks are where they were.
  r.member.s=100;r.member.carry=0;r.member.ship.z=100*metresPerMilli;r.member.node=0;tickN(r.region,.3);
  const first=sitesOf(r.instance).filter(s=>s.leg===0);
  assert.ok(first.length && first.every(site=>siteStateOf(r.instance,site.id)==='live' && world.traffic.some(s=>s.siteId===site.id)),'the wrecks of leg 0 are back');
  assert.ok(peakSites<=siteRules.maxSites && peakSites>0,'sites '+peakSites);
  assert.ok(peakShips<=siteRules.maxShips && peakShips>0,'ships '+peakShips);
});

test('a distress beacon: the green marker is the rough area far out and the exact ship inside 4 km, with one hail',()=>{
  const r=rig({sites:'loot'});tickN(r.region,.2);
  const site=sitesOf(r.instance).find(s=>siteStateOf(r.instance,s.id)==='live' && s.leg===r.member.node);
  flyTo(r,site,standoff(r,site,siteRules.distressM+2500));
  r.member.zone='clear';
  const far=transmissionOf(r.instance,r.member);
  assert.equal(far.stage,'transmission');
  assert.match(far.label,/^(Large|Small) ship$/,'the size, not yet the ship');
  const shown=sitesOf(r.instance).find(s=>s.id===far.id);
  assert.ok(Math.hypot(far.x-shown.x,far.z-shown.z)>0 && Math.hypot(far.x-shown.x,far.y-shown.y,far.z-shown.z)<=siteRules.jitterM+1,'the area is the site moved by the jitter');
  assert.deepEqual(transmissionOf(r.instance,r.member).x,far.x,'the jitter is deterministic');
  assert.ok(Number.isFinite(far.azimuth) && Number.isFinite(far.distanceM));
  const hyper=regionalState(r.region,'p').hyper;
  assert.equal(hyper.transmission.stage,'transmission');
  assert.equal(hyper.sites,undefined,'the old per-site rows are gone');
  assert.ok(hyper.lockRangeM>0);
  flyTo(r,site,standoff(r,site,siteRules.distressM-500));
  tickN(r.region,.3);
  const near=transmissionOf(r.instance,r.member);
  assert.equal(near.stage,'distress');
  assert.match(near.label,/^Automated distress signal · /);
  const exact=sitesOf(r.instance).find(s=>s.id===near.id);
  assert.deepEqual([near.x,near.y,near.z],[exact.x,exact.y,exact.z],'the exact ship');
  assert.match(regionalState(r.region,'p').hyper.hail?.text ?? '',/distress signal/i);
  r.member.hail=null;tickN(r.region,.5);
  assert.equal(r.member.hail ?? null,null,'the hail is sent once per site');
  // Out of the sensor reach (the haze shortens it): no marker.
  flyTo(r,site,{dx:siteRules.sensorM*1.5,dz:0});
  assert.equal(transmissionOf(r.instance,r.member)?.id===site.id,false);
});

test('parity: the HUD header names the route, not the system the pilot left',()=>{
  const r=rig();tickN(r.region,.2);
  const state=regionalState(r.region,'p');
  assert.match(state.systemName,/^Hyperspace · .+ → .+/);
  assert.equal(state.hyper.header,state.systemName);
});

test('the Mayday is gone: no code, content or copy of it is left in the hyperspace modules',()=>{
  const files=['hyperspace.mjs','hyperspace-lane.mjs','hyperspace-ambush.mjs','gate-pilot-transit.mjs','regional.mjs'].map(name=>fs.readFileSync(new URL('./'+name,import.meta.url),'utf8'));
  for(const text of files)assert.doesNotMatch(text,/passMayday|rescueChance|rescueHail|setEncounterChance|ambushVictim|mayday/i);
  const content=fs.readFileSync(new URL('../../content/systems/hyperspace.json',import.meta.url),'utf8');
  assert.doesNotMatch(content,/mayday|victimHulls/i);
});

test('a save taken on the lane stays transient: nothing of the lane world or its sites is saved',()=>{
  const r=rig({sites:'loot'});tickN(r.region,.5);
  assert.deepEqual(exportMember(r.region,r.pilot),{version:2,transient:true});
  const saved=JSON.stringify(exportRegionHyper(r.region));
  assert.equal(saved.includes('site'),false);
  assert.equal(saved.includes('lane'),false);
});
