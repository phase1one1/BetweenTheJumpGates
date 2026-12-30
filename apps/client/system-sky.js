import {Constants} from '@babylonjs/core/Engines/constants.js';
import {systemBodies,systemStar,starAngularDegrees,starLuminosity} from '../../packages/sim/system-bodies.mjs';
import {createPlanetBody} from './planet-body.js';
import {blackbodyRgb,keyIntensity,skyDiameterDegrees,toward} from './star-colour.mjs';
import {FLIGHT_SKY_SCALE} from './flight-sky-depth.mjs';
import {ditherAt} from './dither.mjs';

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
  const hot=toward(rgb,1,.3);
  // Painted pixel by pixel rather than with a canvas gradient, so the faint glow can be dithered before it is rounded.
  const stops=[[0,hot,1],[core*.9,hot,1],[core,rgb,.85],[core*1.8,rgb,.5],[core*3,rgb,.2],[core*5,rgb,.06],[1,rgb,0]];
  // The colour depends only on the radius, so work it out once per step of radius: this runs in the arrival frame.
  const STEPS=1024,ramp=new Float32Array((STEPS+1)*4);
  for(let step=0,i=1;step<=STEPS;step++) {
    const r=step/STEPS;while(stops[i][0]<r&&i<stops.length-1)i++;
    const [a0,c0,o0]=stops[i-1],[a1,c1,o1]=stops[i],t=(r-a0)/(a1-a0);
    for(let n=0;n<3;n++)ramp[step*4+n]=(c0[n]+(c1[n]-c0[n])*t)*255;
    ramp[step*4+3]=(o0+(o1-o0)*t)*255;
  }
  const image=ctx.createImageData(N,N),data=image.data;
  for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++) {
    const dx=x+.5-c,dy=y+.5-c,at=Math.min(STEPS,Math.round(Math.sqrt(dx*dx+dy*dy)/c*STEPS))*4;
    const noise=ditherAt(x,y); // one for the pixel; the image clamps to 0..255
    for(let n=0;n<4;n++)data[k++]=Math.floor(ramp[at+n]+noise);
  }
  ctx.putImageData(image,0,0);
  texture.hasAlpha=true;texture.update();
  return texture;
}

const CORONA_SPAN=1.05; // its width over its distance: about 55 degrees
function coronaGlow(B,scene,rgb) {
  const N=128,texture=new B.DynamicTexture('star corona',{width:N,height:N},scene,true),ctx=texture.getContext(),image=ctx.createImageData(N,N),data=image.data,c=N/2;
  const pale=toward(rgb,1,.25);
  for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k+=4) {
    const dx=(x+.5-c)/c,dy=(y+.5-c)/c,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx),fall=Math.max(0,1-r);
    // Uneven streamers, as round an eclipsed sun.
    const rays=.8+.2*Math.sin(a*5+1.3+2*r)*Math.sin(a*3-.7)+.08*Math.sin(a*17+3*r),light=(.62*Math.exp(-r*4.6)+.2*Math.exp(-r*1.9))*fall*rays;
    for(let n=0;n<3;n++)data[k+n]=255*pale[n];
    data[k+3]=Math.floor(255*Math.min(1,light)+ditherAt(x,y));
  }
  ctx.putImageData(image,0,0);texture.hasAlpha=true;texture.update();
  return texture;
}

/**
 * The system's star (a disc with a glow far away in its configured direction, which also sets the key light's colour, direction and
 * strength) and the bodies besides the primary planet (Sol: Luna and Mars), each drawn by planet-body.js like the primary. Hyperspace has neither: its camera only sees its own layer.
 */
export function createSystemSky(B,scene,{key,engine,camera}) {
  let system=null,sun=null,sunMaterial=null,sunTexture=null,corona=null,coronaTexture=null,bodies=[];
  const baseKey={diffuse:key.diffuse.clone(),intensity:key.intensity};

  function disposeSun() {
    sunTexture?.dispose();sunMaterial?.dispose();sun?.dispose();sunTexture=sunMaterial=sun=null;
    coronaTexture?.dispose();corona?.material.dispose();corona?.dispose();corona=coronaTexture=null;
  }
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
    // The corona: a wide, faint light that is only seen while a great hull covers the disc, so that the hull's outline stands against it.
    const wide=SUN_DISTANCE*.97;
    corona=B.MeshBuilder.CreatePlane('star corona',{size:wide*CORONA_SPAN},scene);coronaTexture=coronaGlow(B,scene,rgb);
    const veil=sunMaterial.clone('star corona material');veil.emissiveTexture=veil.opacityTexture=coronaTexture;
    corona.material=veil;corona.isPickable=false;corona.billboardMode=B.Mesh.BILLBOARDMODE_ALL;corona.infiniteDistance=true;corona.alwaysSelectAsActiveMesh=true;
    corona.alphaIndex=-2;corona.position.set(dx*wide,dy*wide,dz*wide);corona.setEnabled(false);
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
    /** Keep the star at its place in the sky and show or hide the sky for a fight or a site. cover: how much of the star a great hull hides, 0..1. */
    frame(visible,cover=0) {
      sun?.setEnabled(visible);
      if(corona){corona.setEnabled(visible&&cover>.02);corona.visibility=cover*cover*(3-2*cover);}
      for(const {view} of bodies)for(const mesh of view.meshes())mesh.setEnabled(visible);
    },
    meshes:()=>[sun,...bodies.flatMap(entry=>entry.view.meshes())].filter(Boolean),
    dispose() {disposeSun();disposeBodies();key.diffuse=baseKey.diffuse;key.intensity=baseKey.intensity;system=null;},
  };
}
