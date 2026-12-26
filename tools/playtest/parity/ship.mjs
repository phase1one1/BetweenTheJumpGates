// The ship a person flew, from the logged loadout string: every rolled part, and the weapon on a yard position.
import {addFittedPilot} from '../../../packages/sim/benchmark-loadouts.mjs';
import {addPilot} from '../../../packages/sim/flight.mjs';
import {resolvePilotLoadout} from '../../../packages/sim/flight-content.mjs';
import {readFileSync} from 'node:fs';
import {LOG} from './fights.mjs';

/** The ships people really had in a mission, newest first; when nobody is on record there, those of its chapter. [{ship,rank,time,here}] */
export function shipsIn(mission,chapter,file=LOG){
  if(!file)return [];
  const rows=readFileSync(file,'utf8').split('\n').filter(row=>row.includes('"kind":"combat"')).map(row=>JSON.parse(row)).filter(row=>row.ship).reverse(),here=rows.filter(row=>row.mission?.id===mission),from=here.length?here:rows.filter(row=>row.chapter===chapter);
  return [...new Map(from.toReversed().map(row=>[row.ship,{ship:row.ship,rank:row.rank,time:row.time,here:!!here.length}])).values()].sort((a,b)=>a.time<b.time?1:-1);
}
// The captain on that save had trained the ship's load; without it half of the logged ships are too heavy to exist.
const RANKS={'mass-1':3,'cargo-1':3};
const plain=id=>id.replace(/(@|,)(retrofit[\w-]*)=(\w+):([^,]+)/g,(_,start,mount,option,part)=>`${start}${mount}=${option}:${part.split('_')[0]}`);
/** Adds the pilot. Returns what could not be had, in words, or null. */
export function boardAs(world,id,name,ship){
  const why=boarded(world,id,name,ship),pilot=world.pilots.get(id);
  if(!resolvePilotLoadout(pilot))throw Error('the ship does not stand: '+ship);
  return why;
}
const trained=(world,id)=>{const pilot=world.pilots.get(id);pilot.account.training={...pilot.account.training,ranks:{...RANKS}};return pilot;};
function boarded(world,id,name,ship){
  try{addFittedPilot(world,id,name,ship,RANKS);trained(world,id);return null;}catch{world.pilots.delete(id);}
  // A yard sells no rolled part: fits the plain one, then gives it the logged roll.
  try{
    const sold=plain(ship);addFittedPilot(world,id,name,sold,RANKS);const pilot=trained(world,id);
    for(const [,mount,part] of ship.matchAll(/(retrofit[\w-]*)=\w+:([^,]+)/g)){const item=pilot.account.items.find(row=>row.id===pilot.account.hardwareMounts?.[mount]?.itemId);if(item)item.outfitId=part;}
    pilot.loadoutId=ship;pilot.account.activeRetrofit.fitId=ship;
    if(resolvePilotLoadout(pilot))return null;
  }catch{/* below */}
  world.pilots.delete(id);
  addPilot(world,id,name,ship.replace(/@.*/,rest=>{const kept=rest.slice(1).split(',').filter(part=>!part.startsWith('retrofit'));return kept.length?'@'+kept.join(','):'';}),RANKS);trained(world,id);
  return 'without the weapon on the yard position';
}
