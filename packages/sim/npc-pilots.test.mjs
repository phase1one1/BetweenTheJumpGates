import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {reactToAttack,trafficContacts,trafficSnapshot} from './flight-traffic.mjs';
import {commissionNpcRoutes} from './faction-fleet.mjs';
import {opposingNavies} from './npc-pilots.mjs';
import {commodityRows} from './commodity-market.mjs';
import {initializeFleets,member} from './faction-fleet.mjs';
import {encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {gateChargeSweep} from './jump-timing.mjs';
import {seedSimRandom} from './sim-random.mjs';

test('a named bulk captain exchanges cargo and cash exactly once per port call',()=>{
  const region=createRegion(),world=region.get('new_harbor'),convoy=world.fleetWaves.find(w=>w.id==='bonded-line');
  convoy.seconds=57;tick(world,.1);
  const ship=convoy.members[0];
  assert.equal(ship.manifest.deliveries,1);
  const market=commodityRows('harbor',world.marketStock.harbor);
  const unloaded=market.find(r=>r.id==='pressure-seals');
  assert.ok(unloaded.stock>unloaded.initialStock);
  const loaded=market.find(r=>r.id===ship.manifest.id);
  assert.equal(loaded.initialStock-loaded.stock,ship.cargoStock);
  assert.ok(ship.cargoStock>0 && ship.creditStock>=0);
  const before=JSON.stringify([world.marketStock,ship.manifest,ship.creditStock]);
  tick(world,.1);
  assert.equal(JSON.stringify([world.marketStock,ship.manifest,ship.creditStock]),before);
  const contact=trafficSnapshot(world).find(c=>c.id===ship.id);
  assert.match(contact.freight,/crates of /);assert.ok(contact.captain);
  // A legacy world's missing routes are commissioned without duplicating ships already away at another port.
  const destination=region.get('epsilon');
  world.fleetWaves.splice(world.fleetWaves.indexOf(convoy),1);
  destination.fleetWaves.push(convoy);
  commissionNpcRoutes(region);
  assert.equal(world.fleetWaves.some(w=>w.id==='bonded-line'),false);
});

test('a bulk freighter breaks formation and crosses an actual gate under escort protection',()=>{
  const region=createRegion(),w=region.get('new_harbor');tickRegion(region,.1);
  const wave=w.fleetWaves.find(g=>g.id==='bonded-line'),[freighter,escort]=wave.members;
  addPilot(w,'raider','Raider');addPilot(w,'wing','Support');
  for(const [i,p] of [...w.pilots.values()].entries())Object.assign(p,{x:freighter.x+30*i,y:freighter.y,z:freighter.z+120});
  const player=w.pilots.get('raider'),wing=w.pilots.get('wing');
  const before=freighter.cargoStock,gate=w.gate;
  reactToAttack(w,freighter,player,1e6);
  reactToAttack(w,freighter,player,1e6);
  assert.equal(escort.aggressor,player.id);
  assert.ok(!wave.members.includes(freighter),'the freighter leaves the convoy');
  assert.ok(w.fleetWaves.some(route=>route.escapeApproach && route.members.includes(freighter)));
  assert.equal(trafficSnapshot(w).find(x=>x.id===freighter.id).status,'Withdrawing to the jumpgate');
  player.docked=true;
  const dist=()=>Math.hypot(freighter.x-gate.x,freighter.y-gate.y,freighter.z-gate.z);
  const start=dist();tickRegion(region,.2);
  assert.ok(dist()<start);assert.equal(escort.aggressor,wing.id);
  const destination=region.get(wave.destinationSystemId);
  let incoming,heldContact=false,escortFired=false;
  for(let i=0;i<1800 && !incoming;i++){// 3 minutes: the convoy now starts from wherever the turned gate's lane puts it
    tickRegion(region,.1);
    heldContact ||= trafficSnapshot(w).some(x=>x.id===freighter.id && x.phase==='departing' && dist()<500);
    escortFired ||= w.shots.some(shot=>shot.ownerId===escort.id);
    incoming=trafficContacts(destination).find(c=>c.id===freighter.id);
  }
  assert.ok(heldContact && escortFired && incoming,JSON.stringify({heldContact,escortFired,incoming:!!incoming,d:Math.round(dist()),status:trafficSnapshot(w).find(x=>x.id===freighter.id)?.phase}));
  assert.equal(incoming.cargoStock,before);
  assert.equal(trafficContacts(w).some(c=>c.id===freighter.id),false);
});

test('border warships exchange real fire while neutral Babylon 5 remains a diplomatic port',()=>{
  const region=seedSimRandom(createRegion(),1),world=region.get('kar_desh_belt');
  region.missionGraph={year:2259,flags:{},resolved:[],completed:[]}; // the Centauri-Narn war (content/systems/belligerents.json) starts in 2259
  // Start with the ambient outlaw convoy away. Give the real Centauri
  // picket an arrival slot and leave the native Narn patrol on station.
  const picket=world.fleetWaves.find(w=>w.id==='border-picket');
  const patrol=world.fleetWaves.find(w=>w.standing && w.faction==='narn');
  assert.ok(picket && patrol);
  world.fleetWaves=world.fleetWaves.filter(w=>w.id!=='fleet-kar_desh_belt');
  Object.assign(picket,{seconds:-gateChargeSweep-.35,gatePhase:'arrival'});
  assert.equal(opposingNavies('epsilon','narn','centauri',true),false);
  const start=trafficContacts(world);
  assert.ok(start.every(c=>!c.id.startsWith('border-picket')));
  let impact;
  for(let i=0;i<600 && !impact;i++){
    tickRegion(region,.1);
    impact=world.impacts.find(e=>picket.members.some(ship=>ship.id===e.ownerId) &&
      patrol.members.some(ship=>ship.id===e.targetId) && ['armor','shield','hull'].includes(e.layer));
  }
  assert.ok(impact);
  const victim=trafficContacts(world).find(c=>c.id===impact.targetId);
  assert.ok(victim.hull+victim.shield+victim.armor<victim.maxHull+victim.maxShield+victim.maxArmor);
  assert.equal(region.get('epsilon').fleetWaves.some(w=>w.members.some(c=>c.npcTarget)),false);
});

test('an attacked freighter finishes arriving before turning back toward the gate',()=>{
  const region=createRegion(),w=region.get('new_harbor');
  const wave=w.fleetWaves.find(g=>g.id==='bonded-line'),[ship,escort]=wave.members;
  Object.assign(wave,{seconds:.7,gatePhase:'arrival'});tick(w,.1);
  addPilot(w,'ambusher','Ambusher');
  reactToAttack(w,ship,w.pilots.get('ambusher'),1e6);
  assert.equal(escort.aggressor,'ambusher');assert.equal(wave.freightDistress,true);
  assert.equal(wave.members.includes(ship),true);
  for(let i=0;i<60 && wave.members.includes(ship);i++)tick(w,.1);
  const escape=w.fleetWaves.find(g=>g.members.includes(ship));
  assert.notEqual(escape,wave);
  assert.ok(escape.escapeApproach || escape.gatePhase==='departure');
});

test('Shadow reconnaissance enters in the war, exchanges fire, and withdraws after the campaign armistice',()=>{
  const region=createRegion(),w=region.get('silent_spire');
  // This system can roll an unarmed mineral survey. Stage an opposing naval
  // patrol on the arrival lane to exercise the wartime rules on every seed.
  const patrol=w.fleetWaves[0];
  Object.assign(patrol,{faction:'minbari',contractId:'patrol',seconds:7});
  Object.assign(patrol.members[0],{kind:'escort',hullId:'nial',name:'Minbari picket'});
  assert.equal(w.fleetWaves.some(g=>g.faction==='shadow'),false);
  region.missionGraph={year:2260,flags:{},resolved:[],completed:[]};let impact;
  for(let i=0;i<350 && !impact;i++){tickRegion(region,.1);impact=w.impacts.find(e=>(e.weaponId==='shadowRay'||e.weaponId==='shadowFighterRay') && e.layer!=='structure');}
  assert.ok(impact);
  region.missionGraph.resolved.push('ch4-into-the-fire');tickRegion(region,.1);
  assert.equal(w.fleetWaves.some(g=>g.members.some(c=>c.npcTarget)),false);
  for(let i=0;i<550 && w.fleetWaves.some(g=>g.faction==='shadow');i++)tickRegion(region,.5);
  assert.equal([...region.values()].some(sys=>sys.fleetWaves.some(g=>g.faction==='shadow')),false);
});

test('Gorash schedules one off-lane Shadow battlecrab that attacks a warship and withdraws',()=>{
  const region=createRegion(),world=region.get('gorash');
  const strikes=()=>[...region.values()].flatMap(w=>w.fleetWaves).filter(w=>w.shadowAmbush);
  assert.equal([...region.values()].flatMap(w=>w.fleetWaves).some(w=>w.id==='shadow-strike'),false);
  const anchor=resolveEncounterSite(encounterSites(world).find(site=>site.id==='off-lane'),{world,seed:'gorash-shadow-ambush'}).position;
  addPilot(world,'gorash-test','Test pilot');
  const pilot=world.pilots.get('gorash-test');Object.assign(pilot,{x:anchor[0],y:anchor[1],z:anchor[2]});
  region.missionGraph={year:2260,flags:{},resolved:[],completed:[]};
  tickRegion(region,1);
  assert.equal(strikes().length,0,'no encounter is spawned immediately');
  world.shadowAmbushClock=479;
  tickRegion(region,1);
  assert.equal(strikes().length,1);
  const [wave]=strikes(),craft=wave.members[0];
  assert.equal(craft.hullId,'shadow-vessel');
  const target=[...world.traffic,...world.ambientTraffic,...world.fleetWaves.flatMap(group=>group.members)].find(ship=>ship.id===craft.npcTarget);
  assert.ok(target && target.hullId!=='shadow-vessel','the battlecrab selects an opposing warship');
  assert.ok(world.fleetWaves.some(group=>group.standing&&group.members.includes(target)),'the target is an ordinary regional patrol');
  assert.ok(Math.hypot(craft.x-anchor[0],craft.y-anchor[1],craft.z-anchor[2])<2200,'spawn starts just outside the Gorash off-lane site');
  reactToAttack(world,craft,pilot,1e6,false);
  assert.equal(craft.aggressor,pilot.id,'the battlecrab still answers pilot fire');
  assert.equal(wave.shadowAmbush.targetId,target.id,'the scheduled warship remains assigned during the defense');
  craft.aggressor=null;craft.alertSeconds=0;craft.npcTarget=target.id;
  const initialRange=Math.hypot(craft.x-target.x,craft.y-target.y,craft.z-target.z);
  let closestRange=initialRange,rangeAfterFive=initialRange,hit=false;
  for(let i=0;i<45;i++){
    tickRegion(region,1);
    closestRange=Math.min(closestRange,Math.hypot(craft.x-target.x,craft.y-target.y,craft.z-target.z));
    if(i===4)rangeAfterFive=Math.hypot(craft.x-target.x,craft.y-target.y,craft.z-target.z);
    hit ||= world.impacts.some(event=>event.weaponId==='shadowSlicer'&&event.layer!=='structure');
  }
  assert.ok(rangeAfterFive<initialRange-200,'the battlecrab closes at least 40 m/s during its first five seconds');
  assert.ok(closestRange<initialRange-100,'the battlecrab closes on its target');
  assert.ok(hit,'the battlecrab fires its slicer at the warship');
  assert.ok(craft.retreating || craft.destroyed,'the battlecrab breaks off after its pass');
  assert.ok(strikes().length===0 || strikes().length===1&&strikes()[0]===wave,'one withdrawal cannot trigger a replacement');
});

test('Gorash does not schedule a Shadow ambush outside the open war',()=>{
  const region=createRegion(),world=region.get('gorash');
  const anchor=resolveEncounterSite(encounterSites(world).find(site=>site.id==='off-lane'),{world,seed:'gorash-shadow-ambush'}).position;
  const patrol=member('gorash-narn-peacetime','gquan','Gorash G’Quan');
  Object.assign(patrol,{x:anchor[0]+1800,y:anchor[1],z:anchor[2],fleetFaction:'narn',faction:'narn'});
  world.traffic.push(patrol);addPilot(world,'gorash-peacetime-test','Test pilot');
  world.shadowAmbushClock=480;region.missionGraph={year:2258,flags:{},resolved:[],completed:[]};
  tickRegion(region,1);
  assert.equal(world.fleetWaves.some(wave=>wave.shadowAmbush),false);
});

test('an active Gorash pass withdraws when the Shadow war ends',()=>{
  const region=createRegion(),world=region.get('gorash');
  addPilot(world,'gorash-armistice-test','Test pilot');
  region.missionGraph={year:2260,flags:{},resolved:[],completed:[]};world.shadowAmbushClock=479;
  tickRegion(region,1);
  const wave=world.fleetWaves.find(entry=>entry.shadowAmbush);
  assert.ok(wave);
  region.missionGraph.resolved.push('ch4-into-the-fire');tickRegion(region,.5);
  assert.equal(world.shadowWar,false);
  assert.equal(wave.members[0].retreating,true);
});

test('a restored legacy Gorash strike is marked to retire instead of looping',()=>{
  const region=createRegion(),world=region.get('gorash'),legacy=world.fleetWaves[0];
  legacy.id='shadow-strike';legacy.crossings=2;
  initializeFleets(world);
  assert.equal(legacy.retireAfter,2);
});
