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
  let system,occlusionAt,shade=0,away=null;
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

  // In hyperspace no star shines: a dim red from above picks out the edge of a hull and the rest of it stays dark (the series' ships are
  // near-black shapes there). The star's own values are kept and come back with the first frame of ordinary space.
  function hyperLight(){
    if(!away || key.diffuse!==away.diffuse){
      if(away)away.star={...away.star,diffuse:key.diffuse,intensity:key.intensity,direction:key.direction.clone()}; // another system's star was set meanwhile
      else away={star:{diffuse:key.diffuse,specular:key.specular,intensity:key.intensity,direction:key.direction.clone()},fill:[fill.diffuse.clone(),fill.groundColor.clone(),fill.specular.clone(),fill.intensity]};
      away.diffuse=key.diffuse=new Color3(1,.30,.24);key.specular=new Color3(.55,.14,.11);key.intensity=.5;key.direction.set(.28,-.9,.33);
      fill.diffuse.set(.62,.13,.13);fill.groundColor.set(.15,.02,.03);fill.specular.set(.10,.02,.02);fill.intensity=.3;fill.direction.set(0,1,0);
      bounce.setEnabled(false);
    }
  }
  function starLight(){
    if(!away)return;
    const {star,fill:[diffuse,ground,specular,intensity]}=away,changed=key.diffuse!==away.diffuse;
    if(!changed){key.diffuse=star.diffuse;key.intensity=star.intensity;key.direction.copyFrom(star.direction);}
    key.specular=star.specular;
    fill.diffuse.copyFrom(diffuse);fill.groundColor.copyFrom(ground);fill.specular.copyFrom(specular);fill.intensity=intensity;
    away=null;system=undefined;
  }

  return {
    // hyper: the ship flies in hyperspace this frame.
    frame(nextSystem,cameraPosition,subject,dt,hyper=false){
      if(hyper){clearEclipse();hyperLight();return;}
      starLight();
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
