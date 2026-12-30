import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {evacuationHullScale} from '../../packages/sim/ship-boxes.mjs';
import {createFleetHull,isFleetHull} from './fleet-hulls.js';
import {createHullTemplates} from './hull-templates.js';
import {createStarfury} from './starfury.js';
import {createFactionFighter} from './faction-fighters.js';
import {createNial} from './nial.js';
import {civilExterior} from './civil-ships.js';
import {createRangeDrone} from './range-drone.js';
import {createFleetBatteryFactory} from './fleet-battery-model.js';
import {registerTransitHull} from './gate-crossing.js';

// The frame budget controls when these factories run. A template owns its
// finishes and geometry. A live hull owns its effects, decals and animation.
export function createNpcHulls(scene,{traffic,box,steel,pale,dark,orange,red,makeShip,ownHullFinishes,
  shipLod,shipEffects,mountShipEffects,onAttach,weaponGlow,queue}){
  const mountFleetBattery=createFleetBatteryFactory(scene);
  const templates=createHullTemplates(scene,createFleetHull,queue);
  const {copyHull,fleetHull}=templates;
  const fighters={aurora:()=>createStarfury(scene,'Starfury template'),
    'psi-starfury':()=>createStarfury(scene,'Psi Corps Starfury template',{livery:'psi'})};
  for(const id of ['nial','frazi','sentri','flyer','sky_serpent'])fighters[id]=()=>createFactionFighter(scene,id,id+' template');
  fighters.nial.steps=()=>createNial.steps(scene,'nial template');
  // Builds, in slices, what the first ship of this hull would have to wait for. Hulls that own their builder state have nothing to share.
  // `want`: {rank, budget} in the queue. A promise of whether it could be built, or false when there is nothing to build.
  const templateOf=hullId=>hullId==='starfury'?'aurora':hullId;
  function prepare(hullId,want){
    const id=templateOf(hullId);
    return Object.hasOwn(fighters,id)?templates.prepareLater(id,fighters[id],want):templates.prepareFleetLater(id,want);
  }
  /** This contact's hull still has to be built before a copy of it can be attached. */
  function missing(t){
    const id=templateOf(t.hullId??(t.kind==='patrol'?'aurora':undefined));
    return t.kind!=='salvage' && (Object.hasOwn(fighters,id)?!templates.has(id):templates.missing(id));
  }
  function buildTraffic(t){
    let root;
    let engineHull=t.hullId;
    if(t.kind==='salvage'){
      root=new TransformNode(t.name,scene);
      box('salvage container',[3,2.4,2.7],[0,0,0],steel,root);
      for(const x of [-1.2,1.2]){
        box('container band',[.18,2.52,2.82],[x,0,0],pale,root);
      }
      for(const y of [-.95,.95])box('cargo edge',[3.1,.15,2.82],[0,y,0],dark,root);
      box('salvage beacon',[.22,.22,.22],[0,1.28,0],orange,root);
    }else if (engineHull==='white-star' || isFleetHull(engineHull)) root=fleetHull(engineHull,t.name);
    else if (['starfury','aurora'].includes(engineHull) || (!engineHull && t.kind==='patrol')) {
      engineHull='aurora';
      root=copyHull('aurora',fighters.aurora,'patrol '+t.id);
    } else if (engineHull==='psi-starfury') {
      engineHull='aurora';
      root=copyHull('psi-starfury',fighters['psi-starfury'],'patrol '+t.id);
    } else if (['nial','frazi','sentri','flyer','sky_serpent'].includes(engineHull)) {
      root=copyHull(engineHull,fighters[engineHull],t.name);
    } else if (['meridian','kestrel','frontier','caravan'].includes(engineHull)) root=makeShip(t.id,engineHull);
    else {
      if (!['swift','gantry'].includes(engineHull)) engineHull='lantern';
      root=civilExterior(scene,engineHull,t.name);
      if (t.id==='evacuation-transport') root.scaling.setAll(evacuationHullScale);
    }
    if(t.kind!=='salvage')shipLod.track(root,engineHull+':'+(t.hullId??''));
    ownHullFinishes(root);
    if(t.kind!=='salvage')shipEffects.set(root,mountShipEffects(root,engineHull,undefined,onAttach,t.kind==='raider'));
    if(t.armed)mountFleetBattery(root,t.hullId);
    weaponGlow.occlude(root);
    root.metadata={...root.metadata,hullId:t.hullId,raider:t.kind==='raider'&&!t.missionEntity&&!t.faction,keepDrawn:!!t.missionEntity || t.kind==='salvage' || /planet-killer/.test(t.hullId??'')};
    registerTransitHull(root);
    return root;
  }
  function buildTarget(t){
    let root;
    if(t.hullId==='white-star'){root=fleetHull(t.hullId,t.name);registerTransitHull(root);}
    else if(t.escortRaider){root=makeShip(t.id,'kestrel','raider');registerTransitHull(root);}
    else if(t.hullId==='salt-jackal') {
      root=createFleetHull(scene,'salt-jackal',t.name);
    } else root=createRangeDrone(scene,dark,red);
    const engineHull=t.hullId==='white-star' ? 'white-star' : t.escortRaider ? 'kestrel' : t.hullId==='salt-jackal' ? 'salt-jackal' : 'drone';
    shipLod.track(root,engineHull+':'+(t.hullId??''));
    shipEffects.set(root,mountShipEffects(root,engineHull,undefined,onAttach,!!t.escortRaider));
    mountFleetBattery(root,t.hullId);
    weaponGlow.occlude(root);
    root.metadata={...root.metadata,hullId:t.hullId,raider:!!t.escortRaider,keepDrawn:!!t.missionEntity};
    return root;
  }
  return {templates,prepare,missing,build:(roots,t)=>roots===traffic?buildTraffic(t):buildTarget(t)};
}
