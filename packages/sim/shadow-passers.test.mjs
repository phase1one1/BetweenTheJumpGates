// Shadow ships outside the story (owner 2026-12-28: "they should be destructible. But you wouldn't want to mess with them because they will kill
// you"). Real content, real region, real entry points: a real lane, the ordinary hits and the ordinary tick.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {addPilot} from './flight.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {strikeNpcResponse} from './combat-strike.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,sitesOf,siteStateOf} from './hyperspace-sites.mjs';
import {inHyper} from './hyperspace.mjs';
import {laneMetres} from './hyperspace-lane.mjs';
import {eachLaneWorld,laneWorldOf} from './hyperspace-lane-world.mjs';
import {advanceDarkContact,darkContactRange} from './dark-contact.mjs';
import {darkRules} from './shadow-passers.mjs';
import {advanceBoarding,boardPirate,boardingTargets} from './boarding.mjs';
import {captainTiers} from './npc-captains.mjs';
import {outfitFaction} from './loot-sources.mjs';
import {drawItem} from '../../apps/server/reward-ledger.mjs';
import {validateShip} from './ship-invariants.mjs';

const step=1/30;
after(()=>{forceAmbush(null);forceSites(null);});
function lane({ambush='none',sites=null,ids=['a']}={}) {
  forceAmbush(ambush);forceSites(sites);
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2260;
  for(const id of ids)joinRegion(region,id,id.toUpperCase());
  tickRegion(region,step);
  const source=region.get('epsilon'),pilots=ids.map(id=>source.pilots.get(id));
  for(const pilot of pilots){assert.equal(plotCourse(source,pilot.id,{destination:'gorash'}),true);placeAtSlot(source,pilot);pilot.gateStage.staged=true;}
  for(let i=0;i<40/step && !pilots.every(inHyper);i++)tickRegion(region,step);
  const instance=region.hyper.instances[pilots[0].hyper.instance];
  const run=(seconds,each)=>{for(let i=0;i<seconds/step;i++){each?.();tickRegion(region,step);}};
  const world=()=>laneWorldOf(instance);
  const put=(pilot,at)=>{const m=pilot.hyper;Object.assign(m.ship,{x:at.x,y:at.y,vx:0,vy:0,vz:0,speed:0});m.u=at.x;m.v=at.y;m.s=Math.floor(at.z/4);m.carry=0;m.longitudinalOffsetM=0;};
  const find=pick=>[...world().traffic,...world().raiders].find(pick);
  return {region,source,pilots,pilot:pilots[0],instance,world,run,put,find};
}
// A pilot's shot, the way every beam and round lands (combat-strike.mjs), `times` over.
const fire=(world,pilot,ship,times=1)=>{for(let i=0;i<times && ship.hull>0;i++)strikeNpcResponse(world,pilot.id,ship,ship,{...fleetWeapons.omegaLaser,id:'omegaLaser'},100,{x:ship.x,y:ship.y,z:ship.z},null);};
const total=pilot=>pilot.hull+pilot.armor+pilot.shield;

test('the vessel that flies over takes no notice until it is fired on; then it hunts, and it can kill an ordinary captain',()=>{
  const r=lane({ambush:'sighting'});let ship;
  for(let i=0;i<30/step && !ship;i++){r.run(step);ship=r.find(item=>item.flyover);}
  assert.ok(ship);assert.deepEqual(validateShip(ship,r.world()) ?? [],[]);
  assert.ok(!ship.invulnerable && ship.name==='Unresolved contact','a civilian does not know what it is');
  r.run(2);assert.equal(ship.aggressor,null);
  const here=()=>({x:3000,y:0,z:laneMetres(r.pilot.hyper)});
  const spot=here();r.put(r.pilot,spot);Object.assign(ship,{x:spot.x,y:spot.y,z:spot.z+900});
  fire(r.world(),r.pilot,ship);r.run(.1);
  assert.ok(r.world().raiders.includes(ship) && !r.world().traffic.includes(ship) && ship.aggressor==='a','it turned on the pilot');
  assert.ok(trafficWeapon(ship).damage>fleetWeapons.shadowSlicer.damage*1.5);
  const before=total(r.pilot);let dead=null;
  for(let t=0;t<90 && dead===null;t+=step){if(inHyper(r.pilot))r.put(r.pilot,spot);r.run(step);if(r.pilot.trainingRecoverySeconds>0 || !inHyper(r.pilot))dead=t;}
  assert.ok(dead!==null,'a pilot who sits still is destroyed: '+Math.round(before)+' to '+Math.round(total(r.pilot)));
});

test('a pilot who rides on along the beam does not get away from it',()=>{
  const r=lane({ambush:'sighting'});let ship;
  for(let i=0;i<30/step && !ship;i++){r.run(step);ship=r.find(item=>item.flyover);}
  r.run(3);fire(r.world(),r.pilot,ship);
  const before=total(r.pilot),range=()=>Math.hypot(ship.x-r.pilot.hyper.u,ship.y-r.pilot.hyper.v,ship.z-laneMetres(r.pilot.hyper));
  let hurt=0,far=0,after=0;
  r.run(14,()=>{after+=step;if(!inHyper(r.pilot) || r.pilot.trainingRecoverySeconds>0)return;hurt=Math.max(hurt,before-total(r.pilot));if(after>3)far=Math.max(far,range());});
  assert.ok(far>0 && far<2500,'it fell back to '+Math.round(far)+' m');assert.ok(hurt>0,'and it hits');
});

// Two pilots beside the vessel of a lane site, awake or not.
function besideVessel() {
  const r=lane({sites:'shadow',ids:['a','b']}),site=sitesOf(r.instance).find(item=>item.kind==='shadow');
  for(const pilot of r.pilots){pilot.hyper.node=site.leg;r.put(pilot,{x:site.x+5000,y:site.y,z:site.z});}
  r.run(.2);
  assert.equal(siteStateOf(r.instance,site.id),'live');
  const ship=r.find(item=>item.siteId===site.id);assert.ok(ship && !ship.invulnerable);
  const sealed=[];r.world().sealLoot=(pilot,options)=>{sealed.push([pilot.id,options]);};
  return {...r,site,ship,sealed};
}
const cripple=(world,pilot,ship)=>{for(let i=0;i<900 && !ship.disabled && ship.hull>0;i++)strikeNpcResponse(world,pilot.id,ship,ship,{...fleetWeapons.omegaLaser,id:'omegaLaser',damage:60},20,{x:ship.x,y:ship.y,z:ship.z},null);};

test('one that is blown up gives nothing: no other ship pays for that either',()=>{
  const r=besideVessel(),purse=r.pilots.map(pilot=>pilot.account.credits);
  fire(r.world(),r.pilot,r.ship,200);
  assert.ok(r.ship.destroyed && r.ship.hull<=0);
  r.run(1);
  assert.deepEqual(r.pilots.map((pilot,i)=>pilot.account.credits-purse[i]),[0,0]);assert.equal(r.sealed.length,0);
  assert.equal(siteStateOf(r.instance,r.site.id),'done');
});

test('it is disabled and boarded like any ship: it stops hunting, the pilots share the credits and each gets a roll',()=>{
  const r=besideVessel(),{ship,site,sealed}=r;
  r.put(r.pilot,{x:site.x+800,y:site.y,z:site.z});r.run(.5);
  eachLaneWorld(r.region,world=>cripple(world,r.pilot,ship));
  assert.ok(ship.disabled && ship.hull>0 && !ship.destroyed);
  r.run(8);
  assert.ok(r.world().traffic.includes(ship) && !r.world().raiders.includes(ship));
  assert.ok(Math.hypot(ship.vx,ship.vy,ship.vz)<.5,'it lies still');assert.equal(ship.aggressor,null);
  assert.equal(siteStateOf(r.instance,site.id),'live','its marker stays until it has been boarded');
  const near={x:ship.x,y:ship.y+60,z:ship.z},board=(seconds,order)=>{
    for(let i=0;i<seconds/step;i++){r.put(r.pilot,near);tickRegion(r.region,step);eachLaneWorld(r.region,world=>{if(i===0)boardPirate(world,r.pilot,order);advanceBoarding(world);});}};
  board(.1,{action:'hijack',targetId:ship.id});
  assert.equal(ship.boardingState,'disabled','nobody takes it home');
  r.world().randomPrize=()=>0;
  const purse=r.pilots.map(pilot=>pilot.account.credits);
  board(6,{action:'plunder',targetId:ship.id});
  assert.equal(ship.boardingState,'plundered');
  const paid=r.pilots.map((pilot,i)=>pilot.account.credits-purse[i]);
  assert.ok(paid[0]>0 && Math.abs(paid[0]-paid[1])<=1);
  assert.deepEqual(sealed.map(row=>row[0]).sort(),['a','b']);
  assert.ok(sealed.every(([,options])=>options.faction==='shadow' && options.ownUniques));
  assert.equal(ship.lootManifest.cargo[0].quantity,0,'no crates that a freighter would carry');
  r.run(.1);assert.equal(siteStateOf(r.instance,site.id),'done');
});

test('its odds are those of the best capital ship crews, a scout’s are lower, and a Unique is always of Shadow make',()=>{
  const {ancient,champion}=captainTiers;
  assert.ok(ancient.uniquePercent<=champion.uniquePercent && ancient.rarePercent<=champion.rarePercent);
  assert.ok(darkRules.scout.odds.Unique<ancient.uniquePercent);
  for(let i=0;i<200;i++){
    const bytes=Buffer.alloc(32);bytes.writeUInt32BE(0xffffffff,0);bytes.writeUInt32BE(Math.floor((i+.5)/200*0x100000000),4);
    const item=drawItem(bytes,{family:'boarding',key:'x',captainTier:'ancient',salvageRole:'heavy',faction:'shadow',ownUniques:true});
    assert.equal(item.rarity,'Unique');assert.equal(outfitFaction(item),'Shadow');
  }
});

test('the contact at the edge of scan can be caught, turns on whoever fires, and gives up when it has lost them',()=>{
  const region=createRegion(),state=initializeMissionSystem(region,[]);state.year=2261;
  const world=region.get('gorash');addPilot(world,'a','A');
  const pilot=world.pilots.get('a');Object.assign(pilot,{docked:false,portId:null,x:100,y:0,z:200});
  for(let t=0;t<7200 && !world.darkContacts?.length;t++)advanceDarkContact(world,1);
  const contact=world.darkContacts[0],gap=()=>Math.hypot(contact.x-pilot.x,contact.y-pilot.y,contact.z-pilot.z);
  assert.ok(Math.abs(gap()-darkContactRange)<320);
  let seconds=0;
  for(;seconds<44 && gap()>800;seconds++){const d=gap();for(const axis of ['x','y','z'])pilot[axis]+=(contact[axis]-pilot[axis])/d*420;advanceDarkContact(world,1);}
  assert.ok(gap()<=800 && seconds>10,'caught after '+seconds+' s');
  for(let i=0;i<5;i++)advanceDarkContact(world,1);
  assert.ok(world.darkContacts.includes(contact),'it does not vanish under the pilot’s nose');
  fire(world,pilot,contact);
  let moved=0;advanceDarkContact(world,.1,()=>{moved++;});
  assert.ok(contact.roused && contact.aggressor==='a' && moved===1 && trafficWeapon(contact));
  pilot.x+=darkRules.loseM+5000;advanceDarkContact(world,.1);advanceDarkContact(world,.1);
  assert.ok(!world.darkContacts.includes(contact));
});

test('a contact that is crippled in normal space drifts there as a prize, and is no ship to keep',()=>{
  const region=createRegion(),state=initializeMissionSystem(region,[]);state.year=2261;
  const world=region.get('gorash');addPilot(world,'a','A');
  const pilot=world.pilots.get('a');Object.assign(pilot,{docked:false,portId:null,x:9000,y:4000,z:200});
  for(let t=0;t<7200 && !world.darkContacts?.length;t++)advanceDarkContact(world,1);
  const contact=world.darkContacts[0];
  cripple(world,pilot,contact);
  assert.ok(contact.disabled && !world.darkContacts.includes(contact) && world.traffic.includes(contact));
  assert.ok(boardingTargets(world).includes(contact));
  const heat=JSON.stringify(pilot.account.localHeat ?? {});
  Object.assign(contact,{vx:0,vy:0,vz:0});Object.assign(pilot,{x:contact.x,y:contact.y+40,z:contact.z,speed:0});
  boardPirate(world,pilot,{action:'hijack',targetId:contact.id});
  assert.equal(contact.boardingState,'disabled');assert.match(pilot.account.lawNotice,/prize/);
  boardPirate(world,pilot,{action:'plunder',targetId:contact.id});
  assert.equal(contact.boardingState,'boarding');
  assert.equal(JSON.stringify(pilot.account.localHeat ?? {}),heat,'nobody calls it a crime');
});
