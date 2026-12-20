import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {buildBabylonStation} from './station.js';
import {createStationFinishes} from './surface-finishes.js';
import {createJumpgateFactory} from './jumpgate-view.js';
import {createFleetHull} from './fleet-hulls.js';
import {createStarfury} from './starfury.js';
import {atmosphereMaterial} from './planet-atmosphere.js';
import {gateChargeSweep} from '../../packages/sim/jump-timing.mjs';

const gateTypes={Engine,Mesh,MeshBuilder,TransformNode,VertexData,DynamicTexture,Vector3,Quaternion};

function titleStars(scene,material){
  let seed=2258;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const [count,size] of [[1700,1],[130,1.8]]){
    const data=new VertexData(),positions=[],colors=[],indices=[];
    for(let i=0;i<count;i++){
      positions.push((random()-.5)*34500,(random()-.5)*13000,16800+random()*1500);
      const glow=.33+random()*.54,warm=random()>.87;
      colors.push(warm?glow:glow*.79,warm?glow*.89:glow*.9,warm?glow*.64:glow,1);
      indices.push(i);
    }
    Object.assign(data,{positions,colors,indices});
    const stars=new Mesh('Epsilon star field',scene);data.applyToMesh(stars);
    const starlight=material('distant starlight','#ffffff','#ffffff','#000000');
    starlight.disableLighting=true;starlight.pointsCloud=true;starlight.pointSize=size;
    stars.material=starlight;stars.isPickable=false;
  }
}

// A client-side establishing shot using the production models. No simulation or
// multiplayer connection is needed while choosing a server.
export function createTitleScene(canvas){
  const engine=new Engine(canvas,true,{stencil:false,adaptToDeviceRatio:false,powerPreference:'low-power'});
  const scene=new Scene(engine);
  try {
    return buildTitle(engine,scene,canvas);
  } catch(error){
    scene.dispose();engine.dispose();throw error;
  }
}
function buildTitle(engine,scene,canvas){
  scene.clearColor=new Color4(.004,.009,.022,1);
  const camera=new FreeCamera('Epsilon establishing shot',Vector3.Zero(),scene);
  camera.setTarget(new Vector3(0,0,1));camera.minZ=1;camera.maxZ=20500;camera.fov=.74;
  scene.activeCamera=camera;
  const key=new DirectionalLight('Epsilon sun',new Vector3(.88,-.46,.23),scene);
  key.diffuse=Color3.FromHexString('#ffe8cf');key.intensity=1.12;
  const fill=new HemisphericLight('orbital fill',new Vector3(-.2,.72,-.45),scene);
  fill.diffuse=Color3.FromHexString('#cddceb');fill.groundColor=Color3.FromHexString('#354555');fill.intensity=.39;
  const rim=new DirectionalLight('reflected desert light',new Vector3(-.50,-.18,-.84),scene);
  rim.diffuse=Color3.FromHexString('#efba88');rim.intensity=.70;
  function material(name,diffuse,emissive='#000000',specular='#222b35'){
    const m=new StandardMaterial(name,scene);
    m.diffuseColor=Color3.FromHexString(diffuse);m.emissiveColor=Color3.FromHexString(emissive);
    m.specularColor=Color3.FromHexString(specular);return m;
  }
  titleStars(scene,material);
  const station=new TransformNode('Babylon 5',scene);
  const drums=buildBabylonStation(scene,station,material,createStationFinishes(scene,material));
  const planet=MeshBuilder.CreateSphere('Epsilon III',{diameter:2,segments:112},scene);
  const crust=material('Epsilon III desert','#ac9581','#0c111a','#08090b');
  crust.diffuseTexture=new Texture(new URL('./terrain/desert.jpg',import.meta.url).href,scene);
  crust.bumpTexture=new Texture(new URL('./terrain/desert-normal.webp',import.meta.url).href,scene);
  crust.bumpTexture.level=.45;crust.specularPower=30;planet.material=crust;
  planet.rotation.set(.16,-1.9,.13);
  const air=MeshBuilder.CreateSphere('Epsilon III atmosphere',{diameter:2.021,segments:88},scene);
  air.parent=planet;air.isPickable=false;
  for(const light of [key,fill,rim])light.excludedMeshes=[planet,air];
  const sunrise=new DirectionalLight('Epsilon III terminator',new Vector3(.75,-.45,-.76),scene);
  sunrise.includedOnlyMeshes=[planet];sunrise.diffuse=Color3.FromHexString('#ffce9b');sunrise.intensity=1.12;
  air.material=atmosphereMaterial(scene,camera,sunrise);
  air.material.setColor3('tint',Color3.FromHexString('#edba8c'));
  const gate=createJumpgateFactory(gateTypes,scene,material)('Epsilon traffic lane');
  const originalGateScale=gate.root.scaling.clone();
  const cargo=createFleetHull(scene,'bulk-freighter','Inbound bulk carrier');
  const patrol=createStarfury(scene,'Approach patrol');
  const wing=createStarfury(scene,'Patrol wing');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const half=Math.tan(camera.fov/2);
  let aspect=1,portrait=false,time=0,last=0,clock=0,active=false,disposed=false,dirty=true;
  function place(object,x,y,depth){
    object.position.set((x-.5)*2*depth*half*aspect,(.5-y)*2*depth*half,depth);
  }
  function size(object,depth,screenWidth,meters){
    object.scaling.setAll(2*depth*half*aspect*screenWidth/meters);
  }
  function compose(){
    const stationDepth=2950,planetDepth=9600,gateDepth=1800;
    place(station,portrait?.50:.696,portrait?.239:.425,stationDepth);
    size(station,stationDepth,portrait?.83:.53,198);
    // Orbit half a turn about the vertical through B5 in the picture plane.
    // This presents the geometrically opposite side along the station-to-lens ray.
    const sightline=station.position.normalizeToNew();
    const orbitAxis=Vector3.Up().subtract(sightline.scale(sightline.y)).normalize();
    station.rotationQuaternion=Quaternion.RotationAxis(orbitAxis,Math.PI)
      .multiply(Quaternion.RotationYawPitchRoll(-2.09,.26,-.14));
    const radius=2*planetDepth*half*(portrait?.42:.60);
    place(planet,portrait?.79:.91,portrait?.69:1.00,planetDepth);planet.scaling.setAll(radius);
    place(gate.root,portrait?.815:.876,portrait?.111:.183,gateDepth);
    const m=2*gateDepth*half*aspect*(portrait?.15:.128)/690;
    gate.root.scaling.copyFrom(originalGateScale).scaleInPlace(m);
    // The wide field mouth is at negative local Z, with its throat further along +Z.
    const gateAxis=gate.root.position;
    gate.root.rotationQuaternion=Quaternion.RotationYawPitchRoll(Math.atan2(gateAxis.x,gateAxis.z),
      -Math.atan2(gateAxis.y,Math.hypot(gateAxis.x,gateAxis.z)),0);
    const shipDepth=610;
    size(cargo,shipDepth,portrait?.136:.12,98);
    size(patrol,228,portrait?.079:.073,11.9);
    size(wing,285,portrait?.044:.040,11.9);
  }
  function flyby(ship,fraction,offset){
    const u=(fraction+offset)%1;
    function point(t){
      const z=180+390*t;
      const x=1.25-1.53*t;
      const y=(portrait?.346:.595)-.34*t+.068*Math.sin(t*Math.PI);
      return new Vector3((x-.5)*2*z*half*aspect,(.5-y)*2*z*half,z);
    }
    const position=point(u),direction=point(u+.002).subtract(position);
    ship.position.copyFrom(position);
    ship.rotation.set(-Math.atan2(direction.y,Math.hypot(direction.x,direction.z)),
      Math.atan2(direction.x,direction.z),-.22+.16*Math.sin(2*Math.PI*u));
  }
  function fly(){
    const phase=time*.066;
    const drift=Math.sin(phase),turn=Math.cos(phase);
    place(cargo,(portrait?.30:.776)+.060*drift,(portrait?.32:.582)-.022*drift,610+28*turn);
    cargo.rotation.set(-.08, -2.16+.08*turn,-.07);
    flyby(patrol,time/48,.438);
    flyby(wing,time/53,.367);
    drums.rotation.z=.31+time*.039;
    drums.metadata?.animate(time);
    // The broad desert disc supplies a grazing side return in this composed
    // establishing shot; retain enough lateral angle for the collector edges.
    rim.direction.copyFrom(station.position.subtract(planet.position));
    rim.direction.z*=.24;rim.direction.normalize();
    planet.rotation.y=-1.9+time*.0009;
    const cycle=(time+gateChargeSweep+1.1)%28;
    gate.animate(cycle<gateChargeSweep?{phase:'charging',elapsed:cycle}:cycle<gateChargeSweep+9?{phase:'open',elapsed:cycle-gateChargeSweep}:null);
  }
  function draw(now){
    if(disposed || document.hidden)return;
    if(!dirty && (motion.matches || now-last<(portrait?1000/20:1000/30)))return;
    if(clock && !motion.matches)time+=Math.min(.16,(now-clock)/1000);
    last=clock=now;dirty=false;fly();scene.render();
  }
  const loop=()=>draw(performance.now());
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(disposed || !w || !h)return;
    aspect=w/h;portrait=aspect<.95;
    const ratio=Math.min(window.devicePixelRatio||1,1.5,2000/w,1250/h);
    engine.setHardwareScalingLevel(1/ratio);engine.resize();compose();dirty=true;
    if(active && !document.hidden && motion.matches)draw(performance.now());
  }
  function schedule(){
    engine.stopRenderLoop(loop);clock=0;dirty=true;
    if(active && !disposed && !document.hidden){
      if(motion.matches)draw(performance.now());
      else engine.runRenderLoop(loop);
    }
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  document.addEventListener('visibilitychange',schedule);motion.addEventListener('change',schedule);
  resize();
  const ready=scene.whenReadyAsync().then(()=>{
    if(disposed)return;
    active=true;resize();schedule();draw(performance.now());
  });
  return {ready,dispose(){
    if(disposed)return;disposed=true;observer.disconnect();motion.removeEventListener('change',schedule);
    document.removeEventListener('visibilitychange',schedule);
    engine.stopRenderLoop(loop);scene.dispose();engine.dispose();
  }};
}
