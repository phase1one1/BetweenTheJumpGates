import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {registerTransitHull} from './gate-crossing.js';
import {applyHullFinish} from './hull-finish.js';
import {createFlyoverShadow} from './flyover-shadow.js';
import {GroundDetail,PlanetLight} from './planet-detail.js';

// Exercise Babylon's real material and glow paths before the first flight frame.
// A virtual scene shares the program cache without adding a light, mesh or
// camera to flight. Keep the submeshes alive: their effects are reference counted.
export async function warmFleetShaders(flight,glow,diag){
  const start=performance.now(),engine=flight.getEngine(),variants=[];
  let warm;
  try{
    warm=new Scene(engine,{virtual:true});
    flight.onDisposeObservable.addOnce(()=>warm.dispose());
    warm.detachControl();
    warm.activeCamera=new FreeCamera('shader probe',Vector3.Zero(),warm);
    const key=new DirectionalLight('sun',Vector3.Down(),warm);
    new HemisphericLight('fill',Vector3.Up(),warm);
    new PointLight('muzzle',Vector3.Zero(),warm);
    const probe=(name,parent=null)=>{
      const mesh=CreateBox(name,{},warm);
      mesh.parent=parent;
      mesh.material=new StandardMaterial(name,warm);
      mesh.material.allowShaderHotSwapping=false;
      return mesh;
    };
    const root=new TransformNode('hull probes',warm);
    const base=probe('hull',root),changing=probe('hull before spill',root),fresh=probe('hull with spill',root);
    for(const mesh of root.getChildMeshes())applyHullFinish(mesh.material);
    registerTransitHull(root);

    // The main colour and glow passes own separate draw wrappers at runtime.
    // Use distinct submeshes here so neither pass replaces the other's effect.
    const alpha=probe('vertex alpha glow'),unlit=probe('unlit vertex alpha');
    const rock=probe('belt rock');
    for(const mesh of [alpha,unlit,rock]){
      mesh.setVerticesData('color',new Float32Array(mesh.getTotalVertices()*4).fill(1));
      mesh.hasVertexAlpha=mesh!==rock;
    }
    unlit.material.disableLighting=true;
    // One-pixel maps exercise the same UV, normal and alpha branches without
    // loading a terrain atlas or painting scorch masks on the loading screen.
    const tile=()=>RawTexture.CreateRGBATexture(new Uint8Array([255,255,255,255]),1,1,warm,false,false);
    const paint=tile(),mask=tile(),offset=tile();
    mask.hasAlpha=true;
    offset.uOffset=.25;
    rock.material.diffuseTexture=rock.material.bumpTexture=paint;
    const planet=probe('offset terrain');
    new PlanetLight(planet.material,key);
    new GroundDetail(planet.material);
    planet.material.diffuseTexture=planet.material.bumpTexture=offset;

    // Match heatedFinish and scorchFinish in hull-scorches.js. A hot seam
    // and its cooled decal require different variants, even on the same hull.
    function scorch(name,hot){
      const mesh=probe(name),m=mesh.material;
      m.diffuseTexture=mask;
      m.useAlphaFromDiffuseTexture=true;
      if(hot){m.emissiveTexture=paint;m.useEmissiveAsIllumination=true;}
      return mesh;
    }
    const hot=scorch('hot scorch',true),cold=scorch('cooled scorch',false);
    const litHot=scorch('hot scorch with spill',true),litCold=scorch('scorch before spill',false);
    const pilots=new TransformNode('flyover probes',warm);
    const pilot=probe('flyover hull',pilots),painted=probe('flyover paint',pilots);
    painted.material.diffuseTexture=paint;
    createFlyoverShadow().attach(pilots);
    for(const mesh of pilots.getChildMeshes())applyHullFinish(mesh.material);
    registerTransitHull(pilots);

    async function ready(mesh,name=mesh.name){
      const sub=mesh.subMeshes[0];
      while(!warm.isDisposed){
        if(mesh===alpha?glow.isReady(sub,false):mesh.material.isReadyForSubMesh(mesh,sub,mesh===rock)){
          variants.push({name,effect:sub.effect,ms:performance.now()-start});
          return;
        }
        if(performance.now()-start>2500)throw Error('Shader warmup timed out for '+name);
        await new Promise(resolve=>setTimeout(resolve,8));
      }
    }
    await Promise.all([base,changing,alpha,unlit,hot,cold,litCold,rock,planet].map(mesh=>ready(mesh)));
    if(!warm.isDisposed){
      // A newly added light appends defines after LIGHTCOUNT. Babylon uses
      // define order in the effect key, so also compile the first-use case.
      const spill=new PointLight('battery',Vector3.Zero(),warm);
      spill.includedOnlyMeshes=[changing,fresh,litCold,litHot,pilot,painted,planet];
      warm.incrementRenderId();
      await Promise.all([ready(changing,'hull gaining spill'),ready(fresh),ready(litCold,'cooled scorch gaining spill'),
        ready(litHot),ready(pilot),ready(painted),ready(planet,'offset terrain gaining spill')]);
    }
  }catch(error){
    warm?.dispose();
    diag?.error(error,'shader warmup');
    console.warn('Fleet shaders will compile on demand',error);
  }
  const ms=performance.now()-start;
  return ()=>({ms,variants:variants.map(({name,effect,ms})=>({name,ms,id:effect?.uniqueId,evicted:effect?.isDisposed}))});
}
