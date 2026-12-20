import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {areaBlastPlan,colorOf,viewScale,coilRingDelays,crackleCount,effectBudget,explosionPlan,flashBloom,plumeForQuality,scarColor,scarSeconds,shotSignature,trailPieces,trailProfile,weaponClass} from './weapon-feel.mjs';
import {reactorSpillPlan} from './reactor-spill.mjs';
import {distantPixel} from './beam-range.mjs';
import {contactRadius,contactStyle,cutSegment,ejectAxis,isCuttingContact,liftCut,nearBeamContactRange} from './impact-presentation.mjs';

// Additive discharge effects shared by every weapon: muzzle flash, forward jet,
// shock ring, sparks, lingering haze and one pooled muzzle light. Everything is
// presentation only and driven by a shot signature (see weapon-feel.mjs).
// The soft textures are opaque black-backed so the glow layer, which ignores
// vertex alpha, still sees a round falloff instead of a square.

const KIND_BILLBOARD=0,KIND_STREAK=1,KIND_DISC=2,KIND_TRAIL=3;
const tmpPoint=new Vector3();
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];

function softTexture(scene,name,paint){
  const texture=new DynamicTexture(name,{width:64,height:64},scene,false);
  const ctx=texture.getContext();ctx.fillStyle='#000';ctx.fillRect(0,0,64,64);paint(ctx);texture.update();
  return texture;
}

function createPool(scene,name,capacity,texture){
  const positions=new Float32Array(capacity*12),colors=new Float32Array(capacity*16),particles=[];
  const material=new StandardMaterial(name,scene);
  material.disableLighting=true;material.emissiveColor=Color3.White();
  material.diffuseTexture=texture;material.emissiveTexture=texture;
  material.disableDepthWrite=true;material.backFaceCulling=false;material.alphaMode=Constants.ALPHA_ADD;
  const mesh=new Mesh(name,scene),data=new VertexData();
  data.positions=positions;data.colors=colors;data.indices=[];data.uvs=[];
  for(let i=0;i<capacity;i++){
    const n=4*i;data.indices.push(n,n+1,n+2,n,n+2,n+3);data.uvs.push(0,0,1,0,1,1,0,1);
  }
  data.applyToMesh(mesh,true);mesh.material=material;mesh.hasVertexAlpha=true;
  mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false;mesh.setEnabled(false);
  let lastCount=0,limit=capacity;
  return {
    mesh,
    get live(){return particles.length;},
    setLimit(value){limit=Math.min(capacity,value);},
    // `delay` holds a particle back (invisible) for that many seconds; `r2,g2,b2` cool the colour over its life; `hull`+`lx,ly,lz`
    // pin it to a point on a ship, so a scar travels with the hull; `brk` and `seed` ragged-out a trail as it ages.
    emit(p){if(particles.length<limit)particles.push({kind:KIND_BILLBOARD,vx:0,vy:0,vz:0,drag:0,fade:1.6,a:1,len:0,ax:0,ay:0,az:0,brk:0,seed:0,...p,age:-(p.delay??0)});},
    frame(dt,camera,right,up){
      if(!particles.length && !lastCount)return;
      let live=0;
      for(const p of particles){
        p.age+=dt;if(p.age>=p.life)continue;
        if(p.hull){
          if(p.hull.isDisposed())continue;
          Vector3.TransformCoordinatesFromFloatsToRef(p.lx,p.ly,p.lz,p.hull.getWorldMatrix(),tmpPoint);
          p.x=tmpPoint.x;p.y=tmpPoint.y;p.z=tmpPoint.z;
          if(p.localAxis){
            const [x,y,z]=p.localAxis;
            Vector3.TransformNormalFromFloatsToRef(x,y,z,p.hull.getWorldMatrix(),tmpPoint);
            p.ax=tmpPoint.x;p.ay=tmpPoint.y;p.az=tmpPoint.z;
          }
        }else if(p.age>0){
          const damp=p.drag?Math.exp(-p.drag*dt):1;
          p.vx*=damp;p.vy*=damp;p.vz*=damp;
          p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
        }
        particles[live]=p;
        const t=Math.max(0,p.age)/p.life,ease=1-(1-t)*(1-t);
        const trail=p.kind===KIND_TRAIL;
        const r=trail?p.s0+(p.s1-p.s0)*t:p.s0+(p.s1-p.s0)*ease;
        let alpha=p.a*Math.min(1,t*(trail?30:14))*(1-t)**p.fade;
        if(p.brk)alpha*=1-p.brk*t*(.5+.5*Math.sin(p.seed*37.1+t*23));
        let cr=p.r,cg=p.g,cb=p.b;
        if(p.r2!==undefined){const k=Math.min(1,t*1.25);cr+=(p.r2-p.r)*k;cg+=(p.g2-p.g)*k;cb+=(p.b2-p.b)*k;}
        let ux,uy,uz,vx,vy,vz;
        if(p.kind===KIND_STREAK || trail){
          // Long axis along the stored direction; width faces the camera.
          const dx=camera.position.x-p.x,dy=camera.position.y-p.y,dz=camera.position.z-p.z;
          let sx=dy*p.az-dz*p.ay,sy=dz*p.ax-dx*p.az,sz=dx*p.ay-dy*p.ax;
          const n=Math.hypot(sx,sy,sz)||1;sx*=r/n;sy*=r/n;sz*=r/n;
          const L=trail?p.len:p.len*(.6+.4*(1-t));
          ux=p.ax*L;uy=p.ay*L;uz=p.az*L;vx=sx;vy=sy;vz=sz;
        }else if(p.kind===KIND_DISC){
          ux=p.ux*r;uy=p.uy*r;uz=p.uz*r;vx=p.vx2*r;vy=p.vy2*r;vz=p.vz2*r;
        }else{
          ux=right.x*r;uy=right.y*r;uz=right.z*r;vx=up.x*r;vy=up.y*r;vz=up.z*r;
        }
        // corners: (-u,-v) (+u,-v) (+u,+v) (-u,+v)
        for(let i=0;i<4;i++){
          const j=live*4+i,[su,sv]=corners[i];
          positions[j*3]=p.x+su*ux+sv*vx;positions[j*3+1]=p.y+su*uy+sv*vy;positions[j*3+2]=p.z+su*uz+sv*vz;
          colors[j*4]=cr;colors[j*4+1]=cg;colors[j*4+2]=cb;colors[j*4+3]=alpha;
        }
        live++;
      }
      particles.length=live;
      const previous=lastCount;
      if(live<previous)colors.fill(0,live*16,previous*16);
      lastCount=live;mesh.setEnabled(live>0);
      if(live || previous){mesh.updateVerticesData('position',positions);mesh.updateVerticesData('color',colors);}
    },
    clear(){particles.length=0;},
  };
}

const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const normalise=v=>{const n=Math.hypot(v.x,v.y,v.z)||1;return {x:v.x/n,y:v.y/n,z:v.z/n};};

export function createWeaponDischarge(scene,{glow,quality='high',random=Math.random,projectScar}={}){
  const soft=softTexture(scene,'discharge glow',ctx=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.25,'#cfcfcf');g.addColorStop(.6,'#4a4a4a');g.addColorStop(1,'#000');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  });
  const ringTexture=softTexture(scene,'discharge ring',ctx=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#000');g.addColorStop(.62,'#000');g.addColorStop(.8,'#fff');g.addColorStop(.9,'#555');g.addColorStop(1,'#000');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  });
  const glowPool=createPool(scene,'weapon discharge glow',2048,soft);
  const ringPool=createPool(scene,'weapon discharge rings',256,ringTexture);
  // Contrails, scars and debris live in their own pool so a long trail can never starve the muzzle flash.
  // The line texture is flat along the quad's long axis and falls off across it, so overlapping pieces join into one ribbon.
  const lineTexture=softTexture(scene,'discharge line',ctx=>{
    const image=ctx.createImageData(64,64);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const across=1-Math.abs((y+.5)/32-1),along=Math.min(1,Math.min(x+.5,63.5-x)/10);
      const v=Math.round(255*across**1.7*along),i=(y*64+x)*4;
      image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
  });
  const trailPool=createPool(scene,'weapon discharge trail',1536,lineTexture);
  const emberPool=createPool(scene,'weapon discharge embers',512,soft);
  // Keep the narrow molten line out of the glow pass. The live contact still blooms.
  const scarPool=createPool(scene,'beam cut scars',192,lineTexture);
  glow?.add(glowPool.mesh);glow?.add(ringPool.mesh);glow?.add(trailPool.mesh);glow?.add(emberPool.mesh);
  // One pooled light. It stays enabled at zero intensity so the shader's light
  // count never changes mid-flight.
  const light=new PointLight('muzzle light',new Vector3(0,0,0),scene);
  light.intensity=0;light.range=50;
  let lightAge=1,lightSeconds=.1,lightPeak=0,lightKind='none',lightDistant=false;
  let current=quality;
  const right=new Vector3(),up=new Vector3(),camPos=new Vector3(1e9,1e9,1e9);
  const reactorPlan={},reactorColor=[1,.56,.24];
  const camDistance=p=>Math.hypot(p.x-camPos.x,p.y-camPos.y,p.z-camPos.z);
  const applyBudget=()=>{
    const b=effectBudget(current);
    glowPool.setLimit(b.glow);trailPool.setLimit(b.trail);emberPool.setLimit(Math.round(512*b.scar+128*b.debris));
    scarPool.setLimit(Math.round(192*b.scar));
  };
  applyBudget();
  let scarTail=new WeakMap();
  let nearContacts=0,farFlashes=0,farMuzzles=0,cutCount=0,projectedCuts=0;

  function tint(sig,mix=0){return sig.color.map(c=>c+(1-c)*mix);}
  function jitter(){return random()*2-1;}

  function kindStreak(pool,pos,dir,speed,life,len,width,color,alpha,fade=1.4){
    pool.emit({x:pos.x,y:pos.y,z:pos.z,vx:dir.x*speed,vy:dir.y*speed,vz:dir.z*speed,life,s0:width,s1:width*.45,
      r:color[0],g:color[1],b:color[2],a:alpha,kind:KIND_STREAK,ax:dir.x,ay:dir.y,az:dir.z,len,fade});
  }
  function bloom(pos,size0,size1,life,color,alpha,vel={x:0,y:0,z:0},drag=0,fade=1.6){
    glowPool.emit({x:pos.x,y:pos.y,z:pos.z,vx:vel.x,vy:vel.y,vz:vel.z,life,s0:size0,s1:size1,
      r:color[0],g:color[1],b:color[2],a:alpha,drag,fade});
  }
  function ring(pos,normal,size0,size1,life,color,alpha,delay=0){
    const helper=Math.abs(normal.y)>.9?{x:1,y:0,z:0}:{x:0,y:1,z:0};
    const u=normalise(cross(normal,helper)),v=cross(normal,u);
    ringPool.emit({x:pos.x,y:pos.y,z:pos.z,life,s0:size0,s1:size1,r:color[0],g:color[1],b:color[2],a:alpha,
      kind:KIND_DISC,ux:u.x,uy:u.y,uz:u.z,vx2:v.x,vy2:v.y,vz2:v.z,fade:1.2,delay});
  }
  // A weapon Unique's own impact look (signatureFx.impact in content/loot/signature-fx.json): a bloom that cools from the hit colour to
  // the end colour, extra shock rings, a pin mark, glints and sparks.
  function signatureImpact(weapon,point,n,fall,budget){
    const fx=weapon.signatureFx?.impact;
    if(!fx)return;
    const c=colorOf(fx.color),e=colorOf(fx.end),size=(1.6+4*shotSignature(weapon).mass)*Math.max(.5,fall);
    glowPool.emit({x:point.x,y:point.y,z:point.z,vx:n.x*3,vy:n.y*3,vz:n.z*3,drag:1.4,life:.55,s0:size*.3,s1:size*1.1,r:c[0],g:c[1],b:c[2],r2:e[0],g2:e[1],b2:e[2],a:.7,fade:1.2});
    if(budget.ripple)for(let i=0;i<(fx.rings??0);i++)ring(point,n,size*.15,size*(1+.45*i),.3+.14*i,i?e:c,.85,i*.09);
    if(fx.pin)bloom(point,.35,.55,.5,[1,1,1],.95);
    const count=Math.round(((fx.sparks??0)+(fx.glints?8:0))*Math.max(.3,budget.debris));
    for(let i=0;i<count;i++){
      const d=normalise({x:n.x*1.4+jitter(),y:n.y*1.4+jitter(),z:n.z*1.4+jitter()});
      kindStreak(trailPool,point,d,fx.glints?60+random()*80:20+random()*70,.2+random()*.3,fx.glints?1.3:.5+.7*random(),fx.glints?.04:.06,i%2?c:e,.9,1.1);
    }
  }
  function claimLight(pos,color,intensity,range,seconds,kind,distant=false){
    const active=lightAge<lightSeconds*3?lightPeak*Math.exp(-lightAge/lightSeconds*3):0;
    if(active>.01 && distant!==lightDistant){
      if(distant)return;
    }else if(kind==='weapon'&&lightKind==='weapon'){
      if(intensity<light.intensity*Math.exp(-lightAge/lightSeconds*4)&&lightAge<lightSeconds)return;
    }else if(intensity<active)return;
    light.position.set(pos.x,pos.y,pos.z);light.diffuse.set(...color);light.specular=light.diffuse;
    light.range=range;lightPeak=intensity;lightSeconds=seconds;lightAge=0;lightKind=kind;lightDistant=distant;
  }
  // Short broken lines on the tangent plane, branching on Vorlon hits.
  // Reuse the trail atlas and spend part of the original spark budget here.
  function arcImpact(point,n,style,size){
    const fork=style==='fork',fracture=style==='fracture';
    const color=fork?[1,.79,.22]:fracture?[.83,.25,1]:[.41,.86,1];
    const u=normalise(cross(n,Math.abs(n.y)>.9?{x:1,y:0,z:0}:{x:0,y:1,z:0})),v=cross(n,u);
    const start=random()*Math.PI*2,step=size*(fracture?1.35:.9);
    for(let i=0;i<(fork?2:3);i++){
      const angle=start+i*(fork?Math.PI:2.094);
      let x=point.x,y=point.y,z=point.z;
      for(let j=0;j<(fork?3:2);j++){
        const a=angle+(j===0?0:fork?(j===1?.65:-.65):jitter()*.94);
        const c=Math.cos(a),s=Math.sin(a);
        const ax=u.x*c+v.x*s,ay=u.y*c+v.y*s,az=u.z*c+v.z*s;
        trailPool.emit({kind:KIND_TRAIL,x:x+ax*step*.5,y:y+ay*step*.5,z:z+az*step*.5,
          ax,ay,az,len:step*.59,life:fracture?.32:.19,s0:size*.13,s1:.035,
          r:color[0],g:color[1],b:color[2],a:.97,fade:1});
        if(!j){x+=ax*step;y+=ay*step;z+=az*step;}
      }
    }
  }
  function pulseLight(pos,sig,scale){
    if(current==='low' || !(sig.plume.light.intensity>0))return;
    const intensity=sig.plume.light.intensity*scale;
    claimLight(pos,tint(sig,.25),intensity,sig.plume.light.range,sig.plume.light.seconds,'weapon');
  }
  function reactorLight(point,radius){
    const distance=camDistance(point),plan=reactorSpillPlan(radius,distance,current,reactorPlan);
    if(plan)claimLight(point,reactorColor,plan.peak,plan.range,plan.seconds,'reactor',distance>2200);
  }

  return {
    setQuality(value){
      current=value==='low'?'low':value==='medium'?'medium':'high';applyBudget();glow?.setEnabled(current!=='low',current);
      if(current==='low'){light.intensity=0;lightPeak=0;lightAge=Infinity;lightKind='none';}
    },
    // `distance` from the camera attenuates other ships' fire; own shots pass 0.
    fire(weapon,muzzle,direction,{own=false,raider=false,distance=0,muzzleKnown=true}={}){
      if(!weapon || weapon.pointDefense)return;
      if(!own && distance>=2500){
        // At fleet distances, put the flash budget into one brief muzzle glint.
        if(!muzzleKnown || distance>=6900 || farMuzzles>=effectBudget(current).farMuzzles)return;
        const pixel=distantPixel(scene,muzzle);
        if(!pixel)return;
        const sig=shotSignature(weapon);
        const strength=Math.min(1,(6900-distance)/900)*Math.min(1,.45+(distance-2500)/900);
        glowPool.emit({x:muzzle.x,y:muzzle.y,z:muzzle.z,s0:pixel*(1.6+sig.mass),s1:pixel*(2.7+sig.mass),life:.16+.06*sig.mass,
          r:1,g:.98,b:.93,r2:sig.color[0],g2:sig.color[1],b2:sig.color[2],a:.86*strength,fade:1.15});
        farMuzzles++;
        return;
      }
      const sig=shotSignature(weapon),plume=plumeForQuality(sig.plume,current);
      const fall=own?1:1/(1+distance/350);
      if(fall<.12)return;
      const dir=normalise(direction),color=tint(sig,0),hot=tint(sig,.75),sizeScale=Math.max(.35,fall);
      // A weapon Unique names its own core colour (signatureFx.coreColor); other weapons mix their colour toward white.
      const core=weapon.signatureFx?.coreColor?colorOf(weapon.signatureFx.coreColor):tint(sig,flashBloom.core.mix);
      const p=(d)=>({x:muzzle.x+dir.x*d,y:muzzle.y+dir.y*d,z:muzzle.z+dir.z*d});
      // Raider craft can use the exact same equipment as civilian escorts.
      // Vary the jet and sputter by emitter, without changing its palette.
      const g=plume.glow*Math.min(1,fall+.2)*(raider ? .82+.18*jitter() : 1);
      const ignition=weapon.beamSeconds?1.7:1;
      // 1. Flash: a hot core inside a wider tinted bloom.
      bloom(p(.7),plume.flash*flashBloom.core.size0*sizeScale,plume.flash*flashBloom.core.size1*sizeScale,.07+.1*sig.mass,core,Math.min(flashBloom.core.alpha,flashBloom.core.alpha*g));
      bloom(p(1.1),plume.flash*flashBloom.halo.size0*sizeScale*ignition,plume.flash*flashBloom.halo.size1*sizeScale*ignition,.1+.16*sig.mass,color,flashBloom.halo.alpha*g*ignition);
      // 2. Forward plasma jet: a tinted streak with a white core.
      const L=plume.jet*sizeScale*(raider?1+.45*jitter():1);
      kindStreak(glowPool,p(L*.55),dir,35+60*sig.mass,.1+.12*sig.mass,L*.5,plume.flash*.22*sizeScale+.15,color,.85*g);
      kindStreak(glowPool,p(L*.45),dir,20,.07+.08*sig.mass,L*.38,plume.flash*.09*sizeScale+.08,hot,Math.min(1,g));
      // 3. Shock ring perpendicular to the bore.
      if(plume.ring>0)ring(p(Math.max(1.2,L*.28)),dir,plume.ring*.12*sizeScale,plume.ring*.5*sizeScale,.2+.2*sig.mass,color,.8*g);
      // 4. Sparks.
      const helper=Math.abs(dir.y)>.9?{x:1,y:0,z:0}:{x:0,y:1,z:0};
      const u=normalise(cross(dir,helper)),v=cross(dir,u);
      for(let i=0;i<plume.sparks;i++){
        const spread=(.18+.35*sig.mass)*(raider?2.5:1),a=jitter()*spread,b=jitter()*spread,speed=40+random()*110*(.5+sig.mass);
        const d={x:dir.x+u.x*a+v.x*b,y:dir.y+u.y*a+v.y*b,z:dir.z+u.z*a+v.z*b};
        kindStreak(glowPool,p(1+random()*L*.4),normalise(d),speed,.12+random()*.25,.4+.9*sig.mass,.05+.06*sig.mass,hot,.9,1.1);
      }
      // 5. Ionised haze drifting off the bore, cooling to the faction tint.
      if(plume.haze>0){
        const puffs=1+Math.round(2*sig.mass);
        for(let i=0;i<puffs;i++){
          const d=L*(.3+.35*i);
          bloom(p(d),plume.flash*flashBloom.haze.size0*sizeScale,plume.flash*(flashBloom.haze.size1+.2*i)*sizeScale,plume.haze,color,flashBloom.haze.alpha*g,
            {x:dir.x*8+jitter()*2,y:dir.y*8+jitter()*2,z:dir.z*8+jitter()*2},1.2,1.1);
        }
      }
      // 6. Class signatures.
      if(sig.cls==='coil' && current!=='low'){
        // Coil rings flash in turn down the bore.
        coilRingDelays(4).forEach((delay,i)=>ring(p(.9+i*1.05),dir,.5*sizeScale,(1.6+.4*i)*sizeScale,.16,color,.85*g,delay));
      }
      if(sig.cls==='railgun'){
        // A white-blue bore flash straight down the path, longer than the plume jet.
        kindStreak(glowPool,p(11),dir,0,.1,11,.55*sizeScale,core,Math.min(1,g));
        if(current!=='low')coilRingDelays(5,.1).forEach((delay,i)=>ring(p(.9+i*1.2),dir,.6*sizeScale,2.4*sizeScale,.2,color,.9*g,delay));
      }
      if(sig.cls==='missile'){
        // Ignition: the motor lights a moment after the missile leaves the tube.
        const reach=Math.max(4,(weapon.speed??140)*.16);
        glowPool.emit({x:muzzle.x+dir.x*reach,y:muzzle.y+dir.y*reach,z:muzzle.z+dir.z*reach,vx:dir.x*30,vy:dir.y*30,vz:dir.z*30,
          life:.22,s0:.6*sizeScale,s1:2.8*sizeScale,r:1,g:.86,b:.55,r2:1,g2:.4,b2:.1,a:.9*g,fade:1.1,delay:.08});
        kindStreak(glowPool,p(reach*.8),dir,40,.2,2.2*sizeScale,.45*sizeScale,hot,.7*g,1.1);
      }
      pulseLight(p(2),sig,fall);
    },
    // A projectile's wake. anchor is where the last wake piece ended (a Vector3 the caller keeps per shot); it is advanced here.
    // Kinetic and missile classes leave their lingering trails; energy bolts get a bright head.
    trail(anchor,cur,weapon,{own=false,distance=0}={}){
      const dx=cur.x-anchor.x,dy=cur.y-anchor.y,dz=cur.z-anchor.z,dist=Math.hypot(dx,dy,dz);
      if(!(dist>0))return;
      if(dist>600){anchor.copyFrom(cur);return;}
      const far=!own && distance>2600;
      const profile=far?null:trailProfile(weapon,current);
      if(!profile){
        if(!far && weaponClass(weapon)!=='missile' && !weapon.pointDefense && current!=='low' && weapon.primitive!=='charged_projectile'){
          const sig=shotSignature(weapon),c=tint(sig,.6);
          // Bright head: one short-lived bloom per bolt per frame, riding at the bolt.
          glowPool.emit({x:cur.x,y:cur.y,z:cur.z,vx:0,vy:0,vz:0,life:.05,s0:(weapon.radius??1)*2.6,s1:(weapon.radius??1)*1.8,
            r:c[0],g:c[1],b:c[2],a:.5,fade:.8});
        }
        anchor.copyFrom(cur);return;
      }
      const {count,length}=trailPieces(dist,profile.spacing,current==='low'?4:8);
      const wide=camPos.x>1e8?1:viewScale(camDistance(cur),5),wisps=current==='low'?0:profile.wisps??0;
      const inv=1/dist,ax=dx*inv,ay=dy*inv,az=dz*inv,half=length*.62;
      // A signature trail may run as two parallel wakes (`twin` metres either side of the path).
      const side=profile.twin?normalise(cross({x:ax,y:ay,z:az},Math.abs(ay)>.9?{x:1,y:0,z:0}:{x:0,y:1,z:0})):{x:0,y:0,z:0};
      const lanes=profile.twin?[-profile.twin,profile.twin]:[0];
      for(let i=0;i<count*lanes.length;i++){
        const lane=lanes[i%lanes.length],t=(Math.floor(i/lanes.length)+.5)/count,
          x=anchor.x+dx*t+side.x*lane,y=anchor.y+dy*t+side.y*lane,z=anchor.z+dz*t+side.z*lane,seed=random()*100;
        const halo=profile.halo;
        if(halo && current!=='low')trailPool.emit({kind:KIND_TRAIL,x,y,z,vx:0,vy:0,vz:0,life:halo.life,s0:halo.width0*wide,s1:halo.width1*wide,
          r:halo.color[0],g:halo.color[1],b:halo.color[2],r2:halo.end[0],g2:halo.end[1],b2:halo.end[2],a:halo.alpha,fade:1.3,
          brk:profile.breakup*.6,seed:seed+3,ax,ay,az,len:half});
        // Wisps peel off the ribbon and drift as it breaks up.
        if(wisps && random()<wisps)emberPool.emit({kind:KIND_BILLBOARD,x:x+jitter()*profile.width0*wide,y:y+jitter()*profile.width0*wide,z:z+jitter()*profile.width0*wide,
          vx:jitter()*5,vy:jitter()*5,vz:jitter()*5,drag:1.2,life:profile.life*(.55+.45*random()),s0:profile.width0*wide*.8,s1:profile.width1*wide*.55,
          r:.5,g:.75,b:1,r2:.12,g2:.28,b2:.9,a:.5,fade:1.1,brk:.7,seed:random()*100});
        trailPool.emit({kind:KIND_TRAIL,x,y,z,vx:jitter()*.6,vy:jitter()*.6,vz:jitter()*.6,drag:0,life:profile.life*(.9+.2*random()),
          s0:profile.width0*wide,s1:profile.width1*wide,r:profile.color[0],g:profile.color[1],b:profile.color[2],
          r2:profile.end[0],g2:profile.end[1],b2:profile.end[2],a:profile.alpha,fade:profile.fade,brk:profile.breakup,seed,
          ax,ay,az,len:half});
        const core=profile.core;
        if(core)trailPool.emit({kind:KIND_TRAIL,x,y,z,vx:0,vy:0,vz:0,life:core.life,s0:core.width0*wide,s1:core.width1*wide,
          r:core.color[0],g:core.color[1],b:core.color[2],r2:core.end[0],g2:core.end[1],b2:core.end[2],a:core.alpha,fade:1.4,
          brk:profile.breakup*.4,seed:seed+7,ax,ay,az,len:half});
      }
      anchor.copyFrom(cur);
    },
    // A landed hit, shown by the layer it struck. normal points out of the hull.
    hit(weapon,point,{layer,normal,distance=0,flat=true,tint:shieldTint=[.66,.75,.82],own=false,id,origin}={}){
      if(!weapon || weapon.pointDefense || !layer)return;
      if(distance>1800 || (!own && ++nearContacts>12))return;
      const sig=shotSignature(weapon),fall=1/(1+distance/600);
      const budget=effectBudget(current),n=normal??{x:0,y:1,z:0};
      signatureImpact(weapon,point,n,fall,budget);
      if(layer==='shield'){
        if(!budget.ripple)return;
        // With a 3D shell on the hull only the contact spark is added here.
        const highlight=shieldTint.map(c=>c+(1-c)*.55);
        if(!flat){bloom(point,.5,2.2+3*sig.mass,.14,highlight,.8);return;}
        // Ripples spreading over the bubble: two rings tangent to the shield at the hit, and a cool bloom.
        const size=(2.4+7*sig.mass)*Math.max(.5,fall),life=.4+.3*sig.mass;
        ring(point,n,size*.12,size,life,shieldTint,.9);
        ring(point,n,size*.08,size*.7,life*.8,highlight,.7,.07);
        bloom(point,size*.18,size*.55,.16+.1*sig.mass,highlight,.8);
        return;
      }
      if(layer==='armor' || layer==='hull'){
        const style=contactStyle(id,sig.cls),slug=style==='slug';
        const closeCut=budget.scar>0 && distance<=nearBeamContactRange && isCuttingContact(weapon,layer);
        let count=Math.round((5+12*sig.mass)*budget.debris*(closeCut?.55:distance>800?.5:1));
        if(count>0 && (style==='pin'||style==='cut')){
          const cut=style==='cut';
          if(closeCut)kindStreak(trailPool,point,n,22,.14,1.5,.13,[1,.57,.22],.76);
          else kindStreak(glowPool,point,n,cut?16:6,cut?.28:.14,cut?3:.75,cut?.47:.18,
            cut?[1,.76,.39]:tint(sig,.6),.98);
          count--;
        }else if(count>=6 && (style==='arc'||style==='fracture'||style==='fork')){
          arcImpact(point,n,style,1.7+sig.mass*3.6);
          count-=6;
        }
        const axis=ejectAxis(n,point,origin),spreadScale=slug?.36:.68;
        const hot=slug?[1,.73,.34]:tint(sig,.69);
        for(let i=0;i<count;i++){
          const spread=normalise({x:axis.x+spreadScale*jitter(),y:axis.y+spreadScale*jitter(),z:axis.z+spreadScale*jitter()});
          const inward=Math.min(0,n.x*spread.x+n.y*spread.y+n.z*spread.z);
          spread.x-=2*inward*n.x;spread.y-=2*inward*n.y;spread.z-=2*inward*n.z;
          const speed=slug?62+random()*90:14+random()*60;
          if(i%3===0){
            // Small glowing debris that tumbles away and cools to a dull red.
            emberPool.emit({kind:KIND_BILLBOARD,x:point.x,y:point.y,z:point.z,vx:spread.x*speed*.5,vy:spread.y*speed*.5,vz:spread.z*speed*.5,
              drag:.8,life:.6+random()*.9,s0:.28,s1:.12,r:1,g:.62,b:.22,r2:.4,g2:.1,b2:.05,a:.9,fade:.9,brk:.7,seed:random()*100});
          }else kindStreak(trailPool,point,spread,speed,.18+random()*.3,slug?2.8:.5+.8*sig.mass,slug?.14:.08+.06*sig.mass,hot,.9,1.1);
        }
        if(layer==='hull'){
          // A short white venting jet out of the breach.
          kindStreak(trailPool,{x:point.x+n.x*.4,y:point.y+n.y*.4,z:point.z+n.z*.4},n,26,
            closeCut?.16:.38,closeCut?1.3:3.2+2*sig.mass,closeCut?.18:.5+.4*sig.mass,[.85,.95,1],closeCut?.52:.8,1.4);
          if(!closeCut&&budget.debris>.5)bloom(point,.4,1.6+sig.mass*1.4,.3,[.8,.92,1],.45,{x:n.x*10,y:n.y*10,z:n.z*10},1.5,1.2);
        }
      }
    },
    // A held beam can vanish on release with no final age sample. Copy the
    // last visible axis into one fading quad before its mesh returns to the pool.
    fadeBeam(mesh){
      const layers=mesh.metadata.sustained;
      if(current==='low'||layers.reduced||mesh.scaling.z<1||mesh.scaling.x<=0)return;
      const {x,y,z}=mesh.position,{r,g,b}=layers.tint,rot=mesh.rotation,cp=Math.cos(rot.x);
      trailPool.emit({kind:KIND_TRAIL,x,y,z,ax:Math.sin(rot.y)*cp,ay:-Math.sin(rot.x),az:Math.cos(rot.y)*cp,
        len:mesh.scaling.z*.5,s0:layers.diameter*layers.bodyScale*Math.max(.6,mesh.scaling.x),s1:0,
        r,g,b,a:.64,life:.16,fade:1.4});
    },
    // Connect published samples with a hull-relative ribbon that cools in place.
    scar(weapon,hull,local,key,tick,distance=0,own=false,origin){
      const budget=effectBudget(current);
      if(!(budget.scar>0) || !hull || hull.isDisposed() || !local || distance>1800 || (!own&&++cutCount>6))return;
      let cuts=scarTail.get(hull);
      if(!cuts){cuts=new Map();scarTail.set(hull,cuts);}
      const radius=Math.min(2.2,Math.max(.9,(weapon?.radius??1)*.9));
      let surface,normal;
      if(own && distance<=nearBeamContactRange && projectScar){
        const hit=++projectedCuts<=6 && projectScar(hull,local,origin);
        if(!hit){cuts.delete(key);return;}
        ({local,surface,normal}=hit);
      }
      const last=cuts.get(key),sameSurface=last && last.surface===surface &&
        (!normal || Vector3.Dot(last.normal,normal)>.55);
      const segment=sameSurface && cutSegment(last,hull,local,tick,radius,surface?5:18);
      const [x,y,z]=local;
      // An uninterrupted beam can dwell or creep across one spot. Keep its
      // anchor until it moves far enough to draw the next visible segment.
      if(!segment && sameSurface && tick>last.tick && tick-last.tick<=6 && Math.hypot(x-last.x,y-last.y,z-last.z)<=radius*.25){
        last.tick=tick;return;
      }
      cuts.set(key,{hull,x,y,z,tick,surface,normal});
      if(cuts.size>16)cuts.delete(cuts.keys().next().value);
      const life=scarSeconds*budget.lifeScale,hot=scarColor(.14),cold=scarColor(.81);
      const anchor=liftCut(segment||{lx:x,ly:y,lz:z},radius,normal);
      scarPool.emit({hull,...anchor,kind:segment?KIND_TRAIL:KIND_BILLBOARD,life,
        r:hot[0],g:hot[1],b:hot[2],r2:cold[0],g2:cold[1],b2:cold[2],fade:.75,
        s0:radius*.82,s1:radius*.37,a:segment?.95:.7});
    },
    // Sparks running along a particle beam, and its sizzling contact point.
    crackle(start,end,weapon,dt,contact){
      const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z,length=Math.hypot(dx,dy,dz);
      if(!(length>1))return;
      const dir={x:dx/length,y:dy/length,z:dz/length},sig=shotSignature(weapon),hot=tint(sig,.7);
      const n=crackleCount(length,dt,current,random);
      for(let i=0;i<n;i++){
        const at=random()*length,sign=random()<.5?-1:1,speed=sign*(70+random()*140);
        const side=normalise({x:jitter(),y:jitter(),z:jitter()});
        glowPool.emit({kind:KIND_STREAK,x:start.x+dir.x*at,y:start.y+dir.y*at,z:start.z+dir.z*at,vx:dir.x*speed+side.x*5,vy:dir.y*speed+side.y*5,vz:dir.z*speed+side.z*5,
          life:.1+random()*.14,s0:.07,s1:.03,r:hot[0],g:hot[1],b:hot[2],a:.95,ax:dir.x,ay:dir.y,az:dir.z,len:.5+random()*1.1,fade:1});
      }
      if(contact && effectBudget(current).crackle>0){
        const c=tint(sig,.85),size=1.1+random()*.9;
        bloom(end,size*.5,size,.07,c,.7);
        if(random()<.6)kindStreak(glowPool,end,normalise({x:jitter()-dir.x,y:jitter()-dir.y,z:jitter()-dir.z}),40+random()*60,.14,.8,.05,c,.9,1.1);
      }
    },
    // Reactor events already carry a pressure front on the breakup timeline.
    explode(point,radius,id=0,{blastRadius}={}){
      reactorLight(point,blastRadius>0?blastRadius:Math.max(45,(radius??6)*6));
      // Bold by design: a floor on the size and a boost with camera distance, so a starfury going up at 150-400 m fills the view.
      const seen=camPos.x>1e8?1:viewScale(camDistance(point),3,220);
      const size=Math.max(11,(radius??6)*1.7)*seen;
      const plan=explosionPlan(size,id,current),budget=effectBudget(current);
      const warm=[1,.78,.42],ember=[.5,.12,.04];
      // Initial flash with a brief bloom, then the fireball and a long ember glow.
      glowPool.emit({x:point.x,y:point.y,z:point.z,vx:0,vy:0,vz:0,life:.14,s0:size*.9,s1:size*2.6,r:1,g:.97,b:.9,a:1,fade:.7});
      glowPool.emit({x:point.x,y:point.y,z:point.z,vx:0,vy:0,vz:0,life:.55,s0:size*.8,s1:size*(current==='high'?2.4:2),r:1,g:.7,b:.3,r2:1,g2:.3,b2:.08,a:.85,fade:1});
      glowPool.emit({x:point.x,y:point.y,z:point.z,vx:0,vy:0,vz:0,life:plan.glowSeconds,s0:size*1.4,s1:size*.9,r:warm[0],g:warm[1],b:warm[2],
        r2:ember[0],g2:ember[1],b2:ember[2],a:.6,fade:.9});
      if(budget.debris>0){
        const puffs=Math.round(9*budget.debris);
        for(let i=0;i<puffs;i++){
          const d=normalise({x:jitter(),y:jitter(),z:jitter()});
          emberPool.emit({kind:KIND_BILLBOARD,x:point.x+d.x*size*.2,y:point.y+d.y*size*.2,z:point.z+d.z*size*.2,vx:d.x*size*.7,vy:d.y*size*.7,vz:d.z*size*.7,drag:1.6,
            life:.7+random()*.9,s0:size*.35,s1:size*.85,r:1,g:.62,b:.25,r2:.3,g2:.07,b2:.04,a:.8,fade:.9,brk:.5,seed:random()*100});
        }
      }
      if(budget.ripple && !blastRadius)ring(point,{x:0,y:1,z:0},size*.5,plan.ringSize,.85,[1,.88,.6],.48);
      const chunks=Math.round(26*budget.debris*Math.min(2,.5+size/20));
      for(let i=0;i<chunks;i++){
        const d=normalise({x:jitter(),y:jitter(),z:jitter()}),speed=8+random()*(22+size);
        trailPool.emit({kind:KIND_STREAK,x:point.x,y:point.y,z:point.z,vx:d.x*speed,vy:d.y*speed,vz:d.z*speed,drag:.5,
          life:1+random()*1.4,s0:(.3+random()*.4)*Math.sqrt(seen),s1:.1,r:1,g:.65,b:.25,r2:.4,g2:.08,b2:.04,a:1,ax:d.x,ay:d.y,az:d.z,len:(1+random()*2.6)*Math.sqrt(seen),
          fade:.8,brk:.6,seed:random()*100});
      }
      for(const blast of plan.secondaries){
        const at={x:point.x+blast.offset[0]*size,y:point.y+blast.offset[1]*size,z:point.z+blast.offset[2]*size};
        glowPool.emit({x:at.x,y:at.y,z:at.z,vx:0,vy:0,vz:0,life:.5,s0:blast.size*.4,s1:blast.size*1.3,r:1,g:.9,b:.65,r2:1,g2:.35,b2:.1,a:.85,fade:1.3,delay:blast.delay});
      }
    },
    // An area blast of the given radius (metres): white-hot flash, a fireball filling the radius, expanding shock rings out to it,
    // a long ember glow and a few delayed secondary bursts. The same family as explode(), scaled to the radius.
    areaBlast(point,radius,id=0,empRadius){
      // Only the physical fireball casts warm light, never the wider EMP ring.
      if(current==='high')reactorLight(point,radius);
      const plan=areaBlastPlan(radius,id,current,empRadius),budget=effectBudget(current),r=plan.size,at=(x=0,y=0,z=0)=>({x:point.x+x,y:point.y+y,z:point.z+z});
      glowPool.emit({...at(),vx:0,vy:0,vz:0,life:plan.flashSeconds,s0:r*.5,s1:r*2.4,r:1,g:1,b:.96,a:1,fade:.6});
      glowPool.emit({...at(),vx:0,vy:0,vz:0,life:plan.fireSeconds*.5,s0:r*.7,s1:r*1.7,r:1,g:.95,b:.75,r2:1,g2:.55,b2:.18,a:.95,fade:1});
      glowPool.emit({...at(),vx:0,vy:0,vz:0,life:plan.fireSeconds,s0:r*.9,s1:r*1.5,r:1,g:.72,b:.32,r2:1,g2:.28,b2:.06,a:.8,fade:1});
      glowPool.emit({...at(),vx:0,vy:0,vz:0,life:plan.glowSeconds,s0:r*1.5,s1:r*1.1,r:1,g:.6,b:.25,r2:.45,g2:.1,b2:.03,a:.55,fade:.9});
      for(let i=0;i<plan.rings;i++){
        const normal=i===0?{x:0,y:1,z:0}:normalise({x:i*.7-.3,y:.8,z:.4*i});
        ring(point,normal,r*.3,plan.ringSize*(1+.18*i),plan.ringSeconds*(1+.12*i),i===0?[1,.95,.8]:[.8,.9,1],.95-.2*i,.05*i);
      }
      // The spherical EMP front presents a circle from every viewing angle.
      if(plan.empRing)ringPool.emit({...at(),kind:KIND_BILLBOARD,...plan.empRing});
      if(budget.debris>0){
        const puffs=Math.round(14*budget.debris);
        for(let i=0;i<puffs;i++){
          const d=normalise({x:jitter(),y:jitter(),z:jitter()});
          emberPool.emit({kind:KIND_BILLBOARD,...at(d.x*r*.2,d.y*r*.2,d.z*r*.2),vx:d.x*r*.8,vy:d.y*r*.8,vz:d.z*r*.8,drag:1.2,
            life:1+random()*1.4,s0:r*.3,s1:r*.8,r:1,g:.62,b:.25,r2:.3,g2:.07,b2:.04,a:.7,fade:.9,brk:.5,seed:random()*100});
        }
      }
      for(const blast of plan.secondaries){
        const where=at(blast.offset[0]*r,blast.offset[1]*r,blast.offset[2]*r);
        glowPool.emit({...where,vx:0,vy:0,vz:0,life:.7,s0:blast.size*.5,s1:blast.size*1.6,r:1,g:.9,b:.65,r2:1,g2:.35,b2:.1,a:.8,fade:1.2,delay:blast.delay});
      }
    },
    // A hit: flash, ring and sparks scaled by the same signature.
    impact(weapon,point,{distance=0,own=false,layer,fov=.88,height=720}={}){
      if(!weapon || weapon.pointDefense)return;
      if(distance>16000 || (distance>1800&&!own&&++farFlashes>12) || (distance<=1800&&!own&&nearContacts>=12))return;
      const sig=shotSignature(weapon),fall=1/(1+distance/500);
      if(distance>1800){
        // One quad for a distant confirmed strike, even for light guns.
        const radius=contactRadius(distance,fov,height,own,sig.mass);
        const color=layer==='shield'?[.38,.82,1]:layer==='armor'?[1,.66,.23]:layer==='hull'?[1,.34,.12]:sig.color;
        const distant=Math.min(1,Math.max(0,(distance-2200)/800),Math.max(0,(6900-distance)/900));
        glowPool.emit({x:point.x,y:point.y,z:point.z,s0:radius*(.7+.08*distant),s1:radius*1.25,life:.26,
          r:1,g:1,b:1,r2:color[0],g2:color[1],b2:color[2],a:own?1:.78+.15*distant,fade:1.1});
        return;
      }
      if(current!=='low' && distance<=nearBeamContactRange && isCuttingContact(weapon,layer)){
        const size=Math.min(1.9,.75+(weapon.radius??1)*.4);
        bloom(point,size*.8,size,.11,tint(sig,.15),.65);
        return;
      }
      if(sig.mass<.3){
        const pin=Math.max(.85,contactRadius(distance,fov,height,own,sig.mass)*.65);
        bloom(point,pin,pin*.4,.18,tint(sig,.42),.88);
        return;
      }
      const plume=plumeForQuality(sig.plume,current),color=tint(sig,0),hot=tint(sig,.8);
      // Hits can lie anywhere along a sustained ray. Brighten the actual
      // moving contact samples, never the far end of a shot that missed.
      const size=Math.max((1.2+5*sig.mass)*Math.max(.4,fall)*(weapon.beamSeconds?1.8:1),
        contactRadius(distance,fov,height,own,sig.mass)*.65);
      bloom(point,size*.4,size,.12+.18*sig.mass,hot,Math.min(1,plume.glow));
      bloom(point,size*.7,size*1.6,.2+.3*sig.mass,color,(weapon.beamSeconds ? .8 : .5)*plume.glow);
      if(plume.ring>0)ring(point,{x:0,y:1,z:0},size*.2,size*1.1,.3+.2*sig.mass,color,.6*plume.glow);
      const n=Math.round(plume.sparks*(distance>800?.15:.45));
      for(let i=0;i<n;i++){
        const d=normalise({x:jitter(),y:jitter(),z:jitter()});
        kindStreak(glowPool,point,d,25+random()*90,.15+random()*.3,.5+.9*sig.mass,.05+.05*sig.mass,hot,.9,1.1);
      }
      pulseLight(point,sig,fall*.7);
    },
    // A weapon Unique's trait cue at a point (apps/client/signature-fx.mjs cueLooks): a flash, rings, sparks and, for the Stitch, a thread.
    cue(look,point){
      if(!look||!point)return;
      const budget=effectBudget(current),c=colorOf(look.color),e=colorOf(look.end),size=look.size??4,up={x:0,y:1,z:0};
      bloom(point,size*.25,size*.8,.12,[1,1,1],.8);
      glowPool.emit({x:point.x,y:point.y,z:point.z,vx:0,vy:0,vz:0,life:.5,s0:size*.4,s1:size*1.3,r:c[0],g:c[1],b:c[2],r2:e[0],g2:e[1],b2:e[2],a:.75,fade:1.1});
      if(budget.ripple)for(let i=0;i<(look.rings??0);i++)ring(point,normalise({x:i*.3,y:1,z:i*.2}),size*.15,size*(1+.5*i),.4+.15*i,i?e:c,.85,i*.1);
      const count=Math.round((look.sparks??0)*Math.max(.3,budget.debris));
      for(let i=0;i<count;i++){
        const d=normalise({x:jitter(),y:jitter(),z:jitter()});
        kindStreak(trailPool,point,d,15+random()*70,.25+random()*.4,.6+random(),.07,i%2?c:e,.9,1.1);
      }
      if(look.thread)kindStreak(trailPool,{x:point.x,y:point.y-size,z:point.z},up,0,.9,size*2,.12,c,.9,1.2);
      pulseLight(point,{plume:{light:{intensity:2.2,range:size*8,seconds:.18}},color:c},1);
    },
    frame(dt,camera){
      nearContacts=farFlashes=farMuzzles=cutCount=projectedCuts=0;
      camPos.copyFrom(camera.position);
      camera.getDirectionToRef(Vector3.Right(),right);camera.getDirectionToRef(Vector3.Up(),up);
      glowPool.frame(dt,camera,right,up);ringPool.frame(dt,camera,right,up);trailPool.frame(dt,camera,right,up);emberPool.frame(dt,camera,right,up);scarPool.frame(dt,camera,right,up);
      if(lightAge<lightSeconds*3){
        lightAge+=dt;light.intensity=lightPeak*Math.exp(-lightAge/lightSeconds*3);
        // The pooled lamp follows the flash from white-hot to amber.
        if(current==='high' && lightKind==='reactor'){
          const hot=Math.exp(-lightAge*10);
          light.diffuse.set(1,.38+.57*hot,.1+.72*hot);
        }
      }else if(light.intensity>0){light.intensity=0;lightKind='none';}
    },
    clear(){glowPool.clear();ringPool.clear();trailPool.clear();emberPool.clear();scarPool.clear();scarTail=new WeakMap();light.intensity=0;lightPeak=0;lightAge=Infinity;lightKind='none';},
    get spillStats(){return {allocated:1,active:light.intensity>0,kind:lightKind,intensity:light.intensity,range:light.range};},
    get quality(){return current;},
    get liveParticles(){return glowPool.live+ringPool.live+trailPool.live+emberPool.live+scarPool.live;},
    get liveTrail(){return trailPool.live;},
  };
}
