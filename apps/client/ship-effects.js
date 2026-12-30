import {launchFrame} from '../../packages/sim/flight-combat.mjs';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {displayLoadout} from './display-loadout.mjs';
import {idleManeuver} from '../../packages/sim/maneuver-motion.mjs';
import {driveLevel,driveSockets,driveSurge,PLUME_SOCKET_OFFSET,PLUME_THRESHOLD} from '../../packages/sim/drive-plume.mjs';
import {barrelHeat} from './weapon-feel.mjs';
import {distantPixel,sizeBeam} from './beam-range.mjs';
import {OFF,FULL} from './propulsion-detail.mjs';
import {DARK_DRIVE,driveHeft,flameLength,flameLevel,flameWidth,plumeShare,PLUME_GAS,pointShare} from './drive-look.mjs';
import {createDrivePlume,drivePalette,DriveCowling} from './propulsion-material.js';

const pair=(x,y,z,diameter)=>[[-x,y,z,diameter],[x,y,z,diameter]];

// Fore and aft banks sit on wing edges or hull shoulders. Each has an
// outboard port and opposing vertical ports. Points are in local meters.
const banks={
  meridian:[...pair(5.7,.75,2.8,.9),...pair(5.8,.45,-7,.9)],
  kestrel:[...pair(4.1,.18,1.35,.8),...pair(7.3,-.48,-7.8,.85)],
  frontier:[...pair(6.10,.35,7,1.22),...pair(9.33,-.35,-9,1.36)],
  aurora:[...pair(4.05,3.52,.72,.68),...pair(4.05,-3.52,-1.92,.68)],
  swift:[...pair(1.2,0,3,.51),...pair(3.35,0,-3,.58)],
  gantry:[...pair(5.68,0,7.5,.97),...pair(5.68,0,-4.1,.97)],
  lantern:[...pair(2.42,.65,4.2,.82),...pair(2.76,-.7,-4.8,.84)],
  flyer:[...pair(2,.4,2,.32),...pair(2,.3,-3,.35)],
  sky_serpent:[...pair(5.25,0,2.7,.54),...pair(5.25,0,-2.8,.54)],
  nial:[...pair(1.95,-1.12,.4,.35),...pair(5,-2.9,-4.6,.3)],
  frazi:[...pair(4.72,.08,2.45,.48),...pair(4.82,.08,-4.4,.52)],
  sentri:[...pair(8.05,-.18,.50,.36),...pair(4.1,.10,-3.9,.42)],
  drone:[...pair(1.1,0,.69,.43),...pair(1.1,0,-.69,.43)],
};

function maneuverPorts(layout) {
  const reach=Math.max(...layout.map(([x,y,z])=>Math.hypot(x,y,z)));
  const ports=[];
  for(const [x,y,z,diameter] of layout) {
    const side=Math.sign(x);
    const portSpecs=[
      [x+side*diameter*.51,y,side,0,Matrix.RotationY(side*Math.PI/2)],
      [x,y+diameter*.49,0,1,Matrix.RotationX(-Math.PI/2)],
      [x,y-diameter*.49,0,-1,Matrix.RotationX(Math.PI/2)],
    ];
    for(const [px,py,nx,ny,orient] of portSpecs) {
      // Force points into the housing. Outboard ports handle yaw, while
      // opposing vertical ports handle pitch and roll without inducing slip.
      ports.push({x:px,y:py,z,diameter,orient,level:0,force:[-nx,-ny],
        torque:[z*ny/reach,-z*nx/reach,-px*ny/reach]});
    }
  }
  return ports;
}

function maneuverPortLevel({force,torque},motion) {
  const [side,lift,pitch,turn,roll]=motion;
  const level=force[0]*side+force[1]*lift+
    (torque[0]*pitch+torque[1]*turn+torque[2]*roll)*1.35;
  return Math.min(1,Math.max(0,(level-.045)*1.1));
}

// The distance model hides a plume without disabling it.
const drawn=plume=>!!plume?.isEnabled() && plume.isVisible;

/** `paceMs`: the time a frame may take to fit nozzles to NPC ships; the rest get theirs in the next frames. */
export function createShipEffects(scene,{wash,refraction,quality=()=>'high',paceMs=Infinity}={}) {
  let pacedFrame=-1,spent=0;
  // Fits a part when this frame still has time for it.
  function mountInTime(build) {
    const frame=scene.getFrameId(),start=performance.now();
    if(frame!==pacedFrame){pacedFrame=frame;spent=0;}
    if(spent>=paceMs)return null;
    const made=build();
    spent+=performance.now()-start;
    return made;
  }
  const finish=new StandardMaterial('flight socket alloy',scene);
  finish.diffuseColor=Color3.FromHexString('#364955');
  finish.specularColor=Color3.FromHexString('#293845');
  const cowling=finish.clone('flight engine cowling');
  new DriveCowling(cowling);
  const exhaust=createDrivePlume(scene);
  const vents=finish.clone('maneuver housing');
  vents.diffuseColor=Color3.FromHexString('#404c50');
  const recess=finish.clone('maneuver aperture');
  recess.diffuseColor=Color3.FromHexString('#10191d');
  const winding=finish.clone('accelerator copper windings');
  winding.diffuseColor=Color3.FromHexString('#aa7353');
  const retrofitAlloy=finish.clone('retrofit support alloy');
  retrofitAlloy.diffuseColor=Color3.FromHexString('#596b70');
  const lens=new StandardMaterial('emitter crystal',scene);
  lens.emissiveColor=Color3.FromHexString('#5fabbc');
  lens.disableLighting=true;
  lens.alphaMode=Constants.ALPHA_ADD;

  const toForward=Matrix.RotationX(Math.PI/2);
  function cylinder(root,name,settings,material) {
    const mesh=MeshBuilder.CreateCylinder(name,settings,scene);
    mesh.parent=root;
    mesh.material=material;
    mesh.isPickable=false;
    return mesh;
  }
  function addNozzle(root,[x,y,z,diameter],sign,phase,palette) {
    const ring=MeshBuilder.CreateTorus('drive nozzle',{diameter,thickness:diameter*.16,tessellation:12},scene);
    ring.parent=root;
    ring.material=cowling;
    ring.isPickable=false;
    ring.position.set(x,y,z-sign*.08);
    ring.rotation.x=Math.PI/2;
    ring.metadata={cowlLight:[0,0,0,sign]};
    const plume=exhaust(root,sign>0?'bow reverse exhaust':'drive exhaust',x,y,z+sign*PLUME_SOCKET_OFFSET,phase,palette);
    if(sign<0)plume.rotation.y=Math.PI;
    return {plume,diameter,light:ring.metadata.cowlLight,spot:{x,y,z:z+sign*.10,diameter,sign,ux:1,uy:0,uz:0,vx:0,vy:1,vz:0}};
  }
  function addManeuverNozzles(root,layout,ports,phase,palette) {
    if (!layout?.length) return [];
    const housings=[], apertures=[];
    for(const [x,y,z,diameter] of layout) {
      const box=MeshBuilder.CreateBox('maneuver bank',{width:diameter,height:diameter*.95,depth:diameter*1.65},scene);
      box.position.set(x,y,z);
      box.material=vents;
      housings.push(box);
    }
    for(const port of ports) {
      const {x,y,z,diameter,orient}=port;
      const ring=MeshBuilder.CreateTorus('maneuver nozzle',{diameter:diameter*.78,thickness:diameter*.15,tessellation:10},scene);
      const well=MeshBuilder.CreateCylinder('maneuver recess',{diameter:diameter*.68,height:diameter*.11,tessellation:10},scene);
      const atPort=orient.multiply(Matrix.Translation(x,y,z));
      ring.bakeTransformIntoVertices(toForward.multiply(atPort));
      ring.material=vents;
      housings.push(ring);
      well.bakeTransformIntoVertices(toForward.multiply(atPort));
      well.material=recess;
      apertures.push(well);
      const jet=exhaust(root,'maneuver plume',x,y,z,phase+x+y*.7+z*.4,palette);
      jet.rotationQuaternion=Quaternion.FromRotationMatrix(orient);
      port.jet=jet;
      const u=Vector3.TransformNormal(Vector3.Right(),orient),v=Vector3.TransformNormal(Vector3.Up(),orient);
      port.wash={x,y,z,diameter,ux:u.x,uy:u.y,uz:u.z,vx:v.x,vy:v.y,vz:v.z};
    }
    for(const [pieces,name] of [[housings,'maneuver housings'],[apertures,'maneuver apertures']]) {
      const mesh=Mesh.MergeMeshes(pieces,true);
      mesh.name=name;
      mesh.parent=root;
      mesh.isPickable=false;
    }
    return ports;
  }
  function weaponMount(hull,group,weapon,integrated){
    const root=hull,[x,y,z]=weapon.offset;
    const r=group==='primary' ? .52 : .64;
    function tube(name,d,length,forward,mat,dx=0,dy=0){
      const mesh=cylinder(root,name,{diameter:d,height:length,tessellation:12},mat);
      mesh.position.set(x+dx,y+dy,z+forward);mesh.rotation.x=Math.PI/2;
      return mesh;
    }
    function block(name,w,h,depth,forward,dx=0){
      const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth},scene);
      mesh.parent=root;mesh.position.set(x+dx,y,z+forward);mesh.material=finish;mesh.isPickable=false;
    }
    if(weapon.primitive==='guided_projectile'){
      const size=weapon.ammo==='heavyMissile'?1.48:weapon.ammo==='mediumMissile'?1.3:1.12;
      block('launcher housing',size,size*.92,2,-1);
      tube('launch tube lip',size*.85,.12,-.01,finish);
      tube('launch tube recess',size*.66,.035,.052,recess);
    }else if(weapon.primitive==='burst_projectile'){
      tube('rotary receiver',1.05,.9,-1.24,finish);
      for(let i=0;i<5;i++){
        const a=2*Math.PI*i/5;
        tube('rotary barrel',.23,.94,-.40,finish,.33*Math.cos(a),.33*Math.sin(a));
      }
    }else if(weapon.chargeSeconds){
      tube('accelerator bore',r,1.45,-.74,recess);
      for(const side of [-1,1])block('accelerator guide rail',.15,.24,1.75,-.82,side*.32);
      const collars=[];
      for(let i=0;i<4;i++){
        const at=-1.45+i*.36;
        tube('induction collar',.87,.15,at,winding);
        const ring=tube('charged accelerator ring',.91,.09,at+.08,lens);
        ring.setEnabled(false);collars.push(ring);
      }
      return collars;
    }else if(weapon.primitive==='beam'){
      tube('beam focuser',integrated ? .98 : r*1.4,.85,-.46,finish);
      tube('emitter lens',integrated ? .70 : r,.105,-.015,lens);
    }else if(!integrated){
      tube('pulse barrel',r,1.45,-.725,finish);
      tube('pulse muzzle band',r*1.35,.22,-.19,vents);
    }
  }
  function hullSurface(root,localOrigin,localDirection,maxDistance=8){
    const world=root.computeWorldMatrix(true),origin=Vector3.TransformCoordinates(localOrigin,world);
    const direction=Vector3.TransformNormal(localDirection,world).normalize();
    const ray=new Ray(origin,direction,maxDistance);
    let nearest;
    for(const mesh of root.getChildMeshes(false)){
      if(mesh.isDisposed()||!mesh.isEnabled()||!hullContactMesh(mesh))continue;
      const meshWorld=mesh.computeWorldMatrix(true),meshRay=Ray.Transform(ray,meshWorld.clone().invert());
      const hit=mesh.intersects(meshRay,false,undefined,false,meshWorld);
      if(hit.hit&&hit.pickedPoint&&(!nearest||hit.distance<nearest.distance))nearest=hit;
    }
    if(!nearest)return;
    const inverse=world.clone().invert();
    return Vector3.TransformCoordinates(nearest.pickedPoint,inverse);
  }
  function hullContactMesh(mesh){
    // Ship roots already contain their authored body meshes before effects are
    // attached. Exclude render-only geometry if a caller reuses a populated root.
    return !/(retrofit support|weapon|barrel|muzzle|launcher|projectile|missile|beam|plume|exhaust|nozzle|maneuver|impact|shot|thruster lamps|engine apertures)/i.test(mesh.name);
  }
  function supportBeam(root,name,start,end,radius=.075,shortAxis){
    const delta=end.clone().subtract(start),length=delta.length();
    if(length<.001&&!shortAxis)return;
    if(length<.1){
      // A legacy surveyed fallback can put one hull contact almost on its
      // receiver. Keep a tangible strut spanning both points instead of
      // silently dropping that side of the frame.
      const axis=length<.001?shortAxis.clone().normalize():delta.scale(1/length);
      const center=start.clone().add(end).scale(.5);
      start=center.clone().subtract(axis.scale(.05));end=center.clone().add(axis.scale(.05));
    }
    const beam=MeshBuilder.CreateTube(name,{path:[start,end],radius,tessellation:8,cap:Mesh.CAP_ALL},scene);
    beam.parent=root;beam.material=retrofitAlloy;beam.isPickable=false;
  }
  function retrofitSupport(root,fit){
    const mount=fit?.retrofitMount;
    if(!mount||typeof mount.mountId!=='string'||!Array.isArray(mount.offset)||mount.offset.length!==3)return false;
    const [x,y,z]=mount.offset;
    const radial=new Vector3(-x,-y,0);
    if(radial.lengthSquared()<.01)radial.set(0,1,0);
    radial.normalize();
    const lateral=new Vector3(-radial.y,radial.x,0);
    const support=mount.support,feet=[],tops=[];
    const receiverPoint=Array.isArray(support?.receiver)?support.receiver:
      Array.isArray(support?.receiverOffset)?support.receiverOffset.map((value,index)=>value+[x,y,z][index]):undefined;
    if(support?.kind==='twin-strut-bridge'&&Array.isArray(support.hullContact)&&
      Array.isArray(receiverPoint)&&support.hullContact.length===3&&receiverPoint.length===3&&
      [...support.hullContact,...receiverPoint].every(Number.isFinite)){
      const contact=Vector3.FromArray(support.hullContact);
      const receiver=Vector3.FromArray(receiverPoint);
      for(const side of [-1,1]){
        feet.push(contact.clone().add(lateral.scale(side*.34)));
        tops.push(receiver.clone().add(lateral.scale(side*.34)));
      }
    }else{
      // Fallback for catalog entries awaiting explicit mesh-survey anchors.
      // The muzzle sits ahead of the receiver, so raycast from its aft saddle.
      const receiver=new Vector3(x,y,z-1.35);
      for(const side of [-1,1]){
        const top=receiver.clone().add(lateral.scale(side*.34));
        const foot=hullSurface(root,top.clone().subtract(radial.scale(4)),radial,8);
        if(!foot)return false;
        feet.push(foot);tops.push(top);
      }
    }
    for(let i=0;i<2;i++){
      supportBeam(root,'retrofit support strut',feet[i],tops[i],.075,support?.kind==='twin-strut-bridge'?undefined:radial);
      const pad=MeshBuilder.CreateBox('retrofit support foot',{width:.46,height:.12,depth:.55},scene);
      pad.position.copyFrom(feet[i]);pad.parent=root;pad.material=retrofitAlloy;pad.isPickable=false;
    }
    supportBeam(root,'retrofit support crossbar',feet[0],feet[1],.055);
    supportBeam(root,'retrofit receiver crossbar',tops[0],tops[1],.065);
    return true;
  }
  return function mountShipEffects(root,hullId,loadoutId,onAttach,isRaider=false) {
    const fit=loadoutId && displayLoadout(loadoutId);
    const coils=[];
    const retrofitSupported=retrofitSupport(root,fit);
    if(fit)for(const [group,weapons] of Object.entries(fit.weaponGroups)){
      for(const weapon of weapons){
        if(fit.retrofitMount?.mountId===weapon.mountId&&!retrofitSupported){
          console.warn('Retrofit mount has no visual hull support anchor yet:',hullId,weapon.mountId);
        }
        const builtIn=weapon.mountId===fit.primary?.mountId && (hullId==='frazi' || hullId==='aurora');
        const rings=weaponMount(root,group,weapon,builtIn);
        if(rings)coils.push({mountId:weapon.mountId,lead:weapon.mountId===fit.secondary?.mountId,rings});
      }
    }
    const sockets=driveSockets(hullId),heft=driveHeft(sockets.flat());
    const palette=drivePalette(hullId,isRaider),phase=root.uniqueId*.731%37;
    const buildDrives=()=>sockets.map((anchors,index)=>({
      sign:index===0 ? 1 : -1,level:0,glow:0,ignition:1,clock:0,
      nozzles:anchors.map((socket,i)=>addNozzle(root,socket,index===0 ? -1 : 1,phase+i*4.31+index*2.71,palette)),
    }));
    const layout=root.metadata?.maneuverBanks ?? banks[hullId];
    let steeringPorts,distantDrives;
    const getPorts=()=>steeringPorts??=(layout?.length?maneuverPorts(layout):[]);
    // NPC hardware is owned by the hull and built at most once, when first needed.
    // Local and preview ships still mount everything synchronously.
    let channels=onAttach?null:buildDrives(), ports=onAttach?null:addManeuverNozzles(root,layout,getPorts(),phase,palette);
    // Firing a rail or coil heats its collars; they cool from the rear forward over about half a second.
    let heatAge=Infinity;
    // Overdrive (owner 2026-11-29): the main plumes run longer, wider and with a hotter core while it is engaged; the level eases in and out.
    let burn=0;
    let steeringClock=0;
    const update=(thrust,dt,motion=idleManeuver,charge=0,weaponControls,overdrive=false,detail=FULL,powered=true)=>{
      if(detail===OFF && update.detail===OFF)return;
      if(!channels || (detail===FULL && !ports)){
        const fitted=channels?1:0;
        channels??=mountInTime(buildDrives);
        if(!channels)return;
        if(detail===FULL)ports??=mountInTime(()=>addManeuverNozzles(root,layout,getPorts(),phase,palette));
        if(!fitted||ports)onAttach(root);
      }
      const previous=update.detail;
      update.detail=detail;
      heatAge+=dt;
      burn=powered?driveSurge(burn,overdrive?1:0,dt):0;
      for(const {mountId,lead,rings} of coils){
        const amount=lead ? charge : weaponControls?.[mountId]?.chargeProgress ?? 0;
        rings.forEach((ring,index)=>{
          const level=Math.max(Math.min(1,Math.max(0,amount*4-index)),barrelHeat(heatAge-index*.04));
          ring.setEnabled(level>.015);ring.visibility=.15+level*.85;
        });
      }
      const banked=update.dark?DARK_DRIVE:1;// a ship that sails dark
      const effects=quality();
      const shaderDetail=effects==='low'?0:effects==='medium'?1:2;
      for(const channel of channels) {
        if(!channel.nozzles.length)continue;
        const target=powered?Math.min(1,Math.max(0,thrust*channel.sign)):0;
        const surge=channel.sign>0?burn:0;
        channel.level=powered?driveLevel(channel.level,target,dt):0;
        const active=channel.level>PLUME_THRESHOLD;
        channel.ignition=active?Math.max(0,channel.ignition-dt*5):1;
        channel.clock+=palette.rate*dt*(10+channel.level*8+surge*12);
        const idle=detail===FULL && channel.sign>0 ? .078+.008*Math.sin(channel.clock*.24+phase) : 0;
        const warmth=Math.max(idle,channel.level*(.54+.28*surge));
        channel.glow=powered?driveSurge(channel.glow,warmth,dt):0;
        // Finish the short falloff before dropping updates on distant ships.
        if(detail===OFF && (active||channel.glow>.012))update.detail=previous;
        const glow=channel.glow>.012?channel.glow*banked:0;
        const flame=flameLevel(channel.level,heft)*banked;
        for(const {plume,diameter,light,spot} of channel.nozzles) {
          plume.setEnabled(active);
          for(let i=0;i<3;i++)light[i]=palette.plasma[i]*glow;
          if (!active) continue;
          const width=flameWidth(diameter,flame,surge,heft)/PLUME_GAS;
          plume.scaling.set(width,width,flameLength(diameter,flame,surge,channel.sign<0,heft));
          const flow=plume.metadata;
          flow.clock=channel.clock;
          flow.intensity=Math.min(1,flame*2.8)*(.82+.25*flame)*(1+.23*surge);
          flow.ignition=channel.ignition;
          flow.detail=update.detail===FULL?shaderDetail:0;
          if(update.detail===FULL)wash?.submit(root,spot,channel.level*banked,surge>.2,palette.plasma);
          if(flow.detail===2&&!update.dark)refraction?.submit(plume);
        }
      }
      if(!ports || (detail!==FULL && previous!==FULL))return;
      const blend=1-Math.exp(-18*dt);
      steeringClock+=palette.rate*dt*17;
      for(const port of ports) {
        port.level=powered?port.level+((detail===FULL?maneuverPortLevel(port,motion):0)-port.level)*blend:0;
        const {jet,diameter,level}=port;
        const active=level>.018;
        if(active && detail!==FULL)update.detail=FULL;
        jet.setEnabled(active);
        if (!active) continue;
        const width=diameter*.75*(.78+level*.24)/PLUME_GAS;
        jet.scaling.set(width,width,diameter*(.55+3.5*level));
        jet.metadata.clock=steeringClock;
        jet.metadata.intensity=Math.min(.96,level*2.5);
        jet.metadata.detail=Math.min(1,shaderDetail);
        wash?.submit(root,port.wash,level,false,palette.plasma);
      }
    };
    update.detail=onAttach?OFF:FULL;
    update.dark=false;// set by the owner of the ship: it sails with its lights out
    update.bankSize=layout?.reduce((max,bank)=>Math.max(max,bank[3]),0) || 1;
    update.fireHeat=()=>{if(coils.length)heatAge=0;};
    update.distant=(thrust,motion,pixel,weight)=>{
      if(!pixel)return;
      if(update.detail!==OFF && channels)for(const {nozzles} of channels)for(const {plume,diameter} of nozzles){
        if(plume.isEnabled())plume.metadata.intensity*=plumeShare(diameter,pixel);
      }
      if(update.dark||!wash?.distantRoom)return;
      // Every nozzle while they can be told apart, then one point in their middle. A steering-only move uses the
      // strongest active port from the same controls as the full-detail jets.
      distantDrives??=sockets.map(anchors=>{
        const n=anchors.length;
        if(!n)return null;
        const [x,y,z]=[0,1,2].map(a=>anchors.reduce((sum,port)=>sum+port[a],0)/n);
        return {anchors,spread:Math.max(...anchors.map(port=>Math.hypot(port[0]-x,port[1]-y))),
          middle:[x,y,z,Math.sqrt(anchors.reduce((sum,port)=>sum+port[3]**2,0))]};
      });
      const reversing=thrust<0,index=reversing?1:0,bank=distantDrives[index],channel=channels?.[index];
      // The point follows the flame as it dies, and is there from the first frame of a flame still building.
      const level=Math.max(Math.abs(thrust),update.detail===OFF?0:channel?.level??0);
      if(bank && level>.12){
        const sign=reversing?1:-1;
        for(const [x,y,z,diameter] of bank.spread>pixel*3?bank.anchors:[bank.middle]){
          const share=drawn(channel?.nozzles[0]?.plume)?pointShare(bank.anchors[0][3],pixel):1;
          if(share>.02)wash.submitDistant(root,x,y,z+sign*diameter*.2,diameter,0,0,sign,level,pixel,weight*share,palette.plasma);
        }
        return;
      }
      let best,bestLevel=.12;
      for(const port of getPorts()){
        const level=maneuverPortLevel(port,motion);
        if(level>bestLevel){best=port;bestLevel=level;}
      }
      if(!best)return;
      const share=drawn(best.jet)?pointShare(best.diameter,pixel):1;
      if(share>.02)wash.submitDistant(root,best.x,best.y,best.z,best.diameter,-best.force[0],-best.force[1],0,bestLevel,pixel,weight*share,palette.plasma);
    };
    return update;
  };
}

// A sustained beam (shot.sustained, with age and span from the server) swells in, holds with a restrained
// pulse, then thins over its final 35% (at most .35s). Short pulses still get a full-width plateau.
export function beamEnvelope(age,span){
  if(!(span>0)||age>=span)return 0;
  const rise=Math.min(1,Math.max(0,age)/.07),fall=Math.min(1,(span-age)/Math.min(.35,.35*span));
  return rise*rise*(3-2*rise)*fall*fall*(3-2*fall);
}
export function pulseSustainedBeam(mesh,shot,elapsed,reduced) {
  const age=shot.age??0,span=shot.span??1;
  const envelope=age>=span?0:Math.max(.02,beamEnvelope(age,span));
  const layers=mesh.metadata?.sustained;
  const style=layers?.sheath.metadata.style??0,shadow=style<0,vorlon=style===1;
  // The coherent family holds its width while the shader carries the glint.
  let flicker=0;
  if(!reduced){
    if(shadow)flicker=.09*Math.sin(elapsed*74+shot.id)+.05*Math.sin(elapsed*29+shot.id*.7);
    else if(vorlon)flicker=.055*Math.sin(elapsed*12+shot.id);
    else flicker=.018*Math.sin(elapsed*10+shot.id);
  }
  mesh.scaling.x=mesh.scaling.y=envelope*(1+flicker);
  if(layers){
    const breath=shadow ? .12 : vorlon ? .15 : .025;
    const swell=reduced?1:1+breath*Math.sin(elapsed*(shadow?17:8)+shot.id*1.3);
    const ignition=reduced?0:Math.max(0,1-age/.19);
    layers.sheath.metadata.seconds=reduced?0:elapsed;
    layers.sheath.metadata.ignition=ignition;
    layers.reduced=reduced;
    if(reduced&&mesh.metadata.strands)mesh.metadata.strands.rotation.z=0;
    layers.sheath.scaling.x=layers.sheath.scaling.y=layers.sheathScale*swell*(1+.45*ignition);
    layers.body.scaling.x=layers.body.scaling.y=layers.bodyScale*(reduced||!style?1:1+.08*Math.sin(elapsed*(shadow?41:12)+shot.id));
  }
}

const contactRotation=new Quaternion();
export function drawBeam(mesh,shot,owner,start,end,axis,aimPose,contactHull) {
  start.set(shot.x,shot.y,shot.z);
  const pitchCos=Math.cos(shot.pitch);
  end.set(start.x+Math.sin(shot.yaw)*pitchCos*shot.range,
    start.y+Math.sin(shot.pitch)*shot.range,
    start.z+Math.cos(shot.yaw)*pitchCos*shot.range);
  const resolvedPulse=shot.impact && !shot.sustained;
  if (shot.muzzle && owner?.metadata?.hullId===shot.sourceHullId && !owner.metadata.docked) {
    if(aimPose && !resolvedPulse){
      const muzzle=launchFrame(aimPose,shot.muzzle);
      start.set(muzzle.x,muzzle.y,muzzle.z);
      if(!shot.focused)end.set(start.x+muzzle.direction.x*shot.range,start.y+muzzle.direction.y*shot.range,
        start.z+muzzle.direction.z*shot.range);
    }else{
      axis.set(...shot.muzzle);
      Vector3.TransformCoordinatesToRef(axis,owner.computeWorldMatrix(true),start);
    }
  }
  if(resolvedPulse && contactHull){
    // Impacts and pulses use the same metre-space offset on the rendered hull, which is already in the lane frame.
    const [,x,y,z]=shot.contact;
    const rotation=contactHull.rotationQuaternion??Quaternion.RotationYawPitchRollToRef(
      contactHull.rotation.y,contactHull.rotation.x,contactHull.rotation.z,contactRotation);
    axis.set(x,y,z);
    axis.rotateByQuaternionToRef(rotation,end);
    end.addInPlace(contactHull.position);
  }
  end.subtractToRef(start,axis);
  const length=axis.length();
  mesh.scaling.z=length;
  const layers=mesh.metadata?.beam;
  if(layers){
    sizeBeam(layers,distantPixel(mesh.getScene(),start,end));
    // Short pulses have no age in the public shot. Choose a stable, distinct
    // ribbon pattern per discharge, including after the mesh is reused.
    if(!shot.sustained&&layers.sheath.metadata?.style<0)layers.sheath.metadata.seconds=((shot.id|0)%137)*.13;
  }
  mesh.position.set(start.x+axis.x/2,start.y+axis.y/2,start.z+axis.z/2);
  mesh.rotation.set(-Math.atan2(axis.y,Math.hypot(axis.x,axis.z)),Math.atan2(axis.x,axis.z),0);
}
