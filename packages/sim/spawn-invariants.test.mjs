// Spawn validator. Every way a ship enters a world is exercised with real content and each resulting ship is run through
// validateShip (ship-invariants.mjs). A new spawn path should be added here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,tickRegion,joinRegion,plotCourse,locate} from './regional.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {inHyper} from './hyperspace.mjs';
import {validateShip} from './ship-invariants.mjs';
import {applyMissionEffect} from './mission-scenarios.mjs';
import {captainTiers} from './npc-captains.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {launchBountyHunters,launchPsiWing,launchStandingHunt} from './bounty-hunters.mjs';
import {huntBands,huntSenders} from './standing-hunters.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {seasonTheme} from './encounter-seasons.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,markSite,sitesOf} from './hyperspace-sites.mjs';
import {laneWorldOf} from './hyperspace-lane-world.mjs';
import {spawnSite} from './hyperspace-site-ships.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {fleetFits,commissionNpcRoutes,member,convoyUnderFire} from './faction-fleet.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {earthWreckIds} from './earth-wreck.mjs';
import {hullBound} from './compound-sweep.mjs';
import {planetKillerEmitters,planetKillerFingers,planetKillerSpines} from './shadow-planet-killer.mjs';
import {shipSales} from './flight-content.mjs';
import {hiredContacts} from './hired-contacts.mjs';
import {orderHullProblem,shipOrderItem} from './ship-orders.mjs';
import {playerFleetHulls} from './prize-hulls.mjs';
import {serviceOrder} from './port-services.mjs';
import {placeAtClashContact} from './fixtures/route-clash-contact.mjs';

const shipsOf=world=>[...(world.traffic??[]),...(world.raiders??[]),...(world.ambientTraffic??[])];
const unique=ships=>[...new Set(ships)];
function problemsIn(ships,options){
  return unique(ships).flatMap(ship=>validateShip(ship,options));
}
function assertValid(ships,label,options){
  assert.ok(ships.length>0,label+': the path produced no ships, so it checked nothing');
  assert.deepEqual(problemsIn(ships,options),[],label);
}

test('validateShip itself rejects the known bad shapes',()=>{
  const good={id:'a',kind:'raider',x:0,y:0,z:0,hull:10,maxHull:10,armor:1,maxArmor:1,shield:1,maxShield:1};
  assert.deepEqual(validateShip(good),[]);
  assert.ok(validateShip({...good,hull:NaN}).length);
  assert.ok(validateShip({...good,x:undefined}).length);
  assert.ok(validateShip({...good,kind:''}).length);
  assert.ok(validateShip({...good,shield:5}).length,'a pool above its maximum');
  assert.ok(validateShip({...good,boardable:true}).length,'boardable without boardingAttempts');
  assert.deepEqual(validateShip({...good,boardable:true,boardingAttempts:0}),[]);
  assert.deepEqual(validateShip({...good,kind:undefined},{requireKind:false}),[]);
});

test('every standard yard fit launches as a valid hired ship without merchant stock',()=>{
  const world=createWorld('sol');
  addPilot(world,'p','Captain');
  for(const sale of shipSales){
    world.pilots.get('p').account.hires=[{id:'h1',name:sale.name,hullId:sale.hullId,loadoutId:sale.loadoutId,crates:0}];
    tick(world,1/30);
    const ships=hiredContacts(world);
    assertValid(ships,'hired '+sale.hullId);
    assert.equal(ships.length,1);
    assert.equal(ships[0].hullId,sale.hullId);
    assert.ok(!ships[0].boardable&&!ships[0].cargoStock&&!ships[0].creditStock);
  }
});

test('Gorash can spawn a valid regional Shadow battlecrab during open war',()=>{
  const region=createRegion(),world=region.get('gorash');
  addPilot(world,'ambush-observer','Ambush observer');
  region.missionGraph={year:2260,flags:{},resolved:[],completed:[]};
  world.shadowAmbushClock=479;
  tickRegion(region,1);
  const ambush=world.fleetWaves.find(wave=>wave.shadowAmbush);
  assert.ok(ambush);
  assertValid(ambush.members,'regional Shadow ambush');
});

test('carrier mounts launch valid fighter members on each supported hull',()=>{
  for(const [hullId,fit] of Object.entries(fleetFits)){
    if(!fit.fighterComplement)continue;
    const world=createWorld('sol');
    addPilot(world,'pilot','Pilot');
    const pilot=Object.assign(world.pilots.get('pilot'),{docked:false,x:15000,y:0,z:15000});
    const carrier=Object.assign(member('carrier',hullId,fit.name),{x:15000,z:14000});
    const wave={id:'patrol',faction:'earth',seconds:30,members:[carrier]};
    Object.assign(world,{fleetWaves:[wave],traffic:[],ambientTraffic:[],raiders:[],targets:[]});
    convoyUnderFire(world,carrier,pilot);
    assertValid(wave.members.filter(ship=>ship.launchedComplement),hullId+' complement');
  }
});

test('every NPC fleet wing member the planner creates, in every system',()=>{
  const region=createRegion(),members=[];
  for(const world of region.values())for(const wave of world.fleetWaves??[])members.push(...wave.members);
  assert.ok(members.length>100,'planner created '+members.length+' fleet members');
  assertValid(members,'fleet wing members');
});

test('ambient traffic, patrols, frontier raiders and respawns while the world runs',()=>{
  const region=createRegion();
  for(const id of ['epsilon','new_harbor','narn','sol']){addPilot(region.get(id),'p-'+id,'Pilot');region.get(id).pilots.get('p-'+id).docked=false;}
  const seen=new Set(),kinds=new Set();
  for(let i=0;i<90;i++){
    tickRegion(region,1);
    if(i===40)// destroyed ships respawn and fleets replace losses
      for(const world of region.values())for(const ship of shipsOf(world).slice(0,8)){ship.hull=0;ship.destroyed=true;}
    for(const world of region.values())for(const ship of [...shipsOf(world),...(world.fleetWaves??[]).flatMap(wave=>wave.members)]){seen.add(ship);kinds.add(ship.kind);}
  }
  assertValid([...seen],'world traffic');
  assert.ok(kinds.has('patrol')&&kinds.has('freighter'),'saw the patrol and merchant traffic, got '+[...kinds]);
});

test('mission spawn effects from every authored mission',t=>{
  const region=createRegion(),ships=[];
  let serial=0;
  const effectsOf=definition=>Object.values(definition.nodes).flatMap(node=>[
    ...(node.enter??[]),...(node.events??[]).flatMap(e=>e.effects??[]),...(node.branches??[]).flatMap(b=>b.effects??[]),...(node.choices??[]).flatMap(c=>c.effects??[])]);
  for(const definition of missionDefinitions)for(const effect of effectsOf(definition).filter(e=>e.type==='spawn')){
    const run={id:'run-'+ ++serial+'-'+definition.id,groups:{},receipts:[],members:[]};
    // Every spawn path: chance forced on, and a conditional (earned support) spawn spawned as if its `when` held.
    applyMissionEffect(region,{flags:{},year:2260,completed:[]},run,{...effect,chance:1,when:undefined},'spawn:'+serial);
    const world=region.get(effect.systemId);
    ships.push(...world.traffic.filter(ship=>ship.missionRun===run.id));
  }
  assert.ok(ships.length>20,'spawned '+ships.length+' mission ships');
  const problems=problemsIn(ships);
  assert.deepEqual(problems,[],'mission spawn shape');
  // Crew tiers (owner 2026-11-28): every mission ship carries one, and its hull follows the tier (no hidden strength).
  const green=ships.filter(ship=>ship.captainTier==='green'),standard=ships.filter(ship=>ship.captainTier==='standard');
  assert.ok(ships.every(ship=>captainTiers[ship.captainTier]&&ship.damageScale===undefined),'every mission ship has a tier and no damageScale');
  assert.ok(green.length>0&&standard.length>0,'story missions use both green and standard crews');
  for(const ship of ships.filter(s=>!s.disabled))assert.equal(ship.maxHull,Math.round(Math.round(fleetFits[ship.hullId].hull*captainTiers[ship.captainTier].structure)*(ship.toughness??1)),ship.id+' hull follows its tier');
});
test('mission spawns carry boardingAttempts like every other boardable ship',()=>{
  const region=createRegion(),run={id:'run-x',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2260},run,{type:'spawn',group:'g',systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'starfury',role:'t'}],hostile:true,chance:1},'r');
  assertValid(region.get('epsilon').traffic.filter(s=>s.missionRun==='run-x'),'mission spawn');
});

test('Vorlon set-piece hulls spawned by a mission, invulnerable and ordinary (vorlon-ships.mjs)',()=>{
  const region=createRegion(),run={id:'run-vorlon',groups:{},receipts:[],members:[]};
  const hulls=['vorlon-fighter','vorlon-transport','vorlon-planet-killer'];
  applyMissionEffect(region,{flags:{},year:2261},run,{type:'spawn',group:'canon',systemId:'epsilon',position:[6000,0,6000],
    ships:hulls.map(hullId=>({hullId,role:'canon',invulnerable:true})),chance:1},'canon');
  applyMissionEffect(region,{flags:{},year:2261},run,{type:'spawn',group:'wing',systemId:'epsilon',position:[3000,0,3000],
    ships:[{hullId:'vorlon-fighter',role:'escort',count:3}],hostile:true,chance:1},'wing');
  const ships=region.get('epsilon').traffic.filter(s=>s.missionRun===run.id);
  assertValid(ships,'Vorlon mission spawns');
  assert.deepEqual(ships.filter(s=>s.missionGroup==='canon').map(s=>[s.hullId,s.invulnerable,s.boardable]),hulls.map(id=>[id,true,false]));
  assert.ok(ships.filter(s=>s.missionGroup==='wing').every(s=>!s.invulnerable&&s.hull>0));
});

test('torn Earth hull sections spawn as valid scenery, and a pilot who flies into one is stopped by it (earth-wreck.mjs)',()=>{
  const region=createRegion(),world=region.get('epsilon'),run={id:'run-wreck',groups:{},receipts:[],members:[]};
  const place=i=>[6000+i*400,3000,6000];
  earthWreckIds.forEach((hullId,i)=>applyMissionEffect(region,{flags:{},year:2259},run,{type:'spawn',group:hullId,systemId:'epsilon',position:place(i),
    ships:[{hullId,name:'Wreckage',role:'set-piece',invulnerable:true,silent:true}],hostile:false,hold:true,chance:1},hullId));
  const pieces=earthWreckIds.map(hullId=>world.traffic.find(ship=>ship.hullId===hullId));
  assertValid(pieces,'torn hull sections');
  addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');
  for(const piece of pieces){
    const boxes=shipBoxes(piece),top=Math.max(...boxes.map(b=>b.y+b.hy)),long=Math.max(...['x','z'].map(k=>Math.max(...boxes.map(b=>b[k]+b['h'+k]))-Math.min(...boxes.map(b=>b[k]-b['h'+k]))));
    assert.ok(long>=40&&long<=70,piece.hullId+' is '+long.toFixed(0)+' m long');
    // Down onto the thickest box.
    const main=boxes.reduce((a,b)=>b.hx*b.hy*b.hz>a.hx*a.hy*a.hz?b:a),health=piece.hull;
    Object.assign(pilot,{docked:false,portId:null,x:piece.x+main.x,y:piece.y+top+30,z:piece.z+main.z,yaw:0,pitch:-Math.PI/2,roll:0,vx:0,vy:-60,vz:0,speed:60,lastCollision:undefined});
    for(let i=0;i<30;i++)tickRegion(region,1/30);
    assert.equal(pilot.lastCollision?.name,'Wreckage',piece.hullId+' has a solid hull');
    assert.ok(pilot.y>piece.y+main.y,piece.hullId+' was not flown through');assert.equal(piece.hull,health);
  }
});

// A shrouded hostile (mission-shroud.mjs, chapter 5): a mortal ship that is masked until a designation unmasks it; never boardable, never invulnerable.
test('shrouded hostile hulls spawned by a mission are valid, mortal and unboardable',()=>{
  const region=createRegion(),run={id:'run-shroud',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2262},run,{type:'spawn',group:'dark',systemId:'epsilon',position:[3000,0,3000],
    ships:[{hullId:'shadow-scout',role:'strike',shrouded:true},{hullId:'dark-ship',role:'strike',shrouded:true}],hostile:true,chance:1},'dark');
  const ships=region.get('epsilon').traffic.filter(s=>s.missionRun===run.id);
  assert.equal(ships.length,2);
  assertValid(ships,'shrouded mission spawn');
  assert.ok(ships.every(s=>s.shrouded===true&&!s.invulnerable&&s.boardable===false&&s.hull>0));
});

// A withdrawing hostile (mission-withdraw.mjs, chapter 5): mortal, never boardable, carries its threshold as a finite fraction.
test('withdrawAt hostile hulls spawned by a mission are valid, mortal and unboardable',()=>{
  const region=createRegion(),run={id:'run-withdraw',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2262},run,{type:'spawn',group:'dark',systemId:'epsilon',position:[3000,0,3000],
    ships:[{hullId:'dark-ship',role:'strike',shrouded:true,withdrawAt:.3},{hullId:'shadow-scout',role:'strike',withdrawAt:.5}],hostile:true,chance:1},'dark');
  const ships=region.get('epsilon').traffic.filter(s=>s.missionRun===run.id);
  assert.equal(ships.length,2);
  assertValid(ships,'withdrawAt mission spawn');
  assert.ok(ships.every(s=>Number.isFinite(s.withdrawAt)&&s.withdrawAt>0&&s.withdrawAt<1&&!s.invulnerable&&s.boardable===false&&s.hull>0&&!s.missionWithdrawing));
});

test('canon set-piece hulls (techno-mage transport, Sun-Hawk) spawned by a story mission, and as player ships',()=>{
  const region=createRegion(),run={id:'run-canon',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2260},run,{type:'spawn',group:'g',systemId:'epsilon',position:[2000,0,2000],
    ships:[{hullId:'technomage',role:'mage',invulnerable:true},{hullId:'sun-hawk',role:'drazi',invulnerable:true}],chance:1},'r');
  const ships=region.get('epsilon').traffic.filter(s=>s.missionRun==='run-canon');
  assert.equal(ships.length,2);assert.ok(ships.every(s=>s.invulnerable&&s.boardable===false));
  assertValid(ships,'canon set-piece spawn');
  const world=createWorld('epsilon');
  for(const loadout of ['technomage-veil','sun-hawk-warship'])addPilot(world,loadout,loadout,loadout);
  const pilots=[...world.pilots.values()].filter(p=>['technomage','sun-hawk'].includes(p.hullId));
  assert.equal(pilots.length,2);
  assertValid(pilots,'canon player hulls',{requireKind:false});
});
// The player patron fighters (patron-fighters.mjs): a pilot flying each one is a valid ship with its own collision boxes.
test('a pilot in each patron fighter is a valid ship (Vorlon fighter, Shadow fighter)',()=>{
  const world=createWorld('epsilon');
  for(const loadout of ['vorlon-fighter-envoy','shadow-fighter-envoy'])addPilot(world,loadout,loadout,loadout);
  const pilots=[...world.pilots.values()];
  assert.deepEqual(pilots.map(p=>p.hullId).sort(),['shadow-fighter','vorlon-fighter']);
  assertValid(pilots,'patron fighter player hulls',{requireKind:false});
  for(const hullId of ['vorlon-fighter','shadow-fighter'])assert.ok(shipBoxes({kind:'pilot',hullId})!==shipBoxes({kind:'pilot',hullId:'unknown-hull'}),hullId+' has its own collision boxes');
});
test('every ship an order can name, delivered at a shipyard, boarded and flown by the pilot',()=>{
  const hulls=[...new Set([...shipSales.map(sale=>sale.hullId),...Object.keys(playerFleetHulls)])].filter(hull=>!orderHullProblem(hull));
  assert.ok(hulls.length>20);
  const flown=[];
  for(const hullId of hulls){
    const world=createWorld('epsilon');addPilot(world,'p','P');const pilot=Object.assign(world.pilots.get('p'),{docked:true,portId:'station'});
    if(pilot.hullId===hullId)continue;
    pilot.account.items=[shipOrderItem(hullId,'o')];
    serviceOrder(pilot,{id:1,action:'redeemCertificate',itemId:'o'},world);
    assert.equal(pilot.account.parkedShips?.length,1,hullId+': '+pilot.account.receipt);
    serviceOrder(pilot,{id:2,action:'switchHull',shipId:pilot.account.parkedShips[0].id},world);
    assert.equal(pilot.hullId,hullId,pilot.account.receipt);flown.push(pilot);
  }
  assertValid(flown,'ordered ships',{requireKind:false});
});
// The Shadow planet-killer is NPC-only: story copies spawn through the mission spawn effect with `invulnerable`.
test('the Shadow planet-killer spawns as an invulnerable story hull with its own collision proxy and is never sold',()=>{
  const region=createRegion(),run={id:'run-spk',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2261},run,{type:'spawn',group:'killer',systemId:'kar_desh_belt',position:[6000,0,6000],
    ships:[{hullId:'shadow-planet-killer',role:'strike',faction:'shadow',invulnerable:true}],hostile:true,chance:1},'r');
  const ships=region.get('kar_desh_belt').traffic.filter(s=>s.missionRun==='run-spk');
  assertValid(ships,'planet-killer spawn');
  const [ship]=ships;
  assert.equal(ship.invulnerable,true);assert.equal(ship.boardable,false);
  const offsets=fleetFits[ship.hullId].battery.map(bank=>bank.offset);
  assert.equal(offsets.length,5,'five control-junction beam emitters');
  assert.deepEqual(offsets,planetKillerEmitters);
  assert.deepEqual(offsets,planetKillerFingers.map(finger=>finger.at(-1).slice(0,3)));
  const boxes=shipBoxes(ship);
  assert.ok(boxes!==shipBoxes({kind:'raider',hullId:'unknown-hull'}),'its own collision proxy, not the generic traffic box');
  const spineReach=Math.max(...planetKillerSpines.map(spine=>Math.hypot(...spine.path.at(-1).slice(0,3))));
  assert.ok(spineReach>1300 && spineReach<1450,'the visible spines reach about 1.4 km');
  // Compare the collision hull to its spines and to the regular fleet.
  const reach=id=>hullBound(shipBoxes({kind:'escort',hullId:id}));
  const others=Object.keys(fleetFits).filter(id=>!['shadow-planet-killer','vorlon-planet-killer'].includes(id)).map(reach);
  assert.ok(Math.abs(reach(ship.hullId)-spineReach)<80);
  assert.ok(reach(ship.hullId)>2*Math.max(...others));
  assert.ok(!shipSales.some(sale=>sale.hullId==='shadow-planet-killer'),'never purchasable');
});

test('hyperspace ambush attackers and the shadow scout, for every ambush kind',()=>{
  try{
    for(const kind of ['raiders','centauri','shadow']){
      forceAmbush(kind);
      const region=createRegion();
      joinRegion(region,'p','p');tickRegion(region,1/30);
      const source=region.get('epsilon'),pilot=locate(region,'p').pilots.get('p');
      assert.equal(plotCourse(source,'p',{destination:'carthage_reach'}),true);
      placeAtSlot(source,pilot);pilot.gateStage.staged=true;
      for(let i=0;i<30*40&&!inHyper(pilot);i++)tickRegion(region,1/30);
      let fight;
      for(let i=0;i<30*60&&!fight;i++){tickRegion(region,1/30);fight=Object.values(region.hyper.combat??{})[0];}
      assert.ok(fight,kind+' ambush opened');
      for(let i=0;i<30;i++)tickRegion(region,1/30);
      const ships=Object.values(region.hyper.combat).flatMap(entry=>[...(entry.world.raiders??[]),...(entry.world.darkContacts??[])]);
      assertValid(ships,kind+' ambush ships');
      assert.equal(ships.some(ship=>ship.ambushScout),kind==='shadow');
    }
  }finally{forceAmbush(null);}
});

test('hyperspace loot sites: every kind and wreck tier, guarded or not, spawns valid ships',()=>{
  try{
    forceAmbush('none');
    for(const [kind,tier,guarded] of [['loot','ordinary',false],['loot','ordinary',true],['loot','champion',true],['loot','capital',true],['shadow','none',false],['psi','none',false]]){
      forceSites(kind);
      const region=createRegion();
      joinRegion(region,'p','p');tickRegion(region,1/30);
      const source=region.get('epsilon'),pilot=locate(region,'p').pilots.get('p');
      assert.equal(plotCourse(source,'p',{destination:'carthage_reach'}),true);
      placeAtSlot(source,pilot);pilot.gateStage.staged=true;
      for(let i=0;i<30*40&&!inHyper(pilot);i++)tickRegion(region,1/30);
      const instance=region.hyper.instances[pilot.hyper.instance];
      instance.siteYear=2260;
      for(let i=0;i<3;i++)tickRegion(region,1/30);
      // spawnSite is the spawn path of every site ship (hyperspace-site-ships.mjs): rebuild one site with the wanted tier and guard.
      const world=laneWorldOf(instance),site=sitesOf(instance)[0];
      assert.ok(world,'the instance has its lane world');
      world.traffic=[];world.raiders=[];
      for(const item of sitesOf(instance))markSite(instance,item.id,'new');
      if(kind==='loot')Object.assign(site,{tier,guarded});
      Object.assign(site,{kind});
      const made=spawnSite(world,instance,site,'epsilon','epsilon-port',3);
      assert.ok(made.length>0,kind+' '+tier+' site spawned ships');
      for(let i=0;i<30;i++)tickRegion(region,1/30);
      assertValid(shipsOf(world),kind+' '+tier+' '+guarded+' site ships');

    }
  }finally{forceAmbush(null);forceSites(null);}
});

test('raiders, bounty hunters, Psi Corps wings and frontier encounters launched with real content',()=>{
  const ships=[];
  const world=()=>{const w=createWorld('new_harbor');addPilot(w,'p','Aster');const p=w.pilots.get('p');Object.assign(p,{x:5400,y:150,z:1800,docked:false});p.account.localHeat={new_harbor:3};return {w,p};};
  for(const mission of [false,true]){const {w,p}=world();launchRaider(w,p,mission);ships.push(...w.raiders);}
  for(const roll of [.1,.85,.99]){const {w,p}=world();launchBountyHunters(w,p,()=>roll);ships.push(...w.raiders??[],...w.traffic);}
  for(const faction of huntSenders)for(const band of huntBands){const {w,p}=world();const group=launchStandingHunt(w,p,{faction,band},()=>.5);assert.ok(group.length>1,faction+' '+band.id);ships.push(...group);}
  for(const kind of ['wing','cop','elite']){const {w,p}=world();launchPsiWing(w,p,()=>.5,{kind});ships.push(...(w.raiders??[]),...w.traffic);}
  for(const type of ['raid','smuggling','distress']){
    const w=createWorld('riftwatch');addPilot(w,'p','Lead');const p=w.pilots.get('p');Object.assign(p,{x:8500,y:150,z:400,docked:false});
    launchFrontierEncounter(w,p,type,()=>.4);ships.push(...w.raiders);
  }
  for(const [systemId,year,mode] of [['zhabar',2262,'recovery'],['narn',2259,'breakout']]){
    const w=createWorld(systemId);
    stampWorldWar(w,year,{},false);addPilot(w,'p','Lead');
    const p=w.pilots.get('p'),port=w.sites.find(s=>s.kind==='port');
    Object.assign(p,{x:(w.gate.x+port.x)/2,y:(w.gate.y+port.y)/2,z:(w.gate.z+port.z)/2});
    const event=launchFrontierEncounter(w,p,'distress',()=>.5,false,seasonTheme(w));
    assert.equal(event?.mode,mode);ships.push(...w.raiders);
  }
  assertValid(ships.filter(Boolean),'launched encounters');
});

test('standing station patrols, staged clash ships, patrol respawns and the Babylon 5 visiting capital (fleet-ops.mjs)',()=>{
  const ships=new Set();
  const collect=world=>{for(const wave of world.fleetWaves??[])for(const craft of wave.members)ships.add(craft);};
  const narn=seedSimRandom(createWorld('gorash'),1); // a front system: the Narn homeworld stages no clash in the open war
  stampWorldWar(narn,2259,{},false);
  addPilot(narn,'watcher','Watcher');
  const pilot=narn.pilots.get('watcher');
  Object.assign(pilot,{x:0,y:0,z:1500,docked:false,portId:undefined});
  for(let i=0;i<30;i++){tick(narn,.5);collect(narn);}
  narn.clash.timer=0;
  for(let i=0;i<240;i++){placeAtClashContact(narn,pilot);tick(narn,.5);collect(narn);}
  assert.ok([...ships].some(craft=>craft.id.startsWith('clash-')),'a staged clash spawned ships');
  assert.ok([...ships].some(craft=>craft.id.startsWith('patrol-gorash-')),'the standing patrol spawned');
  // A respawned patrol member enters at the gate.
  const patrol=narn.fleetWaves.find(wave=>wave.standing && wave.clashId===undefined);
  Object.assign(patrol.members[1],{destroyed:true,hull:0});
  narn.pilots.get('watcher').z=-600; // a patrol never reappears at the gate in front of a pilot
  for(let i=0;i<260;i++){tick(narn,1);collect(narn);}
  assert.ok([...ships].some(craft=>/-r\d+$/.test(craft.id)),'a patrol member respawned');
  // Babylon 5: the Starfury security patrol and an Earthforce capital that visits.
  const epsilon=createWorld('epsilon');
  const security=epsilon.fleetWaves.find(wave=>wave.standing);
  security.visitor.next=0;security.visitor.chance=1;
  for(let i=0;i<20;i++){tick(epsilon,.5);collect(epsilon);}
  assert.ok([...ships].some(craft=>craft.visitorOf),'the visiting capital spawned');
  assertValid([...ships],'standing patrol, clash and respawn ships');
});

test('local merchant, evacuation, relief and war formations on the active trade lanes',()=>{
  let approachedOuter=false;
  for(const [system,year,seed,flags={}] of [
    ['vesari_gate',2258,1],['ragesh',2258,1],['selari_crossing',2259,4],['gthar_approach',2259,4],
    ['zhabar',2260,2],['zagros',2260,7],['zagros',2261,7],['proxima',2261,1,{'canon.ancientsDeparted':true}],
    ['zhabar',2262,2],['zhabar',2262,2,{'ch5.pod':'inquiry'}],
  ]){
    const world=createWorld(system);
    seedSimRandom(world,seed);
    world.shadowWar=year===2260||year===2261;
    stampWorldWar(world,year,flags,world.shadowWar);
    addPilot(world,'watcher','Witness');
    const pilot=world.pilots.get('watcher'),port=world.sites.find(s=>s.kind==='port'&&!s.surface);
    for(const axis of ['x','y','z'])pilot[axis]=(world.gate[axis]+port[axis])/2;
    Object.assign(pilot,{docked:false,portId:undefined});
    tick(world,1/30);
    const center=world.clash.phase==='abstract'&&world.clash.center;
    if(center){
      approachedOuter||=Math.hypot(center.x,center.y,center.z)>=20000;
      placeAtClashContact(world,pilot);
      tick(world,1/30);
    }
    assertValid(world.fleetWaves.filter(w=>w.clashId!==undefined).flatMap(w=>w.members),system+' '+year);
  }
  assert.ok(approachedOuter,'the sweep checked ships activated by an outer report');
});

test('prize targets and any ship disabled into a prize stay well formed',()=>{
  const ships=[];
  for(const systemId of ['new_harbor','meridian_spur']){
    const world=createWorld(systemId);
    const runners=world.targets.filter(target=>target.boardable);
    assert.ok(runners.length,systemId+' has an authored prize runner');
    assertValid(runners,systemId+' prize runner',{requireKind:false});
  }
  // Disable one ship from each path: the result must be a valid, boardable prize with its counters.
  const region=createRegion();
  addPilot(region.get('epsilon'),'p','P');region.get('epsilon').pilots.get('p').docked=false;
  for(let i=0;i<40;i++)tickRegion(region,.2);
  const world=region.get('epsilon');
  const run={id:'run-prize',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2260},run,{type:'spawn',group:'g',systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'starfury',role:'t'}],hostile:true,chance:1},'r');
  const raider=(()=>{launchRaider(world,world.pilots.get('p'),false);return world.raiders.at(-1);})();
  const candidates=[...world.traffic.filter(s=>s.kind==='freighter'||s.kind==='escort').slice(0,3),raider,...world.traffic.filter(s=>s.missionRun==='run-prize')];
  for(const ship of candidates){
    const before=ship.hull;ship.hull=ship.maxHull*.05;
    resolvePrizeDamage(world,ship,before);
    ships.push(ship);
  }
  const problems=problemsIn(ships);
  assert.deepEqual(problems.filter(p=>!/boardingAttempts/.test(p)),[],'disabled prize shape');
});

test('the Olympus, Thunderbolt and Shadow fighter spawn valid ships: fleet members, the recon wing and mission spawns',()=>{
  const region=createRegion();
  commissionNpcRoutes(region,true,true);
  const recon=[...region.values()].flatMap(world=>world.fleetWaves??[]).find(wave=>wave.id==='shadow-recon');
  assertValid(recon.members.filter(m=>m.hullId==='shadow-fighter'),'Shadow recon escorts');
  const run={id:'run-new-hulls',groups:{},receipts:[],members:[]};
  const ships=['olympus','thunderbolt','shadow-fighter'].map(hullId=>({hullId,role:hullId}));
  applyMissionEffect(region,{flags:{},year:2261},run,{type:'spawn',group:'g',systemId:'epsilon',position:[2000,0,2000],ships,hostile:true,chance:1},'r');
  const spawned=region.get('epsilon').traffic.filter(s=>s.missionRun==='run-new-hulls');
  assert.deepEqual(spawned.map(s=>s.hullId).sort(),['olympus','shadow-fighter','thunderbolt']);
  assertValid(spawned,'mission-spawned new hulls');
  for(const hullId of ['olympus','thunderbolt','shadow-fighter'])assert.ok(shipBoxes({kind:'escort',hullId})!==shipBoxes({kind:'escort',hullId:'unknown-hull'}),hullId+' has its own collision boxes');
});

test('the defence-grid platform (chapter 4.4) spawns valid, anchored, mortal ships with its own collision boxes',()=>{
  const region=createRegion(),run={id:'run-grid',groups:{},receipts:[],members:[]};
  applyMissionEffect(region,{flags:{},year:2261},run,{type:'spawn',group:'grid',systemId:'sol',position:[3000,400,2000],
    ships:[{hullId:'grid-satellite',name:'Defence platform',role:'platform',count:6}],hostile:true,chance:1},'r');
  const ships=region.get('sol').traffic.filter(s=>s.missionRun==='run-grid');
  assert.equal(ships.length,6);
  assertValid(ships,'grid platforms');
  assert.ok(ships.every(s=>s.missionAnchored&&!s.invulnerable&&!s.killableBy&&s.hull>0&&s.missionHostile),'anchored, mortal, hostile');
  assert.ok(shipBoxes({kind:'raider',hullId:'grid-satellite'})!==shipBoxes({kind:'raider',hullId:'unknown-hull'}),'its own collision boxes');
});

test('both wings of a generated raider contract at level 12 and 30 (second wave path, champion crews)',async()=>{
  const {generateMissionContracts}=await import('./mission-contracts.mjs');
  const {missionOrder}=await import('./mission-system.mjs');
  const {stepWaves}=await import('./mission-effects.mjs');
  const {findMissionEntities}=await import('./mission-scenarios.mjs');
  const {definitions,place,prepare,newRegion}=await import('./mission-autoplay-support.mjs');
  const definition=generateMissionContracts('spawn-waves',2258,0).find(entry=>entry.contract.variant==='intercept');
  for(const level of [12,30]){
    const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
    addPilot(world,'ace','Ace');const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
    prepare(region,definition,pilot);place(region,pilot,contact.systemId,{portId:contact.portId});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},[...definitions,definition]),region.missionGraph.notice);
    const run=region.missionGraph.runs.at(-1);
    for(const wave of run.waves??[])wave.due=0;
    stepWaves(region,run);
    const ships=Object.keys(run.groups).flatMap(group=>findMissionEntities(region,run,group));
    assert.ok(ships.length>=2,'both wings are out at level '+level);
    assertValid(ships,'raider contract wings at level '+level);
  }
});
