import {createKiloStation} from './kilo-station.js';
import {createPalaceCourt} from './palace-court.js';
import {kiloGroundFrame} from '../../packages/sim/kilo-site.mjs';
import {lookOf} from '../../packages/sim/ground-look.mjs';
import {stationDesignFor} from '../../packages/sim/station-designs.mjs';

// What stands on a planet landing site: the weather station everywhere, or the site named by the port's design form
// (packages/sim/station-designs.mjs). A site is built the first time a pilot is in a system that has it.
const builders={palace:createPalaceCourt};
export function createGroundSites(scene,material,stationFinish){
  const kilo=createKiloStation(scene,material,stationFinish),built=new Map();
  const formOf=site=>{const form=site&&stationDesignFor(site.id)?.form;return Object.hasOwn(builders,form)?form:null;};
  return {
    roots:()=>[kilo.root,...[...built.values()].map(entry=>entry.root)],
    // `groundLook` {portId, look} comes with the pilot's snapshot when the campaign has changed this place.
    place(site,groundLook){
      const form=formOf(site);
      kilo.place(form?null:site||null);
      if(form&&!built.has(form))built.set(form,builders[form](scene,material,stationFinish));
      for(const [key,entry] of built)entry.place(key===form?kiloGroundFrame(site):null,lookOf(site,groundLook));
    },
    frame(seconds){kilo.frame(seconds);for(const entry of built.values())entry.frame(seconds);},
  };
}
