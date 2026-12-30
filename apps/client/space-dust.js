// Sparse motes fixed in world space that wrap around the camera, so they stream past with true parallax and stretch into
// short streaks along the ship's velocity. One mesh, one draw call: the shader places every mote, the CPU only updates
// uniforms. Two boxes share the mesh: thin far dust, and close grit that appears when skimming a surface at speed.
// High quality only; off with reduced motion, in hyperspace, docked, in jumps and in scripted cameras (space-dust-model.mjs).
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {hullBound,hullDistance} from '../../packages/sim/compound-sweep.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {stationBodies} from '../../packages/sim/station-bodies.mjs';
import {DUST_FAR,DUST_GRIT,dustHidden,gritPresence,orbitPresence,rockPresence,speedStrength,wrapOffset} from './space-dust-model.mjs';

const vertexSource=`
precision highp float;
attribute vec3 position;  // the mote's seed in its box, 0..1
attribute vec4 mote;      // corner x (tail 0, head 1), corner y (-1, 1), layer (0 far, 1 grit), rank 0..1
uniform mat4 view;
uniform mat4 projection;
uniform vec2 screen;
uniform vec3 farOffset;
uniform vec3 gritOffset;
uniform vec3 gritShift;
uniform vec3 velocity;
uniform vec3 look;        // far strength, far share of motes, grit strength
uniform vec2 boxes;
varying vec2 edge;
varying float fade;
void main(){
  float grit=mote.z;
  float box=mix(boxes.x,boxes.y,grit);
  float strength=mix(look.x,look.z,grit);
  float share=mix(look.y,1.,grit);
  vec3 offset=mix(farOffset,gritOffset,grit);
  vec3 local=(fract(position-offset/box+.5)-.5)*box;
  float reach=length(local)/(box*.5);
  vec3 rel=local+gritShift*grit;
  float speed=length(velocity);
  // How far the mote slid past during a short exposure. Capped, so it never reads as a bolt.
  vec3 slide=velocity*min(.02,4.5/max(speed,1.));
  vec3 headView=(view*vec4(rel,0.)).xyz;
  vec3 tailView=(view*vec4(rel+slide,0.)).xyz;
  float near=4.5;
  fade=strength*(1.-smoothstep(.65,1.,reach))*smoothstep(near,mix(22.,12.,grit),headView.z)
    *clamp((share-mote.w)*8.+1.,0.,1.);
  edge=vec2(0.);
  if(fade<=.002 || headView.z<=near || tailView.z<=near){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 head=projection*vec4(headView,1.);
  vec4 tail=projection*vec4(tailView,1.);
  vec2 a=tail.xy/tail.w*screen*.5,b=head.xy/head.w*screen*.5;
  vec2 along=b-a;
  float len=length(along);
  float cap=screen.y*.055;
  if(len>cap){ a=b-along*cap/len; along=b-a; len=cap; }
  vec2 dir=len>.001?along/len:vec2(1.,0.);
  vec2 side=vec2(-dir.y,dir.x);
  float width=(.75+.55*fract(mote.w*17.))*screen.y/720.*mix(1.,1.25,grit);
  vec2 pixel=mix(a-dir*width,b+dir*width,mote.x)+side*width*mote.y;
  // Keep the middle of the view, where targets and the sight are, nearly clear.
  vec2 centre=(a+b)/screen.y;
  float radius=length(centre);
  fade*=mix(.06,1.,smoothstep(.16,.78,radius));
  // A long streak spreads the same light, so it stays dimmer than a short one.
  fade*=(.55+.45*fract(mote.w*29.))*sqrt(14./(14.+len));
  edge=vec2(mote.x,mote.y);
  gl_Position=vec4(pixel/(screen*.5),head.z/head.w,1.);
}`;

const fragmentSource=`
precision highp float;
uniform vec3 tint;
varying vec2 edge;
varying float fade;
void main(){
  float body=(1.-edge.y*edge.y)*smoothstep(0.,.55,edge.x)*(1.-smoothstep(.82,1.,edge.x));
  gl_FragColor=vec4(tint,fade*body);
}`;

function moteData(){
  const total=DUST_FAR.count+DUST_GRIT.count;
  const positions=new Float32Array(total*4*3),motes=new Float32Array(total*4*4),indices=new Uint16Array(total*6);
  let state=20260;
  const random=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<total;i++){
    const layer=i<DUST_FAR.count?0:1,seed=[random(),random(),random()],rank=random();
    for(const [j,[x,y]] of [[0,-1],[1,-1],[1,1],[0,1]].entries()){
      positions.set(seed,(i*4+j)*3);motes.set([x,y,layer,rank],(i*4+j)*4);
    }
    indices.set([0,1,2,0,2,3].map(n=>i*4+n),i*6);
  }
  return {positions,motes,indices};
}

const DUST_BRIGHTNESS=.6; // on the colour, not the opacity: the brightest motes are already at full opacity

// Nearest surface edge to the ship, among asteroids, ports and other hulls. Run a few times a second, not every frame.
function surroundings(point,{world,rocks,planets}){
  let rockGap=Infinity,hullGap=Infinity,orbit=0;
  for(const {entity} of rocks){
    const gap=Math.hypot(entity.x-point.x,entity.y-point.y,entity.z-point.z)-entity.radius;
    rockGap=Math.min(rockGap,gap);
  }
  const bodies=[...stationBodies(world),...(world.traffic??[]),...(world.targets??[])];
  for(const body of bodies){
    if(body.destroyed || body.shrouded || !Number.isFinite(body.x))continue; // grit must never give away a hidden ship
    const boxes=body.boxes??shipBoxes(body);
    if(Math.hypot(body.x-point.x,body.y-point.y,body.z-point.z)-hullBound(boxes)>130)continue;
    hullGap=Math.min(hullGap,hullDistance(body,point,boxes));
  }
  for(const planet of planets){
    const gap=Math.hypot(planet.x-point.x,planet.y-point.y,planet.z-point.z)-planet.radius;
    orbit=Math.max(orbit,orbitPresence(gap,planet.radius));
  }
  return {rock:rockPresence(rockGap),orbit,grit:gritPresence(Math.min(hullGap,rockGap))};
}

export function createSpaceDust(scene,{diag}={}){
  const engine=scene.getEngine();
  const mesh=new Mesh('space dust',scene),data=moteData(),vertexData=new VertexData();
  vertexData.positions=data.positions;vertexData.indices=data.indices;vertexData.applyToMesh(mesh);
  mesh.setVerticesData('mote',data.motes,false,4);
  const material=new ShaderMaterial('space dust',scene,{vertexSource,fragmentSource},{
    attributes:['position','mote'],
    uniforms:['view','projection','screen','farOffset','gritOffset','gritShift','velocity','look','boxes','tint'],
    needAlphaBlending:true,
  });
  material.alphaMode=Constants.ALPHA_ADD;material.disableDepthWrite=true;material.backFaceCulling=false;
  mesh.material=material;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;mesh.doNotSyncBoundingInfo=true;
  const screen=new Vector2(),far=new Vector3(),grit=new Vector3(),shift=new Vector3(),velocity=new Vector3(),look=new Vector3(),tint=new Vector3();
  material.setVector2('boxes',new Vector2(DUST_FAR.box,DUST_GRIT.box));
  material.setVector2('screen',screen).setVector3('farOffset',far).setVector3('gritOffset',grit).setVector3('gritShift',shift)
    .setVector3('velocity',velocity).setVector3('look',look).setVector3('tint',tint);
  material.isReady(mesh); // compile now, not on the first burn
  mesh.setEnabled(false);
  let shown=0,age=1,around={rock:0,orbit:0,grit:0},blend={rock:0,orbit:0,grit:0},system,failed=false;
  function hide(){shown=0;mesh.setEnabled(false);}
  return {
    mesh,
    get strength(){return mesh.isEnabled()?look.x:0;},
    frame(dt,view){
      if(failed)return;
      try{
        const {camera,pose,world,sun}=view;
        if(dustHidden(view) || !pose){hide();velocity.setAll(0);blend={rock:0,orbit:0,grit:0};return;}
        if(world.systemId!==system){system=world.systemId;hide();age=1;}
        const speed=Math.hypot(pose.vx??0,pose.vy??0,pose.vz??0),strength=speedStrength(speed);
        if(Number.isFinite(speed) && speed<900)velocity.set(pose.vx??0,pose.vy??0,pose.vz??0);
        shown+=(1-shown)*(1-Math.exp(-3*dt));
        if(strength*shown<.004){mesh.setEnabled(false);return;}
        age+=dt;
        if(age>.2){age=0;around=surroundings(pose,{world,rocks:view.rocks(),planets:view.planets()});}
        const ease=1-Math.exp(-2.5*dt);
        for(const key of ['rock','orbit','grit'])blend[key]+=(around[key]-blend[key])*ease;
        const thick=Math.max(blend.rock,blend.orbit);
        look.set(strength*shown*(1.1+.3*thick),.72+.28*thick,blend.grit*strength*shown*.5);
        // Pale dust in the system's sunlight; brown near rock, blue-grey in low orbit.
        tint.set(.62*sun.r+.12,.62*sun.g+.14,.62*sun.b+.17);
        tint.x+=(.66*sun.r-tint.x)*blend.rock*.7;tint.y+=(.52*sun.g-tint.y)*blend.rock*.7;tint.z+=(.40*sun.b-tint.z)*blend.rock*.7;
        tint.x+=(.48-tint.x)*blend.orbit*.6;tint.y+=(.62-tint.y)*blend.orbit*.6;tint.z+=(.82-tint.z)*blend.orbit*.6;
        tint.scaleInPlace(DUST_BRIGHTNESS);
        const at=camera.position;
        far.set(wrapOffset(at.x,DUST_FAR.box),wrapOffset(at.y,DUST_FAR.box),wrapOffset(at.z,DUST_FAR.box));
        // The grit box sits on the ship, where the skimming happens.
        grit.set(wrapOffset(pose.x,DUST_GRIT.box),wrapOffset(pose.y,DUST_GRIT.box),wrapOffset(pose.z,DUST_GRIT.box));
        shift.set(pose.x-at.x,pose.y-at.y,pose.z-at.z);
        screen.set(engine.getRenderWidth(),engine.getRenderHeight());
        mesh.setEnabled(true);
      }catch(error){
        failed=true;mesh.setEnabled(false);
        diag?.error(error,'space dust');console.warn('Space dust is off',error);
      }
    },
    dispose(){mesh.dispose(false,false);material.dispose();},
  };
}
