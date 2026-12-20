import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,applyHit,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {prizeChampions} from './prize-champions.mjs';

// Owner report: a single raider shot killed a full-health Meridian. Measured against the real damage model, no NPC
// volley comes close (the biggest, a champion capital salvo of two lasers, takes about 37% of a Meridian). These tests
// pin that ceiling so a data typo or a damage-application bug (a sustained beam applying its whole damage every tick,
// a tier multiplier applied twice) fails here instead of in the owner's cockpit.
const dt=1/30;
function meridian(){
  const world=createWorld();
  addPilot(world,'p','Meridian','meridian-courier');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:0,y:9000,z:0,docked:false}); // clear of every port and gate safe zone
  return {world,pilot};
}
const health=ship=>ship.shield+ship.armor+ship.hull;
// One projectile or beam pulse, as a share of a full Meridian. Raised from .25 to .35 for the Vorchan's heavy forward plasma
// gun (about 55 damage, loadout plan 2026-11-28): a champion crew's shot takes 33%, still nowhere near a one-shot kill.
const SINGLE_SHOT_CEILING=.35;
const VOLLEY_CEILING=.45;        // a paired capital salvo landing in the same tick
const BEAM_TICK_CEILING=.05;     // one tick of a sustained beam

test('no NPC weapon, at any captain tier, takes a Meridian from full health with one shot or one volley',()=>{
  for(const tier of ['standard','veteran','champion']){
    for(const [hullId,fit] of Object.entries(fleetFits)){
      const weapon=trafficWeapon({hullId,kind:'raider',captainTier:tier});
      if(!weapon)continue;
      const {pilot}=meridian();
      const full=health(pilot);
      const shots=weapon.beamSeconds>0 ? 1 : (weapon.salvoSize ?? 1);
      const damage=weapon.beamSeconds>0 ? weapon.damage*dt/weapon.beamSeconds : weapon.damage;
      for(let i=0;i<shots;i++)applyHit(pilot,{...weapon,damage},0,undefined);
      const lost=(full-health(pilot))/full;
      assert.ok(pilot.hull>0,hullId+' '+tier+' killed a full Meridian in one volley');
      const ceiling=weapon.beamSeconds>0 ? BEAM_TICK_CEILING : shots>1 ? VOLLEY_CEILING : SINGLE_SHOT_CEILING;
      assert.ok(lost<=ceiling,hullId+' '+tier+' '+weapon.id+' takes '+(lost*100).toFixed(1)+'% of a Meridian (ceiling '+ceiling*100+'%)');
    }
  }
  for(const [key,champion] of Object.entries(prizeChampions)){
    const weapon=trafficWeapon({hullId:'starfury',kind:'raider',championKey:key,captainTier:'champion'});
    const {pilot}=meridian();
    const full=health(pilot);
    applyHit(pilot,{...weapon},0,undefined);
    assert.ok((full-health(pilot))/full<=SINGLE_SHOT_CEILING,key+' '+champion.weapon+' single shot');
  }
});

test('flown fights: the most any raider hurts a full Meridian in one tick is a small share of its health',()=>{
  for(const [hullId,tier] of [['starfury','standard'],['starfury','champion'],['salt-jackal','champion'],['frazi','champion'],['vorchan','champion']]){
    const {world,pilot}=meridian();
    const fit=fleetFits[hullId];
    const ship={id:'r1',kind:'raider',hullId,name:'Raider',x:0,y:9000,z:300,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
      aggressor:'p',alertSeconds:3600,responseDelay:0};
    crewShip(ship,'outlaw');
    commissionCaptain(ship,'pirate',undefined,tier,'epsilon');
    world.raiders.push(ship);
    const full=health(pilot);
    let before=full,worst=0,hits=0;
    for(let i=0;i<30*25 && pilot.hull>0;i++){
      world.tick++;
      rechargeNpcs(world,dt);trainingResponse(world,dt);advanceShots(world,dt);
      const lost=before-health(pilot);
      if(lost>1e-6)hits++;
      worst=Math.max(worst,lost);before=health(pilot);
    }
    assert.ok(hits>0,hullId+' '+tier+' never hit the stationary Meridian, so the check proved nothing');
    assert.ok(worst/full<=SINGLE_SHOT_CEILING,hullId+' '+tier+' took '+(worst/full*100).toFixed(1)+'% of a Meridian in one tick');
  }
});
