import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {transitPlane} from './transit-plane.mjs';
export {clipTransitHull} from './transit-plane.mjs';

const owners=new WeakMap();
// Positive powers of two preserve the cut exactly while carrying the aperture
// palette in the existing four floats, including across shared GPU instances.
// Plane normals are unit length. Low quality and uncoloured planes stay at 1.
function planeScale(root){
  if(!root || (!root.vortexCut && !root.gateCut))return 1;
  const settings=root.getScene().metadata;
  if(!settings?.transitLighting)return 1;
  const palette=root.vortexCut?root.vortexPalette:settings.gatePalette;
  return palette==='blue'?2:palette==='orange'?.5:1;
}
// Each ship supplies one plane to all its instanced panels. Babylon calls
// toArray while packing visible instances, after gate and vortex updates.
const cuts=new WeakMap();
function cutFor(root){
  let value=cuts.get(root);
  if(!value){
    value={toArray(data,offset){
      const cut=transitPlane(root),scale=planeScale(root);
      if(scale===1)data.set(cut,offset);
      else for(let i=0;i<4;i++)data[offset+i]=cut[i]*scale;
    }};
    cuts.set(root,value);
  }
  return value;
}
// The plugin must contribute a define. Babylon caches compiled effects by shader name and defines only, so
// without GATECUT a hull material and an unclipped material with the same lights and textures (for example the
// New Harbor freight cladding) shared one effect: whichever compiled first decided whether the gate cut code
// and its uniform existed. A hull that received the foreign effect stopped drawing its textured armor after a
// gate arrival (only emissive and plain parts remained visible in the chase view).
export const gateCutDefine='GATECUT';
class TransitClip extends MaterialPluginBase {
  constructor(material){
    super(material,'Hyperspace crossing',175,{[gateCutDefine]:false,HULLCUTINSTANCE:false});
    this.registerForExtraEvents=true;
    this._enable(true);
  }
  prepareDefines(defines,scene,mesh){
    defines[gateCutDefine]=true;
    defines.HULLCUTINSTANCE=!!mesh?.instancedBuffers?.hullCut;
  }
  getAttributes(attributes,scene,mesh){
    if(mesh?.instancedBuffers?.hullCut)attributes.push('hullCut','hullSun');
  }
  getUniforms(){return {externalUniforms:['gateCut']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    // A material can be shared by ships crossing different mouths and by scenery.
    const root=owners.get(subMesh.getMesh()),cut=transitPlane(root),scale=planeScale(root);
    subMesh.effect?.setFloat4('gateCut',cut[0]*scale,cut[1]*scale,cut[2]*scale,cut[3]*scale);
  }
  getCustomCode(stage){
    if(stage==='vertex')return {
      CUSTOM_VERTEX_DEFINITIONS:'#if defined(HULLCUTINSTANCE) && defined(INSTANCES)\nattribute vec4 hullCut;\nattribute float hullSun;\nvarying vec4 gateCut;\nvarying float keyExposure;\n#endif',
      CUSTOM_VERTEX_MAIN_BEGIN:'#if defined(HULLCUTINSTANCE) && defined(INSTANCES)\ngateCut=hullCut;\nkeyExposure=hullSun;\n#endif'};
    if(stage==='fragment')return {CUSTOM_FRAGMENT_DEFINITIONS:'#if defined(HULLCUTINSTANCE) && defined(INSTANCES)\nvarying vec4 gateCut;\nvarying float keyExposure;\n#elif defined(GATECUT)\nuniform vec4 gateCut;\n#endif',
      // The sun occupies slot zero in the flight scene. Babylon has no hook
      // between individual lights, so amend just its standard lighting call.
      '!info=computeLighting\\([^;]*diffuse0\\.rgb[^;]*;':`$0
#if defined(HULLCUTINSTANCE) && defined(INSTANCES) && defined(DIRLIGHT0)
info.diffuse*=keyExposure;
#ifdef SPECULARTERM
info.specular*=keyExposure;
#endif
#endif`,
      CUSTOM_FRAGMENT_MAIN_BEGIN:`#ifdef GATECUT
float crossingDepth=-(dot(vPositionW,gateCut.xyz)+gateCut.w);
if (crossingDepth<0.) discard;
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:`#if defined(GATECUT) && defined(NORMAL)
float crossingTag=dot(gateCut.xyz,gateCut.xyz);
if(crossingTag>0. && (crossingTag<.5 || crossingTag>2.)){
  bool crossingBlue=crossingTag>2.;
  float unscale=crossingBlue?.5:2.;
  float depthMetres=crossingDepth*unscale;
  vec3 hue=crossingBlue?vec3(.025,.58,1.):vec3(1.,.47,.015);
  // The light of the mouth on every face turned to it: it grows as a ship is drawn in, and falls away behind one that comes out.
  if(depthMetres<170.){
    float reach=1.-smoothstep(6.,170.,depthMetres);
    float facing=max(0.,dot(normalW,gateCut.xyz)*unscale);
    color.rgb+=max(vec3(0.),1.-color.rgb)*hue*(reach*reach*(.10+.42*facing))*(.30+.70*baseColor.rgb*diffuseColor);
  }
  if(depthMetres<32.){
    // A face parallel to the aperture must not flash all at once.
    float sweep=1.-smoothstep(.82,.998,abs(dot(normalW,gateCut.xyz)*unscale));
    float seam=1.-smoothstep(1.25,3.8,depthMetres);
    float band=1.-smoothstep(1.,11.,depthMetres);
    float wash=1.-smoothstep(0.,32.,depthMetres);
    // Separate a white-hot edge from the mouth with a band of saturated
    // reflected colour. Preserve the base plate variation further aboard.
    vec3 spill=hue*(.78*wash*wash+.27*band)+vec3(.79*seam);
    color.rgb+=max(vec3(0.),1.-color.rgb)*min(spill,vec3(1.))*sweep;
  }
}
#endif`};
    return null;
  }
}

export function registerTransitHull(root){
  for(const mesh of root.getChildMeshes()){
    const material=mesh.material;
    if(material?.getClassName?.()!=='StandardMaterial')continue;
    if(!material.pluginManager?.getPlugin('Hyperspace crossing'))new TransitClip(material);
    owners.set(mesh,root);
    if(mesh.isAnInstance && mesh.instancedBuffers?.hullCut)mesh.instancedBuffers.hullCut=cutFor(root);
  }
}
