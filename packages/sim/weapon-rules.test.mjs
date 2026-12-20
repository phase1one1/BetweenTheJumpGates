// Owner weapon decisions, 2026-11-27: one active secondary type, a held White Star beam, a collimator burst.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {describeLoadout,replacementFit,weapons} from './flight-content.mjs';
import {advanceShots,createDrone,cycleSeconds,fireMount,stepBursts} from './flight-combat.mjs';
import {activeSecondaryId,activeSecondaryWeapons,cycleSecondary,secondaryTypes} from './secondary-select.mjs';
import {rangerFitId} from './white-star.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {vorlonFighterFitId} from './vorlon-ships.mjs';

const dt=1/30;
function seat(fitId){
  const world=createWorld();
  addPilot(world,'p','Pilot',fitId);
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,capacitor:100});
  return {world,pilot,fit:describeLoadout(fitId)};
}
let seq=0;
const press=(world,pilot,input)=>{setInput(world,pilot.id,{seq:++seq,...input});tick(world,dt);};
// Hold the secondary trigger for `hold` ticks, release it for two, and name every weapon that fired.
const fired=(world,hold)=>{
  const seen=new Set(),old=new Set(world.shots.map(s=>s.id)),pilot=world.pilots.get('p');
  for(let i=0;i<hold+2;i++){
    press(world,pilot,{kinetic:i<hold});
    for(const shot of world.shots)if(shot.ownerId==='p' && !old.has(shot.id))seen.add(shot.weaponId);
  }
  return [...seen];
};
function dummy(world,id,x,z,hp=100000){
  const drone=createDrone(id,id,x,0,z,hp,12);
  Object.assign(drone,{shield:0,maxShield:0,armor:0,maxArmor:0});
  world.targets.push(drone);
  return drone;
}

// A Gantry with a coilgun on its stock rack and a railgun on a second mount: two different accelerators.
const mixedId=replacementFit(replacementFit(describeLoadout('gantry-standard'),'laserHead','dorsal-gun'),'railgun','port-gun').id;

test('mixed secondaries: the first fitted type is active, the other stays silent, cycling swaps them',()=>{
  const {world,pilot,fit}=seat(mixedId);
  assert.ok(fit,'the mixed Gantry fit resolves');
  const types=secondaryTypes(fit);
  assert.equal(types.length,2);
  assert.equal(activeSecondaryId(pilot,fit),types[0],'default is the first fitted type');
  assert.equal(activeSecondaryId(pilot,fit),fit.weaponGroups.secondary[0].id);
  assert.deepEqual(fired(world,60),[types[0]],'only the active type fires');
  assert.equal(cycleSecondary(pilot,fit),true);
  assert.equal(activeSecondaryId(pilot,fit),types[1]);
  pilot.kineticCooldown=0;pilot.capacitor=100;
  assert.deepEqual(fired(world,80),[types[1]],'after cycling only the other type fires');
  assert.equal(cycleSecondary(pilot,fit),true);
  assert.equal(activeSecondaryId(pilot,fit),types[0],'cycling wraps around');
});

test('the cycle key is a one-shot input, shows in the snapshot and survives a stretch of flight',()=>{
  const {world,pilot,fit}=seat(mixedId);
  const [a,b]=secondaryTypes(fit);
  press(world,pilot,{cycleSecondary:true});
  assert.equal(activeSecondaryId(pilot,fit),b);
  for(let i=0;i<20;i++)press(world,pilot,{thrust:1});
  assert.equal(activeSecondaryId(pilot,fit),b,'a held key is not a repeat: only the packet that carries the flag cycles');
  assert.equal(snapshot(world).pilots[0].secondaryChoice[fit.id],b);
  press(world,pilot,{cycleSecondary:true});
  assert.equal(activeSecondaryId(pilot,fit),a);
});

test('cycling drops a half-wound coil so the put-away type keeps no charge',()=>{
  const {pilot,fit}=seat(mixedId);
  pilot.chargeProgress=.5;
  cycleSecondary(pilot,fit);
  assert.equal(pilot.chargeProgress,0);
});

test('same-type secondaries still fire together, and there is nothing to cycle',()=>{
  const {world,pilot,fit}=seat(rangerFitId);
  assert.equal(secondaryTypes(fit).length,1);
  assert.equal(activeSecondaryWeapons(pilot,fit).length,4);
  assert.equal(cycleSecondary(pilot,fit),false);
  fireMount(world,pilot,'secondary',dt);
  assert.equal(world.shots.filter(s=>s.weaponId==='rangerFusion').length,4,'all four emitters fire on one trigger');
});

test('a single-secondary ship and a ship with no secondary are untouched',()=>{
  const {pilot,fit}=seat('meridian-courier');
  assert.equal(secondaryTypes(fit).length,1);
  assert.equal(cycleSecondary(pilot,fit),false);
  assert.equal(activeSecondaryId({},{id:'x',weaponGroups:{secondary:[]}}),null);
});

test('the White Star beam burns while fire is held, drains capacitor by the second and stops dry',()=>{
  const {world,pilot}=seat(rangerFitId);
  const gun=weapons.rangerNeutron;
  assert.equal(gun.heldBeam,true);
  assert.ok(Math.abs(gun.damage/gun.beamSeconds-76.9)<.1,'damage per second is unchanged');
  dummy(world,'a',0,800);
  const alive=[];let beamsSeen=new Set(),low=100;
  pilot.capacitor=100;
  for(let i=0;i<600;i++){
    press(world,pilot,{fire:true});
    const beam=world.shots.find(s=>s.sustained);
    if(beam)beamsSeen.add(beam.id);
    alive.push(!!beam);low=Math.min(low,pilot.capacitor);
  }
  const burn=alive.findIndex(v=>!v),lived=alive.filter(v=>v).length;
  assert.ok(alive[0] && lived>60 && burn>60,'it burns well past one second');
  assert.ok(burn<390,'but not forever: it went dark after '+burn+' ticks with the trigger still down');
  assert.equal(beamsSeen.size,1,'it does not stutter back on while the trigger is held');
  assert.ok(low<2,'the capacitor was run down to '+low);
  assert.equal(alive.slice(burn).some(v=>v),false);
});

test('the White Star beam stops on release, recovers, and can be started again',()=>{
  const {world,pilot}=seat(rangerFitId);
  dummy(world,'a',0,800);
  for(let i=0;i<45;i++)press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,1);
  const drawn=100-pilot.capacitor;
  assert.ok(drawn>20,'1.5 s of beam cost real energy, '+drawn);
  press(world,pilot,{fire:false});
  assert.equal(world.shots.filter(s=>s.sustained).length,0,'release ends the beam on the next tick');
  for(let i=0;i<40;i++)press(world,pilot,{fire:false});
  for(let i=0;i<3;i++)press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,1,'a second press lights it again');
  // Running dry latches off until the trigger is let go.
  pilot.capacitor=0;
  for(let i=0;i<20;i++)press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,0);
  pilot.capacitor=100;
  for(let i=0;i<20;i++)press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,0,'still latched while the trigger stays down');
  press(world,pilot,{fire:false});
  for(let i=0;i<30;i++)press(world,pilot,{fire:false});
  press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,1,'released, then pressed: it fires');
});

test('NPC White Star beams keep their timed discharge; only the player weapon is held',()=>{
  assert.equal(describeLoadout(rangerFitId).primary.heldBeam,true);
  assert.equal(fleetWeapons.rangerPatrolNeutron.heldBeam,undefined);
  assert.equal(fleetWeapons.rangerPatrolNeutron.beamSeconds,2.5);
});

test('the Vorlon fighter beam is held like the White Star beam: burns while fire is down, drains by the second, stops on release and dry',()=>{
  const {world,pilot}=seat(vorlonFighterFitId);
  const gun=weapons.vorlonLance;
  assert.equal(gun.heldBeam,true);
  assert.equal(gun.heldEnergyPerSecond,30);
  assert.ok(Math.abs(gun.damage/gun.beamSeconds-42.9)<.1,'damage per second is unchanged');
  dummy(world,'a',0,800);
  const alive=[],seen=new Set();let low=100;
  for(let i=0;i<600;i++){
    press(world,pilot,{fire:true});
    const beam=world.shots.find(s=>s.sustained);
    if(beam)seen.add(beam.id);
    alive.push(!!beam);low=Math.min(low,pilot.capacitor);
  }
  const burn=alive.findIndex(v=>!v);
  assert.ok(alive[0] && burn>150,'it burns well past one discharge: '+burn);
  assert.equal(seen.size,1,'one continuous beam');
  assert.ok(low<2 && alive.slice(burn).every(v=>!v),'it ran the capacitor dry and latched off');
  press(world,pilot,{fire:false});
  for(let i=0;i<40;i++)press(world,pilot,{fire:false});
  pilot.capacitor=100;
  for(let i=0;i<30;i++)press(world,pilot,{fire:true});
  assert.equal(world.shots.filter(s=>s.sustained).length,1,'released and pressed again: it burns');
  press(world,pilot,{fire:false});
  assert.equal(world.shots.filter(s=>s.sustained).length,0,'release ends it');
});

const collimator='meridian-courier~precisionEmitter~compactScreen';

test('the thread collimator looses a burst of three in about the time one shot took, for twice the energy',()=>{
  const {world,pilot,fit}=seat(collimator);
  const gun=fit.primary,old=weapons.thread;
  assert.equal(gun.id,'threadBurst');
  assert.equal(gun.energyCost,2*old.energyCost,'twice the old energy per trigger, not three times');
  assert.equal(gun.burstShots,3);
  assert.equal(gun.cooldown,old.cooldown,'the cycle is still the old 0.62 s');
  const target=dummy(world,'a',0,800);
  fireMount(world,pilot,'primary',dt);
  assert.equal(pilot.capacitor,100-gun.energyCost,'the whole burst is paid at the trigger');
  const ticks=[];
  for(let t=0;t<30;t++){
    stepBursts(world,pilot,dt);
    advanceShots(world,dt);
    ticks.push(world.shots.filter(s=>s.weaponId==='threadBurst'&&s.birthTick===world.tick).length);
    world.tick++;
  }
  // The first pulse left at the trigger; the next two follow every 0.1 s.
  const all=world.shots.filter(s=>s.weaponId==='threadBurst');
  assert.ok(all.length<=3);
  assert.equal(pilot.capacitor,100-gun.energyCost,'the follow-up shots cost nothing more');
  assert.ok(Math.abs((target.maxHull-target.hull)-3*gun.damage)<1e-6,'three pulses landed, '+(target.maxHull-target.hull));
  assert.ok(gun.burstSeconds*(gun.burstShots-1)<=.2+1e-9,'the burst takes 0.2 s');
  // Numbers for the record: damage per second at full power scale.
  const newDps=3*gun.damage/gun.cooldown,oldDps=old.damage/old.cooldown;
  assert.ok(newDps>oldDps && newDps<oldDps*1.4,'modest rise: '+oldDps.toFixed(1)+' to '+newDps.toFixed(1));
  assert.ok(cycleSeconds(gun,1)===gun.cooldown);
});

test('a burst follows the trigger through the real tick and ends if the ship docks or is disabled',()=>{
  const {world,pilot}=seat(collimator);
  const target=dummy(world,'a',0,800);
  press(world,pilot,{fire:true});
  press(world,pilot,{fire:false});
  for(let i=0;i<8;i++)press(world,pilot,{fire:false});
  assert.ok(Math.abs((target.maxHull-target.hull)-3*weapons.threadBurst.damage)<1e-6);
  // A second burst cut off by disabling the ship.
  pilot.energyCooldown=0;pilot.capacitor=100;
  press(world,pilot,{fire:true});
  assert.equal(pilot.burstLeft,2);
  pilot.disabled=true;
  const hull=target.hull;
  for(let i=0;i<10;i++)tick(world,dt);
  assert.equal(target.hull,hull,'the unfired pulses are lost with the helm');
  assert.equal(pilot.burstLeft,0);
});
