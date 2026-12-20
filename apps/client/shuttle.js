import {createStarfury} from './starfury.js';
import {civilExterior} from './civil-ships.js';
import {createFactionFighter} from './faction-fighters.js';
import {createWhiteStar} from './white-star.js';
import {createCaravanFreighter} from './caravan-freighter.js';
import {createFleetHull,isFleetHull} from './fleet-hulls.js';
import {originalFinishes} from './original-hull-kit.js';
import {buildMeridian} from './meridian.js';
import {buildKestrel} from './kestrel.js';
import {buildFrontier} from './frontier-lighter.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

// Player hull factory. The game's own designs (Meridian shuttle, Kestrel escort and its raider conversion, Frontier
// cargo lighter; polished 2026-12-04 in meridian.js, kestrel.js and frontier-lighter.js on original-hull-kit.js) are
// built once per scene as disabled template meshes, one per material, and cloned per pilot with shared geometry.
// Every other hull id is handed to its own module. The local nose points toward +Z.
export function createShuttleFactory(scene) {
  const templates=new Map();
  const template=(key,build)=>{
    if(!templates.has(key))templates.set(key,build(scene,originalFinishes(scene)));
    return templates.get(key);
  };
  const meridian=template('meridian',buildMeridian);
  return (id,hullId,variant) => {
    if(hullId==='white-star') return createWhiteStar(scene,'pilot '+id);
    if(hullId==='caravan') return createCaravanFreighter(scene,'pilot '+id);
    if(isFleetHull(hullId)) return createFleetHull(scene,hullId,'pilot '+id);
    if(hullId==='aurora'||hullId==='starfury'||hullId==='psi-starfury')
      return createStarfury(scene,'pilot '+id,{livery:hullId==='psi-starfury'?'psi':'earth'});
    if(['swift','gantry','lantern'].includes(hullId)) return civilExterior(scene,hullId,'pilot '+id);
    if(['frazi','sentri','flyer','nial','sky_serpent'].includes(hullId)) return createFactionFighter(scene,hullId,'pilot '+id);
    const root=new TransformNode('pilot '+id,scene);
    let sourceMeshes=meridian;
    if(hullId==='kestrel') sourceMeshes=variant==='raider'
      ? template('kestrel-raider',(s,F)=>buildKestrel(s,F,true))
      : template('kestrel',(s,F)=>buildKestrel(s,F,false));
    if(hullId==='frontier') sourceMeshes=template('frontier',buildFrontier);
    for(const source of sourceMeshes) {
      const instance=source.clone(id+' '+source.name.replace(/ template$/,''),root,true);
      instance.setEnabled(true);
    }
    return root;
  };
}
