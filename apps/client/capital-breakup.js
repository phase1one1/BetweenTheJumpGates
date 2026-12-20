// Capital-ship death (owner 2026-12-03): the extra layers that ship-breakup.js adds when hit.blastClass==='capital' (hull bound >= 64 m).
// Build-up: secondary blasts pop along the hull for the whole reactor warning. Detonation: a warm core flash that blooms around the ship
// (capped to a share of the screen, so distance scales it), a spherical fireball, a bright flat shock ring in the ship's plane, and the
// ship's own rendered hull cut along slanted planes into up to 5 sections. Each section is a clone of the real hull meshes with its own
// material clones (so they keep the hull texture and colour), clipped by two planes; the break edges burn with fire puffs, the sections char,
// trail fire then smoke, and fade out. Everything created here is released by dispose().
// Budgets: 12 pop planes, 8 gas lobes, 1 wave, 2 core planes, <= 5 section clones, <= 6 edge puffs and 7 trail planes per section.
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {clipSectionMaterials,placeSectionPlane} from './hull-section-clips.js';
import {compartmentFlare,coolSection,wreckTravel} from './wreck-motion.mjs';
import {CAPITAL_FIREBALL_LIFE,capitalFireballs} from '../../packages/sim/wreck-fireballs.mjs';

export const CAPITAL_LIFE=9;
// A cloned Babylon instance loses its user buffer map and cannot take a
// section-specific clip material. Share geometry only, keeping the live pose.
export function cloneWreckTree(source,holder,name='capital hull piece'){
  const copy=(source.isAnInstance?source.sourceMesh:source).clone(name,holder,true);
  if(!copy)return null;
  if(source.isAnInstance){
    copy.position.copyFrom(source.position);
    copy.rotation.copyFrom(source.rotation);
    copy.rotationQuaternion=source.rotationQuaternion?.clone()??null;
    copy.scaling.copyFrom(source.scaling);
    copy.isVisible=source.isVisible;
    copy.setEnabled(source.isEnabled(false));
  }
  for(const child of source.getChildren())cloneWreckTree(child,copy,child.name);
  return copy;
}
const clamp=v=>Math.max(0,Math.min(1,v));
const out=t=>1-Math.exp(-4.5*t);

// Split the hull's collision boxes into up to `count` sections along the keel (ship-local +Z is the nose): the section centres and the z of
// each cut between neighbours.
export function hullSections(boxes,count=5){
  const sorted=[...boxes].sort((a,b)=>a.z-b.z),size=Math.ceil(sorted.length/count),groups=[];
  for(let i=0;i<sorted.length;i+=size)groups.push(sorted.slice(i,i+size));
  const sections=groups.map(group=>{
    const c=group.reduce((s,b)=>({x:s.x+b.x/group.length,y:s.y+b.y/group.length,z:s.z+b.z/group.length}),{x:0,y:0,z:0});
    return {center:c,reach:Math.max(...group.map(b=>Math.max(b.hx,b.hy)))};
  });
  const cuts=groups.slice(1).map((group,i)=>{
    const before=Math.max(...groups[i].map(b=>b.z+b.hz*.3)),after=Math.min(...group.map(b=>b.z-b.hz*.3));
    return (before+after)/2;
  });
  return {sections,cuts};
}

function tile(scene,own,name,draw){
  const size=128,texture=new DynamicTexture(name,{width:size,height:size},scene,true),ctx=texture.getContext();
  ctx.clearRect(0,0,size,size);draw(ctx,size);texture.hasAlpha=true;texture.update();
  const m=new StandardMaterial(name,scene);m.diffuseTexture=texture;m.emissiveColor=Color3.White();m.disableLighting=true;
  m.useAlphaFromDiffuseTexture=true;m.backFaceCulling=false;m.disableDepthWrite=true;m.alphaMode=Constants.ALPHA_ADD;own.push(m);
  return m;
}
function glow(ctx,x,y,r,stops){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);for(const [at,c] of stops)g.addColorStop(at,c);
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}

export function createCapitalBreakup(scene,root,hit,{boxes,orientation,random,materials,findHull,onShake}){
  const hull=hit.radius,own=[],tmp=new Vector3(),spinRotation=new Quaternion();
  const burst=hull*(hit.hullId==='vorlon-planet-killer'?1.18:1);
  // Warm falloff: white core, yellow, orange, then a long red fade (the reactor flash must not read as a blue or full-screen white wash).
  const bloomMat=tile(scene,own,'capital warm bloom',(ctx,s)=>glow(ctx,64,64,63,[[0,'rgba(255,252,236,1)'],[.1,'rgba(255,236,176,.95)'],
    [.3,'rgba(255,160,70,.55)'],[.6,'rgba(220,70,20,.2)'],[1,'rgba(150,30,10,0)']]));
  const smokeMat=tile(scene,own,'capital smoke',(ctx,s)=>glow(ctx,64,64,63,[[0,'rgba(48,42,40,.8)'],[.55,'rgba(30,27,26,.5)'],[1,'rgba(20,18,18,0)']]));
  smokeMat.alphaMode=Constants.ALPHA_COMBINE;smokeMat.emissiveColor=new Color3(.22,.2,.19);
  const plane=(name,material,parent=root,billboard=true)=>{
    const m=MeshBuilder.CreatePlane(name,{size:2},scene);m.material=material;m.parent=parent;m.isPickable=false;
    if(billboard)m.billboardMode=Mesh.BILLBOARDMODE_ALL;m.setEnabled(false);return m;
  };
  // The secondary blasts walk along the keel from one end to the other (a chain of ruptures), not at random.
  const {pops:popLayout,lobes:lobeLayout,walkUp}=capitalFireballs(boxes,random);
  const pops=popLayout.map(p=>({...p,at:Vector3.FromArray(p.at).rotateByQuaternionToRef(orientation,new Vector3()),
    fire:plane('hull blast',materials.fire),glare:plane('hull blast flash',bloomMat)}));
  // Camera shake scaled by distance: the rupture chain rumbles, the detonation hits hard; a far kill barely moves the view.
  let lastPop=-1,shook=false;
  function shakeAt(strength){
    const camera=scene.activeCamera;if(!camera||!onShake)return;
    const d=Math.max(60,Vector3.Distance(camera.globalPosition??camera.position,root.getAbsolutePosition()));
    onShake(strength*Math.min(1,(hull*4)/d));
  }
  const core=plane('capital core flash',bloomMat),bloom=plane('capital core bloom',bloomMat);
  // The first plasma vents across the beam. Slower failures walk out to the
  // remaining compartments as the central fireball cools and opens up.
  const lobes=lobeLayout.map(l=>({...l,m:plane('capital fireball lobe',materials.fire),origin:pops[l.origin].at,
    dir:Vector3.FromArray(l.dir).rotateByQuaternionToRef(orientation,new Vector3())}));
  const wave=plane('capital shock ring',materials.blastRing,root,false);
  wave.rotationQuaternion=orientation.multiply(Quaternion.RotationAxis(Vector3.Right(),Math.PI/2));
  const {sections:layout,cuts}=hullSections(boxes);
  // Slanted shared cuts: neighbours fit together at the instant of detonation, and the break line is not a straight slab.
  const cutPlanes=cuts.map(z=>({z,n:new Vector3((random()-.5)*.7,(random()-.5)*.7,1).normalize()}));
  let sections=null,lateTry=false;
  // Clone the live hull once (it exists during the reactor warning; it is hidden at detonation).
  function attach(){
    const source=findHull?.(hit.targetId);
    if(!source||source.isDisposed?.())return;
    sections=[];
    const base=(source.rotationQuaternion??Quaternion.RotationYawPitchRoll(source.rotation.y,source.rotation.x,source.rotation.z)).clone();
    layout.forEach((part,i,all)=>{
      const holder=new TransformNode('capital hull section',scene);holder.parent=root;holder.rotationQuaternion=base.clone();holder.setEnabled(false);
      const clone=cloneWreckTree(source,holder);
      if(!clone){holder.dispose();return;}
      const center=new Vector3(part.center.x,part.center.y,part.center.z);
      clone.parent=holder;clone.position.copyFrom(center).scaleInPlace(-1);clone.rotationQuaternion=null;clone.rotation.setAll(0);clone.scaling.copyFrom(source.scaling);
      const low=i>0?cutPlanes[i-1]:null,high=i<all.length-1?cutPlanes[i]:null;
      const {planes,mats}=clipSectionMaterials([clone,...clone.getChildMeshes()],low,high);
      const world=center.rotateByQuaternionToRef(base,new Vector3());
      const angle=random()*Math.PI*2,rate=.12+random()*.33;
      const spin=new Vector3(random()-.5,random()-.5,random()-.5).normalize();
      const dir=new Vector3(.48*Math.cos(angle),.48*Math.sin(angle),2*i/Math.max(1,all.length-1)-1).normalize();
      dir.rotateByQuaternionToRef(base,dir);
      const ignition=1.15+1.8*(walkUp?i:all.length-1-i)/all.length+random()*.44;
      const coolTime=4.3+random()*1.65;
      // Keep each burn on the actual slanted fracture face. One existing
      // puff per cut now belongs to a later compartment failure.
      const puffs=[];
      for(const cut of [low,high])if(cut)for(let j=0;j<3;j++){
        const x=(random()-.5)*part.reach*1.3,y=(random()-.5)*part.reach*.85;
        const z=cut.z-center.z-((center.x+x)*cut.n.x+(center.y+y)*cut.n.y)/cut.n.z;
        const m=plane('break edge fire',materials.fire,holder);
        m.position.set(x,y,z);
        const delay=j===2?ignition+random()*.12:random()*.48;
        puffs.push({m,delay,life:j===2?4.5-delay:2.4+random()*1.45,
          size:j===2?.94:.44+random()*.38,angle:random()*6.3});
      }
      const trail=[...[.3,.7,1.15,1.7].map(lag=>({m:plane('hull smoke',smokeMat),lag,smoke:true})),...[.12,.3,.55].map(lag=>({m:plane('hull fire trail',materials.fire),lag,smoke:false}))];
      // Pre-rotate offsets only once. Each trail follows the earlier
      // position of a ruptured compartment as its parent section tumbles.
      const vent=puffs[0]?.m.position??Vector3.Zero();
      for(const row of trail){
        Quaternion.RotationAxisToRef(spin,-rate*row.lag,spinRotation);
        row.offset=vent.rotateByQuaternionToRef(spinRotation,new Vector3());
        row.m.rotation.z=angle+row.lag;
      }
      sections.push({holder,clone,low,high,planes,mats,world,dir,speed:hull*(.10+.07*random())*(i===0||i===all.length-1?1.3:1),
        spin,rate,reach:part.reach,puffs,trail,base,angle,ignition,coolTime});
    });
  }
  const place=(s,age,destination)=>destination.copyFrom(s.dir).scaleInPlace(s.speed*wreckTravel(age)).addInPlace(s.world);
  // The camera distance sets how much of the screen the flash may cover (at most about 40% at its peak): a distant kill stays small.
  function screenCap(){
    const camera=scene.activeCamera;if(!camera)return 1e9;
    const d=Math.max(40,Vector3.Distance(camera.globalPosition??camera.position,root.getAbsolutePosition()));
    return d*Math.tan((camera.fov??.8)/2);
  }
  function frame(age){
    if(age<0){const n=Math.floor((age+2.9)/.22);if(n>lastPop&&n>=0&&n<12){lastPop=n;shakeAt(.07);}}
    else if(!shook){shook=true;shakeAt(.7);}
    if(!sections&&age<0)attach();
    if(!sections&&age>=0&&!lateTry){lateTry=true;attach();}
    for(const p of pops){
      const t=(age-p.delay)/.7,live=age<.8&&t>=0&&t<1;
      p.fire.setEnabled(live);p.glare.setEnabled(live&&t<.35);
      if(!live)continue;
      p.fire.position.copyFrom(p.at);p.glare.position.copyFrom(p.at);
      const k=hull*p.size;p.fire.scaling.setAll(k*(.3+.9*out(t)));p.fire.visibility=(1-t)**1.3;p.fire.rotation.z=p.angle+t*.5;
      p.glare.scaling.setAll(k*1.6*(1-t));p.glare.visibility=.8*(1-t/.35);
    }
    const d=age>=0;
    core.setEnabled(d&&age<.45);bloom.setEnabled(d&&age<2);
    if(d&&age<2){
      const cap=screenCap();
      core.scaling.setAll(Math.min(burst*1.6,cap*.45)*(.5+.5*out(age/.25)));core.visibility=(1-clamp(age/.4))**2;
      bloom.scaling.setAll(Math.min(burst*2.6,cap*.9)*(.45+.55*out(age/.9)));bloom.visibility=.8*(1-clamp(age/2))**1.8;
    }
    for(const l of lobes){
      const t=(age-l.delay)/CAPITAL_FIREBALL_LIFE;l.m.setEnabled(t>=0&&t<1);if(t<0||t>=1)continue;
      l.m.position.copyFrom(l.dir).scaleInPlace(burst*l.reach*out(t)).addInPlace(l.origin);
      const span=burst*l.size*(.12+1.34*out(t*1.5));
      l.m.scaling.set(span*(1.31-.36*t),span*(.61+.34*t),span);
      l.m.visibility=(1-t)**1.24;l.m.rotation.z=l.angle+t*.63;
    }
    wave.setEnabled(d&&age<1.2);
    if(wave.isEnabled()){
      wave.scaling.setAll(burst*(.5+3.9*out(age/1.8)));
      wave.visibility=.66*(1-age/1.2)**1.4;
    }
    for(const s of sections??[]){
      const on=d&&age<CAPITAL_LIFE;s.holder.setEnabled(on);
      if(!on){for(const row of s.trail)row.m.setEnabled(false);continue;}
      place(s,age,s.holder.position);
      Quaternion.RotationAxisToRef(s.spin,s.rate*age,spinRotation);
      s.base.multiplyToRef(spinRotation,s.holder.rotationQuaternion);
      s.holder.computeWorldMatrix(true);const matrix=s.clone.computeWorldMatrix(true);
      if(s.low)placeSectionPlane(s.low,-1,matrix,s.planes[0],tmp);
      if(s.high)placeSectionPlane(s.high,1,matrix,s.planes[1],tmp);
      const cooling=clamp(age/s.coolTime),flare=compartmentFlare(age,s.ignition);
      const heat=(.92+.08*Math.sin(age*13+s.angle))*(.76*(1-cooling)**2+.37*flare);
      // The metal stays red a little longer than the flames. Let it cool
      // independently without keeping any trail meshes alive for the glow.
      const ember=.21*clamp((s.coolTime+.7-age)/2)*clamp((age-2)/1.6);
      coolSection(s.mats,heat+ember,1-.64*cooling,1-clamp((age-6)/(CAPITAL_LIFE-6)));
      for(const p of s.puffs){
        const t=(age-p.delay)/p.life;p.m.setEnabled(t>=0&&t<1);if(t<0||t>=1)continue;
        p.m.scaling.setAll(s.reach*p.size*(.22+.98*out(t*2)));p.m.visibility=(1-t)**1.4*(.8+.2*Math.sin(age*17+p.angle));p.m.rotation.z=p.angle+age*.3;
      }
      for(const row of s.trail){
        const lagged=age-row.lag,live=lagged>=0&&(row.smoke||heat>.045);
        row.m.setEnabled(live);if(!live)continue;
        place(s,lagged,row.m.position);
        row.offset.rotateByQuaternionToRef(s.holder.rotationQuaternion,tmp);
        row.m.position.addInPlace(tmp);
        const grow=.35+.5*clamp(age/3)+row.lag*.25;
        if(row.smoke){row.m.scaling.setAll(s.reach*grow*.94);row.m.visibility=.58*clamp(lagged/.6)*(1-clamp((age-5.5)/(CAPITAL_LIFE-5.5)));}
        else{row.m.scaling.setAll(s.reach*grow*.55);row.m.visibility=Math.min(1,heat*1.5)*clamp(lagged*5);}
      }
    }
  }
  function dispose(){
    for(const s of sections??[])for(const {m} of s.mats)m.dispose(false,false);
    for(const m of own){m.diffuseTexture?.dispose();m.dispose(false,false);}
  }
  return {frame,dispose};
}
