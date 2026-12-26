// Ships the mission benchmarks fly that no dealer sells as a set (mission-combat-flight.mjs chapterShips). Each is an ordinary fit id, so
// the game's own fitting rules check its mounts and mass; it is not in the loadout catalogue, so no player screen lists it.
// Not game code: the flown mission tests and the reports use it.
import {addPilot,createWorld} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';
import {baseLoadoutId,describeLoadout,resolvePilotLoadout,retrofitOptions} from './flight-content.mjs';

// The owner's Meridian after mission 1.3 of an ordinary playthrough (Outfitter screenshot, 2026-12-24): 2,392 of 2,600 kg fitted, 9 hold
// units, every part at its regular grade. Bow Lumen pulse laser, starboard coilgun, port retrofit position with the point-defense minigun.
export const MERIDIAN_REFIT='meridian-courier~laserHead~escortScreen~~portMarines~ablativePlating~gateScanner~~fusionReactor~gimbalJets~~massExpansionS@retrofit-port=gun:defenseMinigun';
const names=new Map([[MERIDIAN_REFIT,'meridian-refit']]);
/** The short name reports print for a loadout id; a catalogue loadout is its own name. */
export const loadoutName=id=>names.get(id)??id;

/**
 * addPilot for any fit id, retrofit positions included. A weapon on a retrofit position belongs to a yard record on the account, and without
 * that record the game flies the ship without the weapon. So the positions and their weapons are bought and loaded here through the real
 * yard orders, at a separate test-mode yard: the pilot's world, credits and berth stay as addPilot left them.
 */
export function addFittedPilot(world,id,name,loadoutId,ranks){
  const wanted=describeLoadout(loadoutId,ranks);
  if(!wanted?.retrofitMounts?.length)return addPilot(world,id,name,loadoutId,ranks);
  if(world.pilots.has(id))return;
  addPilot(world,id,name,baseLoadoutId(loadoutId),ranks);
  const pilot=world.pilots.get(id),account=pilot.account,yard=createWorld('epsilon');yard.testMode=true;
  const {docked,portId}=pilot,{lastOrder,receipt}=account;
  Object.assign(pilot,{docked:true,portId:'station'});
  const order=(action,fields)=>serviceOrder(pilot,{id:(account.lastOrder??0)+1,action,...fields,expectedShipId:account.activeShipId,
    expectedShipGeneration:account.activeShipGeneration,expectedRevision:account.activeRetrofit?.revision??0},yard);
  for(const mount of wanted.retrofitMounts){
    const option=retrofitOptions(wanted.hullId).find(row=>row.mountId===mount.mountId&&row.id===mount.optionId);
    order('installRetrofit',{optionId:option.id});
    const weapon=wanted.fit.find(item=>item.mount===mount.mountId);
    if(!weapon)continue;
    order('buyOutfit',{outfitId:weapon.outfit,mountId:mount.mountId});
    if(weapon.rounds)order('rearm',{mountId:mount.mountId});
  }
  const problem=account.receipt;
  Object.assign(pilot,{docked,portId});Object.assign(account,{lastOrder,receipt});
  const fitted=resolvePilotLoadout(pilot);
  if(pilot.loadoutId!==loadoutId||fitted?.installed.length!==wanted.installed.length)throw new Error('could not fit '+loadoutId+': '+problem);
}
