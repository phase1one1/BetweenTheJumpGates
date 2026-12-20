import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ECLIPSE_LIGHT_LAYER} from './render-layers.mjs';
import {systemOcclusion} from './stellar-eclipse.mjs';

const UMBRA_EXPOSURE=.20,FADE_SECONDS=.14;

function receivesStarlight(mesh){
  if(!mesh.layerMask)return false;
  const material=mesh.material;
  return material && !material.disableLighting;
}

/** Keep body illumination and the distant key fixed. Only lit meshes on nearby eclipse subjects use the dimmed key. */
export function createEnvironmentLighting(scene,{planet,atmosphere,fill,key,eclipse,nearbyRoots}){
  // Reuse the hemispheric slot for cool skylight across the unlit flank.
  // Keep colour underneath and let the star own the highlights.
  fill.diffuse.set(.66,.81,1);
  fill.groundColor.set(.16,.215,.32);
  fill.specular.set(.13,.18,.26);
  const bounce=new DirectionalLight('Epsilon III reflected desert light',Vector3.Up(),scene);
  bounce.diffuse=Color3.FromHexString('#e7ba90');
  bounce.specular=Color3.FromHexString('#493723');
  bounce.excludedMeshes=[planet,atmosphere];
  bounce.intensity=0;
  eclipse.includeOnlyWithLayerMask=ECLIPSE_LIGHT_LAYER;
  eclipse.intensity=0;
  key.excludeWithLayerMask|=ECLIPSE_LIGHT_LAYER;
  let system,occlusionAt,shade=0;
  // Keep surviving tags in place instead of rebuilding a set of every lit mesh each frame.
  const tagged=new Map();
  let frameStamp=0,nearby=new Set(),nextNearby=new Set();

  function removeTag(mesh){
    if(mesh.instancedBuffers?.hullSun!==undefined)mesh.instancedBuffers.hullSun=1;
    if(!mesh.isDisposed() && (mesh.layerMask&ECLIPSE_LIGHT_LAYER))mesh.layerMask&=~ECLIPSE_LIGHT_LAYER;
  }

  function clearEclipse(){
    for(const mesh of tagged.keys())removeTag(mesh);
    tagged.clear();nearby.clear();
    shade=0;eclipse.intensity=0;
  }

  function addHull(root){
    // The model can attach or reparent children during this frame, including asynchronous LOD meshes.
    for(const mesh of root.getChildMeshes(false,receivesStarlight)){
      tagged.set(mesh,frameStamp);
      // Babylon chooses lights on the shared source. Match the alternate
      // key per instance without dimming other ships, skylight or emissions.
      if(mesh.instancedBuffers?.hullSun!==undefined){
        mesh.instancedBuffers.hullSun=1-(1-UMBRA_EXPOSURE)*shade;
        continue;
      }
      if(!(mesh.layerMask&ECLIPSE_LIGHT_LAYER))mesh.layerMask|=ECLIPSE_LIGHT_LAYER;
    }
  }

  function updateEclipse(subject,dt){
    if(!subject){clearEclipse();return;}
    const target=occlusionAt(subject.position);
    shade+=(target-shade)*(-Math.expm1(-dt/FADE_SECONDS));
    if(shade<.006){if(tagged.size)clearEclipse();return;}
    eclipse.intensity=key.intensity*(1-(1-UMBRA_EXPOSURE)*shade);
    frameStamp++;
    addHull(subject);
    const position=subject.position;
    for(const root of nearbyRoots()){
      if(root===subject || !root.isEnabled() || root.metadata?.farHidden)continue;
      const held=nearby.has(root);
      const reach=held?1150:1050;
      if(Vector3.DistanceSquared(root.position,position)>reach*reach)continue;
      // Other subjects are eclipsed only if the same local fade is a reasonable fit at their own position.
      const minimum=held?Math.max(.03,shade-.32):Math.max(.06,shade-.24);
      if(occlusionAt(root.position)<minimum)continue;
      nextNearby.add(root);addHull(root);
    }
    for(const [mesh,stamp] of tagged){
      if(stamp===frameStamp)continue;
      removeTag(mesh);tagged.delete(mesh);
    }
    [nearby,nextNearby]=[nextNearby,nearby];nextNearby.clear();
  }

  return {
    frame(nextSystem,cameraPosition,subject,dt){
      if(nextSystem!==system){
        clearEclipse();
        system=nextSystem;occlusionAt=systemOcclusion(system);
        eclipse.direction.copyFrom(key.direction);
        eclipse.diffuse.copyFrom(key.diffuse);
        eclipse.specular.copyFrom(key.specular);
        const epsilon=system==='epsilon';
        bounce.setEnabled(epsilon);
        bounce.intensity=epsilon ? .27 : 0;
        fill.direction.copyFrom(key.direction);
        fill.direction.y+=.95;
        fill.direction.normalize();
        fill.intensity=epsilon ? .49 : .55;
      }
      if(system==='epsilon')cameraPosition.subtractToRef(planet.position,bounce.direction).normalize();
      updateEclipse(subject,dt);
    },
    stats:()=>({system,exposure:tagged.size ? 1-(1-UMBRA_EXPOSURE)*shade : 1,key:key.intensity,fill:fill.intensity,eclipseMeshes:tagged.size}),
  };
}
