import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// The distress light of a ship adrift in hyperspace, the only thing that gives its place away. A small ship: two short flashes, then a pause. A large
// one: a single long, slow flash, so a pilot can tell what it is before flying out. The light never shrinks below a few pixels. A small ship's is
// gone at STROBE_REACH; a large ship's shrinks to a faint point, which shows out to LARGE_REACH.
export const STROBE_REACH=9000,LARGE_REACH=24000;
const CYCLE=2.6,LARGE_CYCLE=4.4,FAINT=.6,FAINTEST=.3,POINT_FROM=4000;
/** How bright the light of a ship `far` metres away is at the top of its flash, 0 to 1. */
export function strobeBrightness(far,large=false){
  const near=.9*Math.max(0,1-far/STROBE_REACH)**.5;
  if(!large||far>=LARGE_REACH)return near;
  const out=Math.max(0,far-STROBE_REACH)/(LARGE_REACH-STROBE_REACH);
  return Math.max(near,FAINT+(FAINTEST-FAINT)*out);
}
/** How wide it is drawn, in metres: the same size on screen at any distance; a large ship's shrinks to a point beyond POINT_FROM. */
export const strobeSize=(far,large=false)=>Math.max(26,(large?Math.min(far,POINT_FROM):far)*.03);
export function strobeLevel(seconds,offset=0,large=false){
  if(large){
    const t=((seconds+offset)%LARGE_CYCLE+LARGE_CYCLE)%LARGE_CYCLE;
    return t<.5?t/.5:Math.max(0,1-(t-.5)/1.5);
  }
  const t=((seconds+offset)%CYCLE+CYCLE)%CYCLE,beat=t<.34?t:t-.34;
  return t<.68?Math.max(0,1-beat/.30):0;
}
export function createWreckStrobes(scene,{material,track}){
  const lights=new Map(),at=new Vector3();
  return {
    // wrecks: [{id,x,y,z,heightM,large}] in the drawn frame; eye: the camera's place in the same frame.
    frame(wrecks,eye,seconds,reduced){
      const seen=new Set();
      for(const wreck of wrecks){
        seen.add(wreck.id);
        let light=lights.get(wreck.id);
        if(!light){
          const mesh=track(MeshBuilder.CreatePlane('hyper strobe '+wreck.id,{size:1},scene),{transient:true});
          mesh.material=material('hyper strobe '+wreck.id);mesh.material.fogEnabled=false;mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;
          lights.set(wreck.id,light={mesh,offset:lights.size*.9});
        }
        at.set(wreck.x,wreck.y+wreck.heightM,wreck.z);
        const far=Vector3.Distance(at,eye),level=reduced?.55:strobeLevel(seconds,light.offset,wreck.large);
        // Drawn on the side towards the eye, so a great hull never hides its own light.
        const toEye=far>1?Math.min(far*.2,wreck.heightM*3)/far:0;
        light.mesh.position.set(at.x+(eye.x-at.x)*toEye,at.y+(eye.y-at.y)*toEye,at.z+(eye.z-at.z)*toEye);light.mesh.scaling.setAll(strobeSize(far,wreck.large));
        light.mesh.material.alpha=level*strobeBrightness(far,wreck.large);
        light.mesh.setEnabled(light.mesh.material.alpha>.01);
      }
      for(const [id,light] of lights)if(!seen.has(id)){light.mesh.material.dispose();light.mesh.dispose();lights.delete(id);}
    },
    get size(){return lights.size;},
  };
}
