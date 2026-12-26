import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,setInput,tick} from './flight.mjs';
import {MERIDIAN_REFIT,addFittedPilot,loadoutName} from './benchmark-loadouts.mjs';
import {chapterShips,benchmarkFit} from './mission-combat-flight.mjs';
import {describeLoadout,flightLoadouts,getFittingOutfit,resolvePilotLoadout} from './flight-content.mjs';
import {outfitAvailable} from './faction-dealer.mjs';
import {portById} from './port-services.mjs';

const seat=loadout=>{const world=createWorld('epsilon');addFittedPilot(world,'p','Pilot',loadout);return {world,pilot:world.pilots.get('p')};};

test('the refitted Meridian matches the totals on the owner’s Outfitter screen',()=>{
  const fit=describeLoadout(MERIDIAN_REFIT);
  assert.deepEqual([fit.hullId,fit.massKg,fit.hull.outfitMassKg,fit.hull.cargoCrates],['meridian',2392,2600,9]);
  assert.equal(loadoutName(MERIDIAN_REFIT),'meridian-refit');
});

test('a new captain can buy every part of it at Babylon 5, and no player list offers the set',()=>{
  const {pilot}=seat(MERIDIAN_REFIT),station=portById.get('station');pilot.portId='station';
  const starter=new Set(describeLoadout('meridian-courier').installed.map(item=>item.id));
  for(const {id} of describeLoadout(MERIDIAN_REFIT).installed)
    assert.ok(starter.has(id)||outfitAvailable(pilot,station.services.hangar,'epsilon',getFittingOutfit(id),{year:2258,flags:{}}),id);
  assert.ok(!flightLoadouts.some(fit=>fit.id===MERIDIAN_REFIT));
});

test('every benchmark ship flies with all its parts, retrofit weapons loaded, and an untouched account',()=>{
  const plain=seat('meridian-courier').pilot;
  for(const loadout of new Set([1,2,3,4,5].flatMap(chapter=>[benchmarkFit(chapter).loadout,...chapterShips[chapter]]))){
    const {world,pilot}=seat(loadout),wanted=describeLoadout(loadout);
    const check=()=>assert.deepEqual(resolvePilotLoadout(pilot)?.installed.map(item=>item.id).sort(),wanted.installed.map(item=>item.id).sort(),loadout);
    check();
    for(const mount of wanted.retrofitMounts??[]){
      const weapon=wanted.weaponGroups.secondary.find(row=>row.mountId===mount.mountId);
      if(weapon?.ammo)assert.equal(pilot.mountAmmo[mount.mountId],weapon.rounds,loadout+' '+mount.mountId);
    }
    assert.deepEqual([pilot.account.credits,pilot.account.lastOrder,pilot.docked,pilot.portId],[plain.account.credits,plain.account.lastOrder,plain.docked,plain.portId],loadout);
    assert.deepEqual([pilot.hull,pilot.armor,pilot.shield],[pilot.maxHull,pilot.maxArmor,pilot.maxShield],loadout);
    for(let seq=1;seq<=30;seq++){setInput(world,'p',{seq,thrust:1});tick(world,1/30);}
    check();
  }
});
