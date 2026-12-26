// Shadow ships open no jump point: when one leaves (a traffic row with a departing `vortex`) it fades out where it is. The picture alone; the
// server removes the ship at the same moment as any other. fadesAway(row) also keeps the jump point and its sound away (vortex-fx.js,
// vortex-playback.mjs). A ship that shares somebody else's jump point still goes through it.
import {FADING_HULLS} from '../../packages/sim/mission-transit.mjs';
import {createOwnHullParts,meshesOf} from './own-hull-parts.js';
const FROM=.1,UNTIL=1.7;// seconds after it starts to leave; it would start moving into its jump point at 1.2
const ease=value=>value*value*(3-2*value);
export const fadesAway=row=>row?.vortex?.kind==='depart'&&row.vortex.shared===undefined&&FADING_HULLS.has(row.hullId);
export const fadeAt=age=>1-ease(Math.max(0,Math.min(1,(age-FROM)/(UNTIL-FROM))));

// A ship that fades is drawn with hull parts of its own (own-hull-parts.js).
export function createShadowFade({modelFor,cloneTree}){
  const clocks=new Map();// ship id -> {age, at}: advanced here between snapshots so the fade has no steps
  const own=createOwnHullParts(cloneTree),roots=new Map();// ship id -> the model that fades
  const restore=id=>{own.give(roots.get(id));roots.delete(id);};
  return {
    sync(state,seconds){
      const live=new Set();
      for(const row of state.traffic??[]){
        if(!fadesAway(row))continue;
        live.add(row.id);
        let clock=clocks.get(row.id);
        if(!clock||clock.age!==row.vortex.age)clocks.set(row.id,clock={age:row.vortex.age,at:seconds});
      }
      for(const id of clocks.keys())if(!live.has(id)){clocks.delete(id);restore(id);}
    },
    active:()=>clocks.size>0,
    frame(seconds){
      for(const [id,clock] of clocks){
        const root=modelFor(id);if(!root||root.isDisposed?.())continue;
        const left=fadeAt(clock.age+Math.min(.35,seconds-clock.at));
        if(roots.get(id)!==root){restore(id);roots.set(id,root);}
        const parts=own.take(root);
        for(const part of parts)part.setEnabled(left>.01);
        for(const mesh of meshesOf(parts))mesh.visibility=left;
      }
    },
    dispose(){clocks.clear();roots.clear();own.clear();},
  };
}
