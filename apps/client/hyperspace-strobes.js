import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// The distress light of a ship adrift in hyperspace: two short flashes, then a pause. It never shrinks below a few pixels, so a dark hull is
// found by its light long before its shape stands out.
export const STROBE_REACH=9000;
const CYCLE=2.6;
export function strobeLevel(seconds,offset=0){
  const t=((seconds+offset)%CYCLE+CYCLE)%CYCLE,beat=t<.34?t:t-.34;
  return t<.68?Math.max(0,1-beat/.30):0;
}
export function createWreckStrobes(scene,{material,track}){
  const lights=new Map(),at=new Vector3();
  return {
    // wrecks: [{id,x,y,z,heightM}] in the drawn frame; eye: the camera's place in the same frame.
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
        const far=Vector3.Distance(at,eye),level=reduced?.55:strobeLevel(seconds,light.offset);
        light.mesh.position.copyFrom(at);light.mesh.scaling.setAll(Math.max(26,far*.03));
        light.mesh.material.alpha=level*Math.max(0,1-far/STROBE_REACH)**.5*.9;
        light.mesh.setEnabled(light.mesh.material.alpha>.01);
      }
      for(const [id,light] of lights)if(!seen.has(id)){light.mesh.material.dispose();light.mesh.dispose();lights.delete(id);}
    },
    get size(){return lights.size;},
  };
}
