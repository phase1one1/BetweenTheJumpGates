import {GroundDetail,PlanetLight} from './planet-detail.js';
import {atmosphereMaterial} from './planet-atmosphere.js';
import {paintMoon} from './moon-albedo.mjs';
import {TERRAINS,createTerrainTextures,terrainFiles} from './terrain-textures.js';

// The one way to draw a planet or moon (owner 2026-12-05): the system's main planet and every other body come through createPlanetBody.
// Every body gets terrain textures (orbit albedo, relief, ground detail, ocean gloss) and the same specular handling; a body with an
// atmosphere gets the sunlit limb shell.
const terrainUrls=import.meta.glob('./terrain/*.{jpg,webp,png}',{eager:true,query:'?url',import:'default'});
const stores=new WeakMap();
/** The scene's terrain images, shared by every body in it and by whatever loads them ahead of an arrival. */
export function sceneTerrains(scene) {
  if(!stores.has(scene))stores.set(scene,createTerrainTextures(scene,terrainUrls));
  return stores.get(scene);
}
const ATMOSPHERE_SHELL=21/3800; // the main planet's shell height over its radius; the limb shader is tuned to it

function seeded(label) {
  let s=[...label].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,7);
  return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
}

/**
 * @param B the Babylon namespace the client uses
 * @param opts.name mesh name; opts.radius and opts.position {x,y,z}: the sphere
 * @param opts.segments sphere detail (default 96)
 * @param opts.diffuse Color3 multiplying the albedo (tint)
 * @param opts.terrain 'desert'|'ocean'|'basalt'|'ice'
 * @param opts.offset albedo u offset (a different face of the same texture)
 * @param opts.atmosphere null (airless) or {tint: Color3, density: 0..1}
 * @param opts.ground use the close-range ground detail (default true)
 * @param opts.grey drain the albedo's colour (a grey moon from the basalt terrain; a tint alone cannot desaturate)
 * @param opts.engine, opts.camera, opts.key the engine caps, the camera the limb shader reads, and the key light (the star)
 * @returns {mesh, material, atmosphereMesh, atmosphereMaterial, setSurface(terrain, offset), dispose()}
 */
export function createPlanetBody(B,scene,{engine,camera,key,name,radius,position,segments=96,diffuse,terrain,offset=0,atmosphere=null,ground=true,grey=false}) {
  const largeOrbit=engine.getCaps().maxTextureSize>=4096,images=sceneTerrains(scene);
  const mesh=B.MeshBuilder.CreateSphere(name,{diameter:2*radius,segments},scene);
  mesh.position.set(position.x,position.y,position.z);mesh.isPickable=false;
  const material=new B.StandardMaterial(name+' surface',scene);
  material.diffuseColor=diffuse??B.Color3.White();material.specularColor=B.Color3.FromHexString('#06090e');
  mesh.material=material;
  new PlanetLight(material,key);
  const groundDetail=ground?new GroundDetail(material):null;
  let disposed=false,activeSurface=null,pendingTerrain=null,requested=null;

  async function greyed(texture) {
    if(!texture||!grey)return texture;
    const image=new Image();
    await new Promise(resolve=>{image.onload=image.onerror=resolve;image.src=texture.url;});
    if(!image.width||disposed)return texture;
    const drained=new B.DynamicTexture(name+' grey albedo',{width:1024,height:512},scene,true),ctx=drained.getContext();
    ctx.filter='grayscale(1) brightness(1.15)';ctx.drawImage(image,0,0,1024,512);
    ctx.filter='none';
    paintMoon(ctx,seeded(name));
    drained.update();
    drained.gammaSpace=true;texture.dispose();
    return drained;
  }
  function applySurface(surface,uOffset) {
    const [albedo,relief,groundTexture,reflectance]=surface.textures;
    albedo.uOffset=uOffset;
    if(relief)relief.uOffset=uOffset;
    if(reflectance)reflectance.uOffset=uOffset;
    if(groundDetail){groundDetail.terrainType=TERRAINS.indexOf(surface.terrain);groundDetail.texture=groundTexture;}
    material.diffuseTexture=albedo;
    material.bumpTexture=relief??null;
    material.specularTexture=reflectance??null;
    material.specularColor=B.Color3.FromHexString(surface.terrain==='ocean'?'#435260':'#111923');
    material.specularPower=surface.terrain==='ocean'?86:32;
  }
  function show(wanted,textures) {
    const previous=activeSurface;
    activeSurface={terrain:wanted,textures};
    applySurface(activeSurface,requested.offset);
    previous?.textures.forEach(texture=>texture?.dispose());
    conceal(false);
  }
  // The layer mask, because the body-strike scene owns isVisible and the flight view owns the enabled state.
  function conceal(on) {
    for(const shown of [mesh,atmosphereMesh])if(shown)shown.layerMask=on?0:0x0FFFFFFF;
  }
  async function loadSurface(wanted) {
    pendingTerrain=wanted;
    const textures=await Promise.all(terrainFiles(wanted,largeOrbit).map(images.load));
    textures[0]=await greyed(textures[0]);
    pendingTerrain=null;
    if(disposed||scene.isDisposed){textures.forEach(texture=>texture?.dispose());return;}
    // At most one replacement loads at a time, even if several jumps arrive in succession. If it fails, the last surface comes back.
    if(requested.terrain===wanted&&textures[0]&&textures[2])show(wanted,textures);
    else {
      textures.forEach(texture=>texture?.dispose());
      if(requested.terrain!==wanted)setSurface(requested.terrain,requested.offset);
      else conceal(false);
    }
  }
  function setSurface(wanted,uOffset) {
    requested={terrain:wanted,offset:uOffset};
    if(activeSurface?.terrain===wanted){applySurface(activeSurface,uOffset);conceal(false);return;}
    const ready=grey?null:images.ready(wanted);
    if(ready){show(wanted,ready);return;}
    if(activeSurface)conceal(true); // never the last system's planet in this one
    if(!pendingTerrain)void loadSurface(wanted);
  }

  let atmosphereMesh=null,atmosphereShader=null;
  if(atmosphere) {
    atmosphereMesh=B.MeshBuilder.CreateSphere(name+' atmosphere',{diameter:2*radius*(1+ATMOSPHERE_SHELL),segments:Math.min(96,segments)},scene);
    atmosphereMesh.position.copyFrom(mesh.position);atmosphereMesh.isPickable=false;
    atmosphereShader=atmosphereMaterial(scene,camera,key,ATMOSPHERE_SHELL);
    atmosphereMesh.material=atmosphereShader;
    if(atmosphere.tint)atmosphereShader.setColor3('tint',atmosphere.tint);
    atmosphereShader.setFloat('density',atmosphere.density??1);
  }
  setSurface(terrain,offset);

  return {
    mesh,material,atmosphereMesh,shellHeight:ATMOSPHERE_SHELL,atmosphereMaterial:atmosphereShader,setSurface,
    /** Meshes this body draws (the sky hides them for a fight or a site). */
    meshes:()=>[mesh,atmosphereMesh].filter(Boolean),
    dispose() {
      disposed=true;
      atmosphereMesh?.dispose();atmosphereShader?.dispose();
      mesh.dispose();
      material.dispose(); // takes the ground-detail plugin with it
      activeSurface?.textures.forEach(texture=>texture?.dispose());activeSurface=null;
    },
  };
}
