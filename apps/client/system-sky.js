import {Constants} from '@babylonjs/core/Engines/constants.js';
import {systemBodies,systemStar,starAngularDegrees,starLuminosity} from '../../packages/sim/system-bodies.mjs';
import {createPlanetBody} from './planet-body.js';
import {blackbodyRgb,keyIntensity,skyDiameterDegrees,toward} from './star-colour.mjs';
import {FLIGHT_SKY_SCALE} from './flight-sky-depth.mjs';

const SUN_DISTANCE=45000*FLIGHT_SKY_SCALE;
// Looks of the bodies besides the system's primary planet (which scene.js dresses per system). All of them are drawn by planet-body.js, the
// same renderer as the primary: terrain textures with relief for a rocky body (tint multiplies the albedo), an atmosphere shell where the body
// has one (density 0..1: Mars's is thin). There is no painted look: the striped gas giant was removed (owner 2026-12-19).
const LOOKS={luna:{terrain:'basalt',grey:true,tint:[.72,.72,.74]},mars:{terrain:'desert',tint:[.95,.5,.34],atmosphere:{tint:[.78,.5,.36],density:.3}},
  ice:{terrain:'ice',tint:[1,1,1],atmosphere:{tint:[.6,.78,1],density:.6}},desert:{terrain:'desert',tint:[1,1,1],atmosphere:{tint:[.85,.65,.45],density:.7}}};

const lookOf=body=>LOOKS[body.look]??LOOKS.luna;
/** The terrains of a system's bodies besides its primary planet. */
export const skyTerrains=systemId=>systemBodies(systemId).filter(body=>!body.primary).map(body=>lookOf(body).terrain);

/** The soft disc and glow of a star, baked in its colour; alpha falls from the disc edge out to the glow's rim. */
function starTexture(B,scene,rgb,core) {
  const N=256,texture=new B.DynamicTexture('star disc',{width:N,height:N},scene,true),ctx=texture.getContext(),c=N/2;
  const css=(v,a)=>`rgba(${v.map(n=>Math.round(n*255)).join(',')},${a})`,hot=toward(rgb,1,.3);
  const g=ctx.createRadialGradient(c,c,0,c,c,c);
  g.addColorStop(0,css(hot,1));g.addColorStop(core*.9,css(hot,1));g.addColorStop(core,css(rgb,.85));
  g.addColorStop(core*1.8,css(rgb,.5));g.addColorStop(core*3,css(rgb,.2));g.addColorStop(core*5,css(rgb,.06));g.addColorStop(1,css(rgb,0));
  ctx.clearRect(0,0,N,N);ctx.fillStyle=g;ctx.fillRect(0,0,N,N);
  texture.hasAlpha=true;texture.update();
  return texture;
}

/**
 * The system's star (a disc with a glow far away in its configured direction, which also sets the key light's colour, direction and
 * strength) and the bodies besides the primary planet (Sol: Luna and Mars), each drawn by planet-body.js like the primary. Hyperspace has neither: its camera only sees its own layer.
 */
export function createSystemSky(B,scene,{key,engine,camera}) {
  let system=null,sun=null,sunMaterial=null,sunTexture=null,bodies=[];
  const baseKey={diffuse:key.diffuse.clone(),intensity:key.intensity};

  function disposeSun() {sunTexture?.dispose();sunMaterial?.dispose();sun?.dispose();sunTexture=sunMaterial=sun=null;}
  function disposeBodies() {
    for(const {view} of bodies)view.dispose();
    bodies=[];
  }

  function buildStar(star) {
    disposeSun();
    const rgb=blackbodyRgb(star.temperatureK),core=.16,disc=skyDiameterDegrees(starAngularDegrees(star))*Math.PI/180;
    const size=SUN_DISTANCE*disc/core; // the disc spans `core` of the plane's width
    sunTexture=starTexture(B,scene,rgb,core);
    sunMaterial=new B.StandardMaterial('star material',scene);
    sunMaterial.diffuseColor=B.Color3.Black();sunMaterial.specularColor=B.Color3.Black();sunMaterial.disableLighting=true;
    sunMaterial.emissiveTexture=sunTexture;sunMaterial.opacityTexture=sunTexture;sunMaterial.backFaceCulling=false;
    sunMaterial.disableDepthWrite=true;sunMaterial.alphaMode=Constants.ALPHA_ADD;sunMaterial.fogEnabled=false;
    sun=B.MeshBuilder.CreatePlane('star',{size},scene);
    sun.material=sunMaterial;sun.isPickable=false;sun.billboardMode=B.Mesh.BILLBOARDMODE_ALL;sun.infiniteDistance=true;
    sun.alwaysSelectAsActiveMesh=true;sun.renderingGroupId=0;
    sun.alphaIndex=-1;
    const [dx,dy,dz]=star.direction;
    sun.position.set(dx*SUN_DISTANCE,dy*SUN_DISTANCE,dz*SUN_DISTANCE);
    // The key light is the star: its colour (pulled toward white so the hulls stay readable), its direction and a mild strength.
    const lit=toward(rgb,1,.35);
    key.diffuse=new B.Color3(lit[0],lit[1],lit[2]);
    key.direction.set(-dx,-dy,-dz);
    key.intensity=keyIntensity(starLuminosity(star),baseKey.intensity);
  }

  function buildBody(body) {
    const look=lookOf(body),atmosphere=look.atmosphere&&{tint:new B.Color3(...look.atmosphere.tint),density:look.atmosphere.density};
    const view=createPlanetBody(B,scene,{engine,camera,key,name:body.name,radius:body.radius,position:body,segments:96,diffuse:new B.Color3(...look.tint),
      terrain:look.terrain,grey:look.grey,offset:0,atmosphere});
    bodies.push({view,body});
  }

  return {
    /** Dress the sky for a system (once per change). */
    setSystem(systemId) {
      if(systemId===system)return;
      system=systemId;
      disposeBodies();
      const star=systemStar(systemId);
      if(star)buildStar(star);
      for(const body of systemBodies(systemId))if(!body.primary)buildBody(body);
    },
    /** Every body drawn here (not the primary planet): for the radar. */
    extraBodies:()=>bodies.map(entry=>entry.body),
    /** The same bodies with the view that draws each: for a mission sky (mission-sky.js). */
    views:()=>bodies.map(({body,view})=>({id:body.id,view})),
    /** Keep the star at its place in the sky and show or hide the sky for a fight or a site. */
    frame(visible) {
      sun?.setEnabled(visible);
      for(const {view} of bodies)for(const mesh of view.meshes())mesh.setEnabled(visible);
    },
    meshes:()=>[sun,...bodies.flatMap(entry=>entry.view.meshes())].filter(Boolean),
    dispose() {disposeSun();disposeBodies();key.diffuse=baseKey.diffuse;key.intensity=baseKey.intensity;system=null;},
  };
}
