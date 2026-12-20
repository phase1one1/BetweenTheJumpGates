// Browser fixture: survey every hull model against its sim weapon mounts.
// For each mount offset it reports whether the muzzle lies on the visible hull or hidden under or inside it.
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {createShuttleFactory} from '../../apps/client/shuttle.js';
import {createFleetHull,isFleetHull} from '../../apps/client/fleet-hulls.js';
import {createRangeDrone} from '../../apps/client/range-drone.js';
import {shipSales,describeLoadout} from '../../packages/sim/flight-content.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};

const canvas=document.querySelector('canvas'),engine=new Engine(canvas,true);
const scene=new Scene(engine);
const metal=new StandardMaterial('m',scene),signal=new StandardMaterial('s',scene);
const makeShip=createShuttleFactory(scene);
const craft=id=>id==='drone'?createRangeDrone(scene,metal,signal):isFleetHull(id)?createFleetHull(scene,id)
  :makeShip(id,id==='starfury'?'aurora':id==='raider'?'kestrel':id,id==='raider'?'raider':undefined);
function hullMeshes(root){return root.getChildMeshes(false).filter(m=>m.isEnabled()&&m.getTotalVertices()>0&&!/(weapon|barrel|muzzle|beam|plume|exhaust|nozzle|maneuver|impact|shot)/i.test(m.name));}
function cast(meshes,origin,dir,max=400){
  const ray=new Ray(origin,dir.normalize(),max);let best;
  for(const mesh of meshes){
    const world=mesh.computeWorldMatrix(true),local=Ray.Transform(ray,world.clone().invert());
    const hit=mesh.intersects(local,false,undefined,false,world);
    if(hit.hit&&(!best||hit.distance<best))best=hit.distance;
  }
  return best;
}
window.surveyHull=(id,mounts)=>{
  const root=craft(id),meshes=hullMeshes(root);root.computeWorldMatrix(true);
  let lo=new Vector3(1e9,1e9,1e9),hi=lo.negate();
  for(const m of meshes){m.computeWorldMatrix(true);const b=m.getBoundingInfo().boundingBox;lo=Vector3.Minimize(lo,b.minimumWorld);hi=Vector3.Maximize(hi,b.maximumWorld);}
  const out={id,bounds:{min:lo.asArray().map(v=>+v.toFixed(2)),max:hi.asArray().map(v=>+v.toFixed(2))},mounts:[]};
  // Centreline bow: frontmost surface on x=0 over the hull's y range.
  let bow;
  for(let y=lo.y;y<=hi.y;y+=.1){
    const d=cast(meshes,new Vector3(0,y,hi.z+50),new Vector3(0,0,-1));
    if(d!==undefined){const z=hi.z+50-d;if(!bow||z>bow.z)bow={x:0,y:+y.toFixed(2),z:+z.toFixed(2)};}
  }
  out.bow=bow;
  out.noseProfile=[];
  for(let y=lo.y;y<=hi.y;y+=.25){const d=cast(meshes,new Vector3(0,y,hi.z+50),new Vector3(0,0,-1));if(d!==undefined)out.noseProfile.push([+y.toFixed(2),+(hi.z+50-d).toFixed(2)]);}
  for(const [mid,[x,y,z]] of mounts){
    const ahead=cast(meshes,new Vector3(x,y,z),new Vector3(0,0,1));
    const frontFromFar=cast(meshes,new Vector3(x,y,hi.z+50),new Vector3(0,0,-1));
    const above=cast(meshes,new Vector3(x,hi.y+30,z),new Vector3(0,-1,0));
    const below=cast(meshes,new Vector3(x,lo.y-30,z),new Vector3(0,1,0));
    const topY=above===undefined?null:+(hi.y+30-above).toFixed(2),botY=below===undefined?null:+(lo.y-30+below).toFixed(2);
    const hullZ=frontFromFar===undefined?null:+(hi.z+50-frontFromFar).toFixed(2);
    out.mounts.push({id:mid,offset:[x,y,z],blockedAheadBy:ahead===undefined?null:+ahead.toFixed(2),frontSurfaceZ:hullZ,
      topSurfaceY:topY,bottomSurfaceY:botY,
      hiddenFromAbove:topY!==null&&topY>y+.15,onUndersideOnly:botY!==null&&topY!==null&&y<=botY+.4});
  }
  root.dispose();return out;
};
const mountsFor=id=>{
  const out=new Map();
  const hull=equipment.hulls[id];
  for(const m of hull?.mounts??[])if(m.offset)out.set(m.id,m.offset);
  const sale=shipSales.find(s=>s.hullId===id);
  if(sale){
    const fit=describeLoadout(sale.loadoutId);
    for(const [g,list] of Object.entries(fit.weaponGroups))for(const w of list)out.set(g+':'+w.mountId,w.offset);
  }
  const fleet=fleetFits[id];
  if(fleet)for(const b of fleet.battery??[])out.set('npc:'+b.id,b.offset);
  return [...out];
};
window.surveyCatalog=[...new Set([...shipSales.map(s=>s.hullId),...Object.keys(fleetFits),'raider','drone'])].map(id=>[id,mountsFor(id)]);
