// The joined pilot in another ship, on a staging host (Linux Node): a fresh one of that loadout lends its hull, guns and shields.
import {addPilot} from '../../../packages/sim/flight.mjs';
const KEEP=new Set(['id','name','legalId','account','x','y','z','yaw','pitch','roll','speed','docked','portId','seq']);
export function refit(h,pilot,loadout){
  const world=h.worldOf(pilot);addPilot(world,'refit','Refit',loadout);const donor=world.pilots.get('refit');world.pilots.delete('refit');
  for(const key of Object.keys(donor))if(!KEEP.has(key))pilot[key]=donor[key];
  for(const key of ['loadout','outfits','shipId','hullId'])if(donor.account?.[key]!==undefined)pilot.account[key]=donor.account[key];
}
