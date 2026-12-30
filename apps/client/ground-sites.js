import {createKiloStation} from './kilo-station.js';
import {createPalaceCourt} from './palace-court.js';
import {createCitySite} from './city-site.js';
import {narnStyle} from './narn-site.js';
import {minbarStyle} from './minbar-site.js';
import {refugeStyle} from './refuge-site.js';
import {farmStyle,seaStyle,surveyStyle} from './colony-site.js';
import {AHEAD,outOfSight} from './build-queue.js';
import {kiloGroundFrame} from '../../packages/sim/kilo-site.mjs';
import {lookOf} from '../../packages/sim/ground-look.mjs';
import {stationDesignFor} from '../../packages/sim/station-designs.mjs';

// What stands on a planet landing site: the weather station everywhere, or the site named by the port's design form
// (packages/sim/station-designs.mjs). A site is built once, in slices (build-queue.js): on the way to its system, else after the arrival.
// It is shown when it is whole, never before; a new state of it (ground-look.mjs) likewise replaces the old one when it is whole.
const city=style=>({steps:(scene,material)=>createCitySite.steps(scene,material,style)});
const builders={palace:createPalaceCourt,oldcity:city(narnStyle),farm:city(farmStyle),sea:city(seaStyle),survey:city(surveyStyle),circle:city(refugeStyle),crystalcity:city(minbarStyle)};
// The nearer the pilot, the more of a frame an unfinished site may take: [metres, rank in the queue, milliseconds]. Closer than the last it is finished at once.
const NEED=[[Infinity,5,4],[9000,2,8],[4000,0,16]],AT_ONCE=1200;

export function createGroundSites(scene,material,stationFinish,{queue,sites=builders}){
  const kilo=createKiloStation(scene,material,stationFinish),built=new Map(); // form -> the site, whole
  const failed=new Set(); // forms, so at most one entry each
  const formOf=site=>{const form=site&&stationDesignFor(site.id)?.form;return Object.hasOwn(sites,form)?form:null;};
  const keyOf=form=>'site '+form;
  // Queue what this site needs to look like that. A promise, or nothing when it does already.
  function start(form,look,rows,want){
    const site=built.get(form),key=keyOf(form);
    if(failed.has(form)||site?.dressed(look,rows))return;
    if(queue.has(key)){queue.want(key,want);return;}
    const steps=function*(){
      const whole=built.get(form)??(yield* outOfSight(scene,sites[form].steps(scene,material,stationFinish)));
      yield* whole.dress(look,rows);
      return whole;
    };
    const over=queue.add(key,steps(),{...want,done:whole=>built.set(form,whole)});
    over.then(ok=>{if(!ok)failed.add(form);});
    return over;
  }
  function need(site){
    const eye=scene.activeCamera?.globalPosition,away=eye?Math.hypot(eye.x-site.x,eye.y-site.y,eye.z-site.z):Infinity;
    const [,rank,budget]=NEED.findLast(([metres])=>away<=metres);
    return {rank,budget,now:away<AT_ONCE};
  }
  let wanted=null;
  return {
    roots:()=>[kilo.root,...[...built.values()].map(entry=>entry.root)],
    // `groundLook` {portId, look, districts} comes with the pilot's snapshot when the campaign has changed this place.
    // `now`: nobody sees the frames (a port screen covers them), so finish it at once.
    place(site,groundLook,{now=false}={}){
      const form=formOf(site),look=lookOf(site,groundLook),rows=site&&groundLook?.portId===site.id?groundLook.districts:undefined;
      kilo.place(form?null:site||null);
      if(wanted&&wanted!==form)queue.want(keyOf(wanted),{rank:AHEAD});
      wanted=form;
      if(form){
        const {now:close,...want}=need(site);
        start(form,look,rows,want);
        if(now||close){
          queue.finish(keyOf(form));
          start(form,look,rows,want);queue.finish(keyOf(form)); // it may have been on its way to another state
        }
      }
      for(const [key,entry] of built)entry.place(key===form?kiloGroundFrame(site):null);
    },
    /** Build the site of a system the pilot is on the way to. A promise, or false when it stands already. */
    prepare(site){
      const form=formOf(site);
      if(!form||built.has(form)||failed.has(form)||queue.has(keyOf(form)))return false;
      return start(form,undefined,undefined,{rank:AHEAD});
    },
    frame(seconds){kilo.frame(seconds);for(const entry of built.values())entry.frame(seconds);},
  };
}
