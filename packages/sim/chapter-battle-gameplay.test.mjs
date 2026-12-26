import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shadowWarActive} from './campaign-era.mjs';
import {battleIntel} from './battle-intel.mjs';
import {strikeContact,strikeNpcResponse} from './combat-strike.mjs';
import {opposingFactions,stampWorldWar} from './faction-war.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {gatePoint} from './gate-frame.mjs';
import {gateExitDistance} from './jump-timing.mjs';
import {routeMusterActive} from './route-battle-state.mjs';
import {routeClashPair,routeScene} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';
import {advanceClashes} from './fleet-ops.mjs';
import {missionHailsFor} from './mission-hails.mjs';

const frame=1/10;
const liveWaves=world=>world.fleetWaves.filter(wave=>wave.clashId!==undefined);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function battleSystem(systemId,year,{flags={},resolved=[],seed=1}={}){
  const world=createWorld(systemId);
  const region=new Map([[systemId,world]]);
  region.missionGraph={year,flags,resolved,completed:[]};
  worldRegions.set(world,region);
  seedSimRandom(world,seed);
  refreshWorld(world);
  tick(world,frame);
  return world;
}

function refreshWorld(world){
  const region=worldRegions.get(world),{year,flags}=region.missionGraph;
  world.shadowWar=shadowWarActive(region);
  stampWorldWar(world,year,flags,world.shadowWar);
}

function observer(world,id='observer'){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{x:world.gate.x+250,y:world.gate.y+150,z:world.gate.z-500,legalId:'seat-'+id});
  return pilot;
}

function watchRoute(world){
  const pilot=observer(world);
  const port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  assert.ok(port,`${world.systemId} has an orbital trade route`);
  const gate=gatePoint(world.gate,0,0,-gateExitDistance);
  Object.assign(pilot,{x:(gate.x+port.x)/2,y:(gate.y+port.y)/2,z:(gate.z+port.z)/2,
    yaw:Math.atan2(port.x-gate.x,port.z-gate.z)});
  return pilot;
}

const engagements=[
  {id:'commerce-raid',year:2258,systemId:'vesari_gate',sides:['earth','outlaw'],name:'Earth trade convoy against Raiders',convoy:true},
  {id:'border-reprisal',year:2258,systemId:'ragesh',sides:['centauri','narn'],name:'Centauri–Narn border skirmish'},
  {id:'convoy-interception',year:2259,systemId:'selari_crossing',sides:['centauri','narn'],name:'wartime convoy interception',convoy:true},
  {id:'evacuation-flight',year:2259,systemId:'gthar_approach',sides:['centauri','narn'],name:'Narn evacuation',convoy:true},
  {id:'league-defense',year:2260,systemId:'zhabar',sides:['shadow','drazi'],name:'Shadow attack on League shipping'},
  {id:'relief-defense',year:2260,systemId:'zagros',sides:['shadow','rangers'],name:'Ranger relief under Shadow attack',convoy:true},
  {id:'ancient-crossfire',year:2261,systemId:'zagros',sides:['shadow','vorlon'],name:'Shadows against Vorlons'},
  {id:'defector-flight',year:2261,systemId:'proxima',sides:['earth','rangers'],name:'Earth loyalists against defectors',resolved:['ch4-into-the-fire']},
  {id:'relief-freighter-ambush',previous:'drazi-counterpiracy',year:2261,systemId:'zagros',sides:['drazi','unidentified'],
    name:'Unidentified beam ambush on Pak’ma’ra relief',unidentified:true,convoy:true,
    flags:{'canon.ancientsDeparted':true,'canon.earthLiberated':true}},
  {id:'ranger-beam-intercept',previous:'ranger-counterpiracy',year:2261,systemId:'zagros',sides:['rangers','unidentified'],
    name:'Ranger interception of a beam ship',unidentified:true,flags:{'canon.ancientsDeparted':true}},
  {id:'shipping-attack',year:2262,systemId:'zhabar',sides:['drazi','outlaw'],name:'Unidentified shipping attack',unidentified:true,convoy:true},
  {id:'alliance-crisis',year:2262,systemId:'zhabar',sides:['centauri','drazi'],name:'Alliance against Centauri',resolved:['ch5-movements']},
];

function openBattle(scene){
  for(let seed=1;seed<=24;seed++){
    const world=battleSystem(scene.systemId,scene.year,{...scene,seed});
    if(scene.previous)world.clash.row=scene.previous;
    assert.equal(routeClashPair(world)?.id,scene.id);
    const pilot=watchRoute(world);
    for(let i=0;i<15 && world.clash.phase!=='live';i++)tick(world,frame);
    if(world.clash.phase!=='live')continue;
    assert.equal(world.clash.row,scene.id);
    const waves=liveWaves(world);
    assert.deepEqual(waves.map(wave=>wave.faction).sort(),scene.sides.slice().sort());
    return {world,pilot,waves,seed};
  }
  assert.fail('No route battle admitted in 24 seeded visits to '+scene.systemId);
}

for(const scene of engagements){
  test(`${scene.year} ${scene.name} yields live combat without pilot fire`,t=>{
    const {world,pilot,waves,seed}=openBattle(scene);
    const cargo=waves.flatMap(wave=>wave.members).find(ship=>ship.kind==='freighter');
    const startToGate=cargo?distance(cargo,world.gate):0;
    if(scene.convoy)assert.ok(cargo,'the formation carries the promised cargo ship');
    if(scene.unidentified){
      assert.match(pilot.encounterHail.text,/unidentified/i);
      assert.doesNotMatch(pilot.encounterHail.text,/Drakh|Shadow|Centauri/i);
    }
    const side=new Map(waves.flatMap(wave=>wave.members.map(ship=>[ship.id,wave.faction])));
    const starting=new Map(waves.flatMap(wave=>wave.members.map(ship=>[ship.id,{x:ship.x,y:ship.y,z:ship.z}])));
    const moving=()=>waves.some(wave=>wave.members.some(ship=>starting.has(ship.id)&&distance(ship,starting.get(ship.id))>100));
    const firing=new Set();
    let usedBeam=false;
    let crossHit,freighterTargeted=false,gateProgress=false,elapsed=0;
    for(let i=0;i<650;i++){
      tick(world,frame);
      elapsed+=frame;
      for(const shot of world.shots)if(side.has(shot.ownerId))firing.add(side.get(shot.ownerId));
      usedBeam||=world.shots.some(shot=>side.get(shot.ownerId)==='unidentified'&&shot.primitive==='beam');
      crossHit??=world.impacts.find(hit=>side.has(hit.ownerId)&&side.has(hit.targetId)&&side.get(hit.ownerId)!==side.get(hit.targetId));
      if(cargo){
        freighterTargeted||=waves.some(wave=>wave.members.some(ship=>ship.npcTarget===cargo.id));
        gateProgress||=distance(cargo,world.gate)<startToGate-100;
      }
      assert.ok(waves.every(wave=>wave.members.every(ship=>ship.aggressor!==pilot.id)),'neutral spectator targeted by clash fleet');
      if(crossHit&&firing.size===2&&moving()&&(!cargo||gateProgress&&freighterTargeted))break;
    }
    t.diagnostic(`${world.clash.row} seed ${seed}: ${scene.sides.join(' vs ')}; ${firing.size} firing sides; ${crossHit?'opposing impact':'no opposing impact'} by ${elapsed.toFixed(1)} s`);
    assert.ok(moving(),'at least one combatant moved more than 100 m');
    assert.equal(firing.size,2,'both sides used real weapons');
    assert.ok(crossHit,'a real shot impacted an opposing ship');
    if(scene.previous)assert.ok(usedBeam,'the unidentified ship used its beam');
    if(scene.convoy){
      assert.ok(freighterTargeted,'the attackers pursue the promised transport');
      assert.ok(gateProgress,'the transport flies toward the gate under fire');
    }
    assert.equal(pilot.account.encounterHistory,undefined);
  });
}

test('all chapter scenes have distinct context for an escort hit heard by a nearby witness',()=>{
  const lines=new Set();
  for(const scene of engagements){
    const {world,pilot,waves}=openBattle(scene);
    const attacker=waves.find(wave=>wave.faction===routeScene(scene.id).a).members[0];
    const escort=waves.find(wave=>wave.faction!==attacker.fleetFaction).members[0];
    // Far off, the two sides only trade fire: combat radio starts once a pilot is close.
    if(routeMusterActive(world)){
      Object.assign(pilot,{x:escort.x,y:escort.y+400,z:escort.z});
      tick(world,frame);
      assert.equal(routeMusterActive(world),false,scene.id);
    }
    const region=worldRegions.get(world);
    region.clock=()=>pilot.encounterHail.expiresAt-14000;
    assert.equal(missionHailsFor(region,pilot).length,1);
    for(const wave of waves)for(const ship of wave.members)ship.npcTarget=null;
    strikeNpcResponse(world,escort.id,attacker,attacker,{...fleetWeapons.furyPulse,damage:2},0,attacker);
    advanceClashes(world,6,{});
    const line=missionHailsFor(region,pilot).find(hail=>hail.id.endsWith('-chatter-1'));
    assert.ok(line,scene.id);
    assert.equal(line.event,'cover',scene.id);
    assert.match(line.text,/hit/i);
    assert.equal(lines.has(line.text),false,scene.id);
    lines.add(line.text);
    assert.equal(pilot.account.encounterHistory,undefined);
  }
});

test('verified intervention in a live evacuation settles once and ignores a bystander',()=>{
  const {world,pilot,waves}=openBattle(engagements.find(scene=>scene.id==='evacuation-flight'));
  const bystander=observer(world,'bystander');
  const attacker=waves.find(wave=>wave.faction==='centauri').members.find(ship=>ship.kind==='escort');
  assert.ok(attacker);
  sustainHit(world,pilot,attacker);
  finishBattle(world);
  assert.equal(pilot.account.missionStanding.narn,2);
  assert.equal(pilot.account.missionStanding.centauri,-1);
  assert.equal(pilot.account.encounterHistory.length,1);
  assert.equal(bystander.account.encounterHistory,undefined);
  for(let i=0;i<20;i++)tick(world,frame);
  assert.equal(pilot.account.encounterHistory.length,1);
});

function sustainHit(world,pilot,attacker){
  const damage=.18*(attacker.maxHull+attacker.maxArmor+attacker.maxShield);
  const fire=()=>strikeContact(world,attacker,pilot.id,{...fleetWeapons.furyPulse,damage},0,{},attacker,pilot.account,pilot.legalId);
  fire();
  for(let i=0;i<15;i++)tick(world,frame);
  fire();
}

function finishBattle(world){
  for(let i=0;i<2600 && world.clash.phase==='live';i++)tick(world,frame);
  assert.equal(world.clash.phase,'idle');
}

test('a pilot who protects Alliance shipping earns Drazi standing without identifying the attackers',()=>{
  const {world,pilot,waves}=openBattle(engagements.find(scene=>scene.id==='shipping-attack'));
  sustainHit(world,pilot,waves.find(wave=>wave.faction==='outlaw').members[0]);
  finishBattle(world);
  assert.equal(pilot.account.missionStanding.drazi,2);
  assert.equal(pilot.account.missionStanding.outlaw,undefined);
  const receipt=pilot.account.encounterHistory[0];
  assert.match(JSON.stringify(receipt),/Drazi/);
  assert.doesNotMatch(JSON.stringify(receipt),/outlaw|Drakh|Shadow|Centauri/i);
});

test('a pilot aiding the Ranger interception gets a factual report and Ranger standing',()=>{
  const {world,pilot,waves}=openBattle(engagements.find(scene=>scene.id==='ranger-beam-intercept'));
  const region=worldRegions.get(world);
  const liveReport=battleIntel(region,pilot,world,[])[world.systemId];
  assert.equal(liveReport.state,'active');
  assert.match(liveReport.title,/White Star.*unidentified/i);
  const attacker=waves.find(wave=>wave.faction==='unidentified').members[0];
  sustainHit(world,pilot,attacker);
  finishBattle(world);
  assert.equal(pilot.account.missionStanding.ranger,2);
  assert.equal(pilot.account.missionStanding.unidentified,undefined);
  assert.equal(pilot.account.encounterHistory.length,1);
  const report=region.missionGraph.localEffects.at(-1).incident;
  assert.match(report.headline,/Ranger interception of an unidentified beam ship/i);
  const publicResult=JSON.stringify([liveReport,report,pilot.encounterHail,pilot.account.encounterHistory]);
  assert.doesNotMatch(publicResult,/outlaw|Drakh|Shadow|Centauri/i);
});

test('firing on both sides of a shipping attack earns no standing',()=>{
  const {world,pilot,waves}=openBattle(engagements.find(scene=>scene.id==='shipping-attack'));
  sustainHit(world,pilot,waves.find(wave=>wave.faction==='outlaw').members[0]);
  sustainHit(world,pilot,waves.find(wave=>wave.faction==='drazi').members[0]);
  finishBattle(world);
  assert.equal(pilot.account.missionStanding?.drazi,undefined);
  assert.equal(pilot.account.encounterHistory,undefined);
});

test('Babylon 5 and quarantined Markab never schedule a background battle during campaign years',()=>{
  for(const year of [2258,2259,2260,2261,2262])for(const systemId of ['epsilon','markab']){
    const world=battleSystem(systemId,year);
    observer(world);
    world.clash.timer=0;
    for(let i=0;i<160;i++)tick(world,frame);
    assert.equal(world.clash.phase,'idle',`${systemId} ${year}`);
    assert.equal(liveWaves(world).length,0);
    if(systemId==='epsilon')assert.equal(opposingFactions(world,'centauri','narn'),false);
  }
});

test('a story clash disbands an already active relief fight',()=>{
  const {world,pilot}=openBattle(engagements.find(scene=>scene.id==='relief-defense'));
  world.storyClash=true;
  tick(world,frame);
  assert.equal(world.clash.phase,'idle');
  assert.equal(liveWaves(world).length,0);
  assert.equal(pilot.account.encounterHistory,undefined);
});

for(const {name,id,advance} of [
  {name:'Narn surrender',id:'convoy-interception',advance:graph=>{graph.flags['canon.narnSurrender']=true;}},
  {name:'departure of the ancients',id:'ancient-crossfire',advance:graph=>{graph.flags['canon.ancientsDeparted']=true;graph.resolved.push('ch4-into-the-fire');}},
  {name:'Earth liberation',id:'defector-flight',advance:graph=>{graph.flags['canon.earthLiberated']=true;}},
  {name:'Centauri withdrawal',id:'alliance-crisis',advance:graph=>{graph.flags['canon.centauriWithdrawn']=true;}},
])test(`${name} stands down the existing live battle`,()=>{
  const {world,pilot}=openBattle(engagements.find(scene=>scene.id===id));
  advance(worldRegions.get(world).missionGraph);
  refreshWorld(world);
  tick(world,frame);
  assert.equal(world.clash.phase,'idle');
  assert.equal(world.clash.log.at(-1)?.reason,'stand down');
  assert.equal(liveWaves(world).length,0);
  assert.equal(pilot.account.encounterHistory,undefined);
});
