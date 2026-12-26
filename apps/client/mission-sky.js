import {missionSkies} from '../../packages/sim/mission-skies.mjs';
import {worldHaze,worldMaterial} from './gas-giant.js';

// Dresses the bodies of a system for a mission scene (node field `sky`, mission-skies.mjs). The spheres stay where they are, so gravity,
// shadows, the radar and every save are untouched: only the material on them changes, and it goes back when the scene ends.
export function createMissionSky(scene,{camera,key,bodyViews,make=worldMaterial,haze=worldHaze}) {
  let name=null,system=null,dressed=[];
  function undress() {
    for(const {mesh,own,material} of dressed) {
      if(!mesh.isDisposed()&&mesh.material===material)mesh.material=own;
      material.dispose();
    }
    dressed=[];
  }
  return {
    /** Once per snapshot, after the system's own dressing. */
    set(next,systemId) {
      if(next===name&&systemId===system)return;
      undress();name=next;system=systemId;
      const looks=missionSkies[next]?.bodies;
      if(!looks)return;
      for(const {id,view} of bodyViews()) {
        const look=looks[id];if(!look)continue;
        const {mesh,atmosphereMesh,shellHeight}=view,dress=(target,material)=>{dressed.push({mesh:target,own:target.material,material});target.material=material;};
        dress(mesh,make(scene,look,{camera,key,position:mesh.position}));
        // The shell keeps its place too, with a haze that suits the new world (the body-strike scene owns its visibility).
        if(atmosphereMesh)dress(atmosphereMesh,haze(scene,{camera,key,shellHeight}));
      }
    },
    name:()=>name,
    dispose:undress,
  };
}
