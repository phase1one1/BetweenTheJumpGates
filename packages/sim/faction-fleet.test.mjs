import {gateLocal} from './gate-frame.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {activeFleetContacts,advanceFleets,commissionNpcRoutes,convoyUnderFire,fleetFits,fleetGateActivity,fleetVisitSeconds,rollFleetContract,trafficProfile,transferFleetWaves} from './faction-fleet.mjs';
import {neighbors,systemProfiles} from './galaxy-sortie.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,createWorld,snapshot,tick} from './flight.mjs';
import {trainingResponse,advanceShots} from './flight-combat.mjs';
import {trafficContacts,reactToAttack} from './flight-traffic.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {compoundSweep,projectileSweep} from './compound-sweep.mjs';
import {planetAltitude} from './planet-flight.mjs';
import {stationBodies,stationOrigin} from './station-bodies.mjs';
import {gateApproachDistance,gateMouthScale} from './jump-timing.mjs';
import {hullHalfWidth} from './formations.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {capitalScale,hullSpatialScale,isCapitalHull} from './capital-hulls.mjs';

const home={
  sol:['omega','hyperion','artemis','starfury'],narn:['gquan','tloth','thentus','dagkar','frazi'],
  centauri_prime:['vorchan','maximus','sentri','octurion'],minbar:['sharlin','tinashi','torotha','nial'],
};

test('real smuggling convoy stays on course near pilots and defends an attacked freighter',()=>{
  const world=createWorld('kar_desh_belt');
  const wave=world.fleetWaves.find(w=>w.id==='fleet-kar_desh_belt');
  assert.equal(wave.contractId,'smuggling');
  addPilot(world,'attacker','Attacker');addPilot(world,'wingmate','Wingmate');
  const attacker=world.pilots.get('attacker'),wingmate=world.pilots.get('wingmate');
  tick(world,1/30);
  const freight=wave.members.find(c=>c.kind==='freighter');
  const guards=wave.members.filter(c=>c.kind!=='freighter' && fleetFits[c.hullId]?.weapon);
  assert.ok(freight && guards.length);
  Object.assign(attacker,{x:freight.x+300,y:freight.y,z:freight.z,docked:false});
  Object.assign(wingmate,{x:freight.x+400,y:freight.y,z:freight.z,docked:false});
  const start={x:freight.x,y:freight.y,z:freight.z};
  for(let i=0;i<90;i++)tick(world,1/30);
  assert.ok(Math.hypot(freight.x-start.x,freight.y-start.y,freight.z-start.z)>1,'freight follows its route');
  assert.ok(guards.every(c=>!c.aggressor),'passing pilots are not pursued');
  assert.ok(!world.shots.some(s=>guards.some(c=>c.id===s.ownerId)),'guards do not fire');
  reactToAttack(world,freight,attacker,freight.maxHull);
  assert.ok(guards.every(c=>[attacker.id,wingmate.id].includes(c.aggressor)),'guards defend against the nearby wing');
  assert.ok(world.fleetWaves.some(w=>w.escapeApproach && w.members.includes(freight)),'freight heads for the gate');
  let fired=false;
  for(let i=0;i<300;i++){
    tick(world,1/30);
    fired ||= world.shots.some(s=>guards.some(c=>c.id===s.ownerId));
  }
  assert.ok(fired,'guards fire in defense');
});

test('public ports declare traffic, and returning local services enter older saves through a gate',()=>{
  const region=createRegion();
  for(const [id,world] of region){
    assert.ok(systemProfiles[id].traffic);
    assert.ok(trafficProfile(id).activity);
    world.fleetWaves=world.fleetWaves.filter(w=>!w.id.includes('-service-'));
  }
  const sol=region.get('sol'),first=sol.fleetWaves[0].members[0];
  const privateWorld={systemId:'locked-annex',fleetWaves:[]};
  region.set(privateWorld.systemId,privateWorld);
  first.armor-=17;const condition=first.armor;
  commissionNpcRoutes(region);
  const services=[...region.values()].flatMap(w=>w.fleetWaves).filter(w=>w.id.startsWith('fleet-sol-service-'));
  assert.equal(services.length,trafficProfile('sol').services);
  assert.ok(services.every(w=>w.itinerary.includes('proxima') && w.itinerary.includes('sol')));
  assert.ok(![...region.values()].flatMap(activeFleetContacts).some(ship=>ship.id.includes('-service-')));
  commissionNpcRoutes(region);
  assert.equal([...region.values()].flatMap(w=>w.fleetWaves).filter(w=>w.id.startsWith('fleet-sol-service-')).length,services.length);
  assert.equal(first.armor,condition);
  assert.deepEqual(privateWorld.fleetWaves,[]);
});

test('Beta Hydri keeps a real freight service through port calls, gate transfers and roster refresh',()=>{
  const region=createRegion(),world=region.get('vesari_gate');
  const wave=world.fleetWaves.find(w=>w.id==='fleet-vesari_gate-service-0');
  assert.equal(wave.contractId,'supply');
  assert.equal(wave.members[0].kind,'freighter');
  assert.equal(wave.serviceHome,world.systemId);
  assert.equal([...region.values()].flatMap(w=>w.fleetWaves).filter(w=>w.serviceHome===world.systemId).length,
    trafficProfile(world.systemId).services);
  tickRegion(region,1);
  const freighter=wave.members[0];
  const start={x:freighter.x,y:freighter.y,z:freighter.z};
  let distance=0;
  for(let i=0;i<300 && wave.crossings===0;i++){
    tickRegion(region,1);
    distance=Math.max(distance,Math.hypot(freighter.x-start.x,freighter.y-start.y,freighter.z-start.z));
  }
  assert.ok(distance>300,'the loaded ship flies its existing route');
  assert.ok(freighter.manifest?.deliveries>0,'the freight changes hands at the port');
  assert.equal(wave.crossings,1);
  assert.equal(wave.members[0].manifest.deliveries,freighter.manifest.deliveries,'the cargo record crosses with the ship');
  assert.ok(!world.fleetWaves.includes(wave));
  assert.ok(region.get(wave.itinerary.find(id=>id!==world.systemId)).fleetWaves.includes(wave));
  // Destination traffic can delay admission after departure. This route takes
  // about 646 seconds for its next two crossings with the current traffic.
  for(let i=0;i<750 && wave.crossings<3;i++)tickRegion(region,1);
  assert.equal(wave.crossings,3);
  assert.notEqual(wave.members[0].id,freighter.id,'the normal rotation refreshes the roster');
  assert.equal(wave.contractId,'supply');
  assert.equal(wave.members[0].kind,'freighter');
});

test('fleet contract rolls reproduce each shift, respect regional weights and vary wing size',()=>{
  const sizes=new Set(),frontierMissions=new Set();
  let portBulk=0,outerBulk=0,portPirates=0,outerPirates=0;
  for(let i=0;i<2000;i++){
    const seed='release-sample-'+i;
    const hub=rollFleetContract('new_harbor',seed,'earth');
    const fringe=rollFleetContract('sigma_957',seed,'earth');
    assert.deepEqual(fringe,rollFleetContract('sigma_957',seed,'earth'));
    sizes.add(fringe.hulls.length);frontierMissions.add(fringe.contractId);
    if(hub.hulls[0]==='bulk-freighter')portBulk++;
    if(fringe.hulls[0]==='bulk-freighter')outerBulk++;
    if(hub.contractId==='piracy')portPirates++;
    if(fringe.contractId==='piracy')outerPirates++;
  }
  assert.deepEqual([...sizes].sort(),[1,2,3,4]); // a frontier wave never outgrows its system's budget of 4 ships
  assert.equal(frontierMissions.size,5);
  assert.equal(portPirates,0);assert.ok(outerPirates>100);
  assert.ok(outerBulk>0 && portBulk>outerBulk*4);
});
test('port services never roll piracy, services into an allied hub are never outlaws; wandering waves still roll piracy (storyboard C1)',()=>{
  // Real content, fresh campaign: no service wave anywhere is a pirate (the Kar'Desh Belt service once camped Wayfarer).
  const region=createRegion();
  const services=[...region.values()].flatMap(w=>w.fleetWaves).filter(w=>w.serviceHome);
  assert.ok(services.length>0);
  assert.deepEqual(services.filter(w=>w.contractId==='piracy').map(w=>w.id),[]);
  const hubs=new Set(['epsilon','new_harbor','wayfarer','riftwatch','copper_exchange']);
  assert.deepEqual(services.filter(w=>w.itinerary?.some(id=>hubs.has(id))&&w.faction==='outlaw').map(w=>w.id),[],'a service into an allied hub is never an outlaw');
  let scheduledPirates=0,wanderingPirates=0;
  for(let i=0;i<2000;i++){
    const seed='fleet-sigma_957-service-'+i;
    if(rollFleetContract('sigma_957',seed,'earth',undefined,0,0,{scheduled:true}).contractId==='piracy')scheduledPirates++;
    if(rollFleetContract('sigma_957',seed,'earth').contractId==='piracy')wanderingPirates++;
  }
  assert.equal(scheduledPirates,0);
  assert.ok(wanderingPirates>100,'a scheduled roll must not strip piracy from the shared traffic profile');
});
test('no outlaw wave (pirates, armed smugglers) holds station in an allied hub over a simulated hour (storyboard round 3)',{timeout:180000},()=>{
  // Real content, fresh campaign, the real region tick. On main before this rule the Kar'Desh service and a Riftwatch wave held
  // Wayfarer and Riftwatch for minutes at a time; pirates now keep to the frontier.
  const hubs=new Set(['epsilon','new_harbor','wayfarer','riftwatch','copper_exchange']),region=createRegion(),held=new Map();
  let pirates=0;
  for(let i=0;i<3600;i++){
    tickRegion(region,1);
    for(const [id,world] of region)for(const wave of world.fleetWaves){
      if(wave.faction!=='outlaw'||!wave.members.some(m=>!m.destroyed))continue;
      pirates++;
      if(hubs.has(id))held.set(wave.id+'@'+id,(held.get(wave.id+'@'+id)??0)+1);
    }
  }
  assert.ok(pirates>0,'outlaw waves still fly the frontier');
  assert.deepEqual([...held.keys()],[]);
});
test('fresh commissions have hulls matching the contract and the local navy',()=>{
  for(const [system,hulls] of Object.entries(home)) {
    const world=createWorld(system);
    for(let i=0;i<12;i++)tick(world,1);
    const contacts=snapshot(world).traffic.filter(c=>c.id.startsWith('fleet-'));
    assert.ok(contacts.length>=1 && contacts.length<=4);
    assert.ok(contacts.every(c=>[...hulls,'bulk-freighter','cargo'].includes(c.hullId) &&
      !!fleetFits[c.hullId].weapon===c.armed && c.motivation && c.flightPlan && Number.isFinite(c.x) &&
      neighbors[system].includes(c.destinationSystemId)));
  }
});

test("Narn frigate slots can commission either a Dag'Kar or a Thentus",()=>{
  const hulls=new Set();
  for(let shift=0;shift<300;shift++){
    for(const hull of rollFleetContract('narn','frigate-review-'+shift,'narn').hulls)hulls.add(hull);
  }
  assert.ok(hulls.has('dagkar') && hulls.has('thentus'));
});

test('Centauri capital commissions are always the Octurion (the Primus was retired 2026-12-04), with paired batteries',()=>{
  const leads=new Set();
  for(let i=0;i<400;i++){
    const [lead]=rollFleetContract('centauri_prime','capital-review-'+i,'centauri').hulls;
    leads.add(lead);
  }
  assert.deepEqual([...leads].filter(id=>isCapitalHull(id)),['octurion']);
  assert.equal(fleetFits.primus,undefined,'no Primus hull remains in the roster');
  const fit=fleetFits.octurion;
  assert.equal(fit.salvoSize,2);
  assert.equal(fit.battery.length,6);
  const pose={x:0,y:0,z:0,yaw:0,pitch:0};
  const s=hullSpatialScale('octurion');
  const fireAtBow=x=>projectileSweep({x:x*s,y:0,z:151*s},{x:x*s,y:0,z:100*s},pose,pose,shipBoxes({hullId:'octurion'}),.2);
  assert.equal(fireAtBow(0),Infinity);
  assert.ok(Number.isFinite(fireAtBow(25)));
});

test('capital missile racks remain a small, finite hull-specific fitting',()=>{
  const fitted=Object.entries(fleetFits).filter(([,fit])=>fit.secondaryRack).map(([id])=>id).sort();
  assert.deepEqual(fitted,['gquan','octurion','omega','omega-hybrid']); // the Shadow-hybrid Omega (chapter 4.3) keeps the Omega's rack. Sharlin carries no missiles (Minbari, loadout plan 2026-11-28)
  const cooldowns={gquan:10,omega:10,'omega-hybrid':10,octurion:14};
  for(const hullId of fitted){
    const rack=fleetFits[hullId].secondaryRack;
    assert.equal(rack.weapon,'capitalMissile');assert.equal(rack.magazine,4);assert.equal(rack.mountMagazine,2);assert.equal(rack.cooldown,cooldowns[hullId]);
    assert.equal(rack.mounts.length,2);assert.notDeepEqual(rack.mounts[0].offset,rack.mounts[1].offset);
  }
});

test('open gaps between separated major hull members stay clear to incoming fire',()=>{
  const pose={x:0,y:0,z:0,yaw:0,pitch:0};
  function shot(hullId,x,z1=27) {
    const s=hullSpatialScale(hullId);
    return projectileSweep({x:x*s,y:0,z:80*s},{x:x*s,y:0,z:z1*s},pose,pose,shipBoxes({hullId}),.2);
  }
  // T'Loth: the gap between the central spine and bow pod (+-6 m) and the blade's inner face (about 18 m out).
  assert.equal(shot('tloth',10),Infinity);
  assert.ok(Number.isFinite(shot('tloth',25)));
  // Thentus: the lane between the hull and a blade stays open down past the gun muzzles; the blade's root is solid.
  const muzzle=fleetFits.thentus.battery[0].offset;
  assert.equal(shot('thentus',(muzzle[0]+11.4)/2,muzzle[2]-2),Infinity);
  assert.ok(Number.isFinite(shot('thentus',14,0)));
  assert.equal(shot('dagkar',0),Infinity);
  assert.ok(Number.isFinite(shot('dagkar',16)));
  const sharlin=shipBoxes({hullId:'sharlin'});
  // Sample the swept crest and both canted ventral fins in their shared model-space profile.
  const scale=capitalScale('sharlin')*hullSpatialScale('sharlin');
  const finShot=(x,y)=>projectileSweep({x:x*scale,y:y*scale,z:15*scale},{x:x*scale,y:y*scale,z:-45*scale},pose,pose,sharlin,.2);
  for(const [x,y] of [[0,84],[-38,-88],[38,-88]]) assert.ok(Number.isFinite(finShot(x,y)),`solid fin at ${x},${y}`);
  for(const [x,y] of [[-10,84],[10,84],[0,-88],[-46,-88],[46,-88]]) assert.equal(finShot(x,y),Infinity,`clear space at ${x},${y}`);
});

test('fleets fly spread by hull class in cruise, never overlap, and pass the gate abreast',()=>{
  for(const systemId of ['sol','narn','centauri_prime','minbar']) {
    const world=createWorld(systemId);
    const gate=stationBodies(world).find(body=>body.id===world.gate.id);
    const wave=world.fleetWaves[0];
    // Exercise the widest allowed legacy formation explicitly. Its gate
    // clearance must remain valid even if this particular roll was a solo ship.
    const formation=systemId==='narn'?['gquan','tloth','dagkar','frazi']:
      systemId==='centauri_prime'?['octurion','vorchan','maximus','sentri']:home[systemId];
    wave.members=formation.map((hullId,i)=>{
      const fit=fleetFits[hullId];
      return {id:'review-'+i,name:fit.name,hullId,kind:'escort',hull:fit.hull,maxHull:fit.hull,
        armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,x:0,y:0,z:0};
    });
    const [capital,port,starboard,fighter]=wave.members;
    // Mid-cruise the formation is spread by hull class: no two ships closer than 1.5 x their combined half-widths (plan check).
    wave.seconds=fleetVisitSeconds/2;
    tick(world,.1);
    for(const [i,a] of wave.members.entries())for(const b of wave.members.slice(i+1))
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=1.5*(hullHalfWidth(a.hullId)+hullHalfWidth(b.hullId)),[systemId,a.hullId,b.hullId].join(' '));
    assert.notEqual(port.yaw,starboard.yaw);
    assert.ok(Math.abs(port.y-starboard.y)>.001 || port.x!==starboard.x);
    assert.ok(fighter.hullId && capital.hullId);
    wave.seconds=20;
    tick(world,.1);

    let simultaneous=false;
    while(wave.seconds<fleetVisitSeconds+4) {
      tick(world,.2);
      const live=trafficContacts(world).filter(craft=>wave.members.includes(craft));
      for(const [i,craft] of live.entries()) {
        assert.equal(compoundSweep(craft,craft,shipBoxes(craft),gate,gate,gate.boxes),null,JSON.stringify([world.systemId,wave.seconds,craft.hullId,craft.x-gate.x,craft.y-gate.y,craft.z-gate.z]));
        for(const other of live.slice(i+1))
          assert.equal(compoundSweep(craft,craft,shipBoxes(craft),other,other,shipBoxes(other)),null,[systemId,wave.seconds,craft.hullId,other.hullId].join(" "));
      }
      // In the gate's own frame: the three abreast in the throat, port to the left of the axis and starboard to the right.
      const at=craft=>gateLocal(gate,craft);
      simultaneous ||= fleetGateActivity(world)?.phase==='open' && [capital,port,starboard].every(craft=>
        live.includes(craft) && at(craft).z>-100 && at(craft).z<0) &&
        Math.abs(at(capital).z-at(port).z)<1e-6 && Math.abs(at(capital).z-at(starboard).z)<1e-6 && at(port).x<0 && at(starboard).x>0;
    }
    assert.ok(simultaneous,systemId);
  }
});

test('a convoy publishes both gate phases and transfers each surviving ID with damage intact',()=>{
  const region=createRegion(), origin=region.get('new_harbor');
  tickRegion(region,.01);
  const wave=origin.fleetWaves.find(w=>w.id==='bonded-line'), destination=region.get(wave.destinationSystemId);
  const cargo=wave.members[0];
  cargo.hull-=11;
  const hull=cargo.hull;
  let departed=false, entered=false, arrived;
  for(let i=0;i<400;i++) {
    tickRegion(region,1);
    const old=snapshot(origin);
    const departing=old.traffic.find(c=>c.id===cargo.id && c.phase==='departing');
    departed ||= fleetGateActivity(origin)?.phase==='open' && departing &&
      Math.hypot(gateLocal(origin.gate,departing).x,gateLocal(origin.gate,departing).y)<40*gateMouthScale &&
      gateLocal(origin.gate,departing).z<0 && gateLocal(origin.gate,departing).z>-gateApproachDistance;
    entered ||= destination.fleetWaves.includes(wave) && fleetGateActivity(destination)?.phase==='open';
    const local=snapshot(destination).traffic.find(c=>c.id===cargo.id);
    if(local) {
      assert.equal(old.traffic.some(c=>c.id===cargo.id),false);
      arrived=local;break;
    }
  }
  assert.ok(departed);
  assert.ok(entered);
  assert.ok(arrived);
  assert.ok(Math.hypot(gateLocal(destination.gate,arrived).x,gateLocal(destination.gate,arrived).y)<40*gateMouthScale);
  assert.ok(gateLocal(destination.gate,arrived).z<=0);
  assert.equal(arrived.originSystemId,origin.systemId);
  assert.equal(arrived.phase,'arriving');
  assert.match(arrived.status,/Arriving from Ross 128/);
  assert.equal(arrived.hull,hull);
  assert.equal(arrived.armed,false);
});

test('traffic remains bounded, fenced off from quarantine and confined to public lane links',()=>{
  const region=createRegion(), markab=region.get('markab');
  markab.tradeRestricted=true;
  const initialWaves=[...region.values()].flatMap(world=>world.fleetWaves);
  const ids=new Set(initialWaves.map(w=>w.id));
  for(let i=0;i<240;i++) {
    tickRegion(region,.8);
    for(const world of region.values()) {
      const {traffic}=snapshot(world);
      // Travelling fleets plus the standing patrol fit the system's budget together.
      assert.ok(traffic.filter(c=>/^(fleet-|patrol-)/.test(c.id)).length<=shipBudgetFor(world.systemId,world.warLevel ?? 0),world.systemId);
      for(const wave of world.fleetWaves) {
        if(wave.destinationSystemId) assert.ok(neighbors[world.systemId].includes(wave.destinationSystemId));
      }
    }
  }
  assert.equal(fleetGateActivity(markab),undefined);
  assert.ok(snapshot(markab).traffic.every(c=>!c.id.startsWith('fleet-')));
  const survivors=[...region.values()].flatMap(world=>world.fleetWaves).map(w=>w.id);
  assert.equal(survivors.length,ids.size);
  assert.deepEqual(new Set(survivors),ids);
});

test('a saved single-file fleet in hyperspace retains its route and damaged hull under the wing schedule',()=>{
  const region=createRegion();
  const origin=region.get('sol'), wave=origin.fleetWaves[0];
  const target=region.get(wave.destinationSystemId), chief=wave.members[0];
  chief.hull-=35;
  const before=chief.hull;
  Object.assign(wave,{gateRevision:1,gatePhase:'departure',seconds:61});
  for(let i=0;i<90 && origin.fleetWaves.includes(wave);i++)tickRegion(region,1);
  assert.ok(target.fleetWaves.includes(wave));
  assert.equal(wave.gateRevision,3);
  assert.equal(wave.originSystemId,origin.systemId);
  assert.equal(wave.members[0].id,chief.id);
  assert.equal(wave.members[0].hull,before);
});

test('Starfury return fire is a swept pulse projectile tied to the attacking pilot',()=>{
  const world=createWorld(), patrol=trafficContacts(world).find(c=>c.id==='epsilon-patrol');
  addPilot(world,'attacker','Attacker');addPilot(world,'bystander','Bystander');
  const pilot=world.pilots.get('attacker'), other=world.pilots.get('bystander');
  Object.assign(pilot,{x:patrol.x,y:patrol.y,z:patrol.z+240});
  Object.assign(other,{x:patrol.x,y:patrol.y,z:patrol.z+120});
  reactToAttack(world,patrol,pilot,1e6);
  const shield=pilot.shield;
  let pulse, hits=[];
  // Keep the bystander directly in the firing line. Moving the patrol would
  // test a hull collision with the bystander before the second shot.
  for(let n=0;n<150;n++){
    world.tick++;
    trainingResponse(world,1/30);
    pulse ??= world.shots.find(s=>s.ownerId===patrol.id);
    advanceShots(world,1/30);
    hits.push(...world.impacts.filter(impact=>impact.ownerId===patrol.id));
  }
  assert.ok(pulse);
  assert.equal(pulse.weaponId,'furyPulse');
  assert.equal(pulse.primitive,'projectile');
  assert.ok(hits.some(impact=>impact.targetId===pilot.id));
  assert.ok(pilot.shield<shield);
  assert.equal(other.shield,other.maxShield);
});

test('Omega and G\'Quan launch one finite, save-stable fighter complement within the local ship cap',()=>{
  for(const [systemId,hullId] of [['sol','omega'],['narn','gquan']]){
    const world=createWorld(systemId);addPilot(world,'attacker','Attacker');
    const pilot=world.pilots.get('attacker');Object.assign(pilot,{x:15000,y:0,z:15000});
    const fit=fleetFits[hullId],carrier={id:'carrier-'+hullId,name:fit.name,kind:'escort',hullId,x:15000,y:0,z:14000,
      yaw:0,pitch:0,vx:0,vy:0,vz:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,
      shield:fit.shield,maxShield:fit.shield};
    const wave={id:'complement-'+hullId,faction:systemId==='sol'?'earth':'narn',seconds:30,destinationSystemId:'minbar',members:[carrier]};
    world.fleetWaves=[wave];world.traffic=[];world.ambientTraffic=[];world.raiders=[];world.targets=[];world.escort=undefined;
    world.fleetWaves.push({id:'future-wave-'+hullId,faction:wave.faction,seconds:-100000,destinationSystemId:'minbar',
      members:Array.from({length:shipBudgetFor(systemId,0)},(_,i)=>({id:'offstage-'+hullId+'-'+i}))});
    convoyUnderFire(world,carrier,pilot);
    assert.equal(wave.members.filter(ship=>ship.launchedComplement).length,1,
      'offstage future waves do not consume the resident NPC ship budget');
    wave.members=wave.members.filter(ship=>!ship.launchedComplement);
    delete carrier.fighterComplementLaunched;delete carrier.fighterComplementCount;delete carrier.carrierDeck;
    world.fleetWaves=[wave];
    const blockers=Array.from({length:shipBudgetFor(systemId,0)-1},(_,i)=>({id:'budget-'+hullId+'-'+i}));
    world.traffic.push(...blockers);
    convoyUnderFire(world,carrier,pilot);
    assert.equal(wave.members.length,1,'a full NPC traffic budget suppresses launches');
    assert.equal(carrier.fighterComplementLaunched,undefined);
    world.traffic=[];
    convoyUnderFire(world,carrier,pilot);
    assert.equal(wave.members.length,2,'the second fighter waits for bay clearance');
    for(let tick=0;tick<30&&wave.members.length<3;tick++)advanceFleets(world,.1,()=>true,()=>{});
    const launched=wave.members.filter(ship=>ship.launchedComplement);
    assert.equal(launched.length,2);
    assert.deepEqual(launched.map(ship=>ship.hullId),[fit.fighterComplement.hullId,fit.fighterComplement.hullId]);
    assert.ok(launched.every(ship=>ship.aggressor===pilot.id && ship.carrierId===carrier.id && ship.hull===ship.maxHull && ship.hull>0));
    assert.equal(carrier.fighterComplementLaunched,true);
    const savedWave=structuredClone(wave),savedCarrier=savedWave.members[0];
    world.fleetWaves=[savedWave];convoyUnderFire(world,savedCarrier,pilot);
    assert.equal(savedWave.members.filter(ship=>ship.launchedComplement).length,2,'reload cannot launch another complement');
  }
});

test('destroyed launched fighters are not restored on a later fleet route',()=>{
  const origin=createWorld('sol'),destination=createWorld('proxima');
  origin.traffic=[];origin.ambientTraffic=[];origin.raiders=[];origin.targets=[];
  destination.traffic=[];destination.ambientTraffic=[];destination.raiders=[];destination.targets=[];destination.fleetWaves=[];
  const capitalFit=fleetFits.omega,fighterFit=fleetFits.starfury;
  const carrier={id:'persistent-omega',name:'Persistent Omega',kind:'escort',hullId:'omega',hull:capitalFit.hull,maxHull:capitalFit.hull,
    armor:capitalFit.armor,maxArmor:capitalFit.armor,shield:capitalFit.shield,maxShield:capitalFit.shield,fighterComplementLaunched:true};
  const living={id:'persistent-omega-complement-1',name:'Starfury escort 1',kind:'escort',hullId:'starfury',hull:fighterFit.hull,maxHull:fighterFit.hull,
    armor:fighterFit.armor,maxArmor:fighterFit.armor,shield:fighterFit.shield,maxShield:fighterFit.shield,launchedComplement:true,carrierId:carrier.id};
  const destroyed={id:'persistent-omega-complement-2',name:'Starfury escort 2',kind:'escort',hullId:'starfury',hull:0,maxHull:fighterFit.hull,
    armor:0,maxArmor:fighterFit.armor,shield:0,maxShield:fighterFit.shield,destroyed:true,missedLeg:true,launchedComplement:true,carrierId:carrier.id};
  const wave={id:'persistent-complement',faction:'earth',itinerary:['sol','proxima'],originSystemId:null,destinationSystemId:'proxima',
    seconds:10000,crossings:0,gateRevision:3,members:[carrier,living,destroyed]};
  origin.fleetWaves=[wave];
  transferFleetWaves(new Map([['sol',origin],['proxima',destination]]));
  assert.ok(destination.fleetWaves.includes(wave));
  assert.equal(wave.members.filter(ship=>ship.launchedComplement).length,2);
  assert.equal(wave.members.find(ship=>ship.id===destroyed.id).destroyed,true);
  assert.equal(wave.members.find(ship=>ship.id===destroyed.id).missedLeg,false);
  assert.equal(wave.members.filter(ship=>ship.launchedComplement && !ship.destroyed).length,1);
});

test('a G\'Quan launches its finite complement against a hostile NPC navy contact',()=>{
  const world=createWorld('narn');world.fleetWaves=[];
  const craft=(id,hullId,x,z)=>{const fit=fleetFits[hullId];return {id,name:fit.name,kind:'escort',hullId,x,y:0,z,yaw:0,pitch:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};};
  const gquan=craft('hostile-gquan','gquan',15000,15000),octurion=craft('hostile-octurion','octurion',15000,16500);
  const narn={id:'narn-wing',faction:'narn',seconds:30,destinationSystemId:'gthar_approach',members:[gquan]};
  const centauri={id:'centauri-wing',faction:'centauri',seconds:30,destinationSystemId:'centauri_prime',members:[octurion]};
  world.fleetWaves=[narn,centauri];
  advanceFleets(world,.1,()=>true,()=>{});
  assert.equal(narn.members.filter(ship=>ship.launchedComplement).length,1);
  for(let tick=0;tick<30&&narn.members.length<3;tick++)advanceFleets(world,.1,()=>true,()=>{});
  const launched=narn.members.filter(ship=>ship.launchedComplement);
  assert.equal(gquan.npcTarget,octurion.id);
  assert.equal(launched.length,2);
  assert.ok(launched.every(ship=>ship.npcTarget===octurion.id && !ship.aggressor));
  advanceFleets(world,.1,()=>true,()=>{});
  assert.equal(narn.members.filter(ship=>ship.launchedComplement).length,2,'NPC versus NPC combat cannot relaunch the complement');
});


test('each system uses an offset gate and visiting fleets reach their local destination',()=>{
  const region=createRegion();
  const visits=new Set();
  const gateDistances=new Set();
  for(const world of region.values()){
    const distance=Math.hypot(world.gate.x,world.gate.y,world.gate.z);
    assert.ok(distance>=2000);
    gateDistances.add(distance);
    const wave=world.fleetWaves?.[0];
    if(!wave)continue;
    wave.seconds=fleetVisitSeconds/2;
    tick(world,.1);
    const craft=wave.members[0];
    const view=snapshot(world).traffic.find(c=>c.id===craft.id);
    if(view.status==='Planetary flyby'){
      const altitude=planetAltitude(craft);
      assert.ok(altitude>78 && altitude<4000,world.systemId+' '+Math.round(altitude));
    }else{
      assert.equal(view.status,'Station flyby');
      // Coriana has no station: its flyby waypoint falls back to the gate.
      const port=world.sites.find(s=>s.kind==='port' && !s.surface);
      const station=port?stationOrigin(port,port.id==='station'):world.gate;
      assert.ok(Math.hypot(craft.x-station.x,craft.y-station.y,craft.z-station.z)<1000,world.systemId);
    }
    visits.add(view.status);
  }
  assert.ok(gateDistances.size>1);
  assert.equal(visits.size,2);
});


test('Ranger traffic begins in the war chapter and reuses its existing route after load',()=>{
  const region=createRegion(), minbar=region.get('minbar');
  const courier=()=>minbar.fleetWaves.find(w=>w.id==='ranger-courier');
  assert.equal(courier(),undefined);
  region.missionGraph={year:2260,flags:{},resolved:[],completed:[]};
  tickRegion(region,.1);
  const wave=courier(), ship=wave.members[0];
  assert.equal(ship.hullId,'white-star');
  assert.equal(wave.destinationSystemId,'luminous_reach');
  const start=[ship.x,ship.y,ship.z];
  tickRegion(region,1);
  assert.notDeepEqual([ship.x,ship.y,ship.z],start);
  commissionNpcRoutes(region,true);
  assert.equal(minbar.fleetWaves.filter(w=>w.id===wave.id).length,1);
});

import {fleetGateBusy} from './faction-fleet.mjs';
import {vortexSeconds} from './jump-timing.mjs';
const occupancyWorld=(phase,seconds,members)=>({fleetWaves:[{id:'occupancy-review',gatePhase:phase,seconds,members}]});
const gateMember=(hullId,extra={})=>({id:hullId,hullId,hull:30,routeDelay:0,...extra});

test('all-disabled or destroyed fleet members never reserve a future gate crossing or publish activity',()=>{
 const members=[gateMember('maximus',{disabled:true,routeDelay:63.1,x:1200,y:80,z:1400,stock:3}),gateMember('sentri',{disabled:true,routeDelay:22.4})];
 for(const phase of ['arrival','departure']){
  const world=occupancyWorld(phase,phase==='arrival'?1:fleetVisitSeconds+47.7,members),before=structuredClone(world);
  assert.equal(fleetGateBusy(world),false);assert.equal(fleetGateActivity(world),undefined);assert.deepEqual(world,before,'Occupancy checks must not move or remove disabled hulls.');
 }
 for(const member of [gateMember('sentri',{destroyed:true,hull:0}),gateMember('sentri',{hull:0}),gateMember('sentri',{hull:-1})]){
  const world=occupancyWorld('departure',fleetVisitSeconds,[member]);assert.equal(fleetGateBusy(world),false);assert.equal(fleetGateActivity(world),undefined);
 }
});

test('a late disabled member cannot extend a mixed fleet reservation after its mobile fighter clears',()=>{
 const members=[gateMember('maximus',{disabled:true,routeDelay:63.1}),gateMember('sentri')];
 const departing=occupancyWorld('departure',fleetVisitSeconds+vortexSeconds+.01,members);
 assert.equal(fleetGateBusy(departing),false);assert.equal(fleetGateActivity(departing),undefined);assert.equal(members[0].routeDelay,63.1);
 const arriving=occupancyWorld('arrival',vortexSeconds+.01,members);assert.equal(fleetGateBusy(arriving),false);assert.equal(fleetGateActivity(arriving),undefined);
});

test('the final delayed mobile member keeps its admitted departure reservation until its own exit',()=>{
 const members=[gateMember('maximus',{routeDelay:20}),gateMember('sentri')],end=fleetVisitSeconds+vortexSeconds+20+1.5;
 const world=occupancyWorld('departure',end-.01,members);assert.equal(fleetGateBusy(world),true);assert.equal(fleetGateActivity(world).phase,'open');
 world.fleetWaves[0].seconds=end+.01;assert.equal(fleetGateBusy(world),false);assert.equal(fleetGateActivity(world),undefined);
 const arrival=occupancyWorld('arrival',vortexSeconds+1.49,members);assert.equal(fleetGateBusy(arrival),true);assert.equal(fleetGateActivity(arrival).phase,'open');arrival.fleetWaves[0].seconds=vortexSeconds+1.51;assert.equal(fleetGateBusy(arrival),false);
});

test('unknown legacy hull condition conservatively keeps a mobile fleet reservation',()=>{
 const member=gateMember('sentri');delete member.hull;const world=occupancyWorld('departure',fleetVisitSeconds+1,[member]);assert.equal(fleetGateBusy(world),true);assert.equal(fleetGateActivity(world).phase,'open');
 world.tradeRestricted=true;assert.equal(fleetGateBusy(world),false);assert.equal(fleetGateActivity(world),undefined);
});

test('a destroyed scout and a frigate still rejoining cannot reserve or light an empty gate',()=>{
 const scout=gateMember('frazi',{destroyed:true}),frigate=gateMember('thentus',{routeDelay:55,returningToRoute:true});
 const world=occupancyWorld('departure',fleetVisitSeconds+50,[scout,frigate]);
 assert.equal(fleetGateBusy(world),false);
 assert.equal(fleetGateActivity(world),undefined);
 frigate.returningToRoute=false;
 assert.equal(fleetGateBusy(world),true,'frigate has rejoined the departure approach');
 assert.equal(fleetGateActivity(world),undefined,'gate stays dark until its charge starts');
 world.fleetWaves[0].seconds=fleetVisitSeconds+55+1.5+.2;
 assert.equal(fleetGateActivity(world).phase,'open','the gate follows the frigate on its own timetable');
});
