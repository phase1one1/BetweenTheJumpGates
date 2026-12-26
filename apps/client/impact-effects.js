import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {pilotDefeatAge,pilotDefeatTiming,pilotDefeatTickRate} from '../../packages/sim/pilot-defeat.mjs';
import {visualBlastRadius} from '../../packages/sim/ship-blast.mjs';
import {createShipBreakup} from './ship-breakup.js';
import {createShortBreakupBudget} from './short-ship-breakup.js';
import {impactKind} from './impact-kind.mjs';
import {shieldColor,shieldHighlight} from './shield-colors.mjs';
import {createFlameMaterial} from './flame-material.js';
import {createFirePool} from './fire-pool.js';
import {createCapitalFires,hasBurningHull} from './capital-fires.js';
import {createWreckBudget} from './wreck-motion.mjs';
import {distantPixel} from './beam-range.mjs';
import {isCuttingContact,nearBeamContactRange} from './impact-presentation.mjs';

export function impactAppearance(hit){
  const weapon=weapons[hit.weaponId],damage=weapon?.damage??12;
  const shield=hit.layer==='shield',unarmed=hit.layer==='unarmed';
  const wreck=hit.layer==='destruction'&&Number.isFinite(hit.radius);
  const warhead=weapon?.primitive==='guided_projectile'&&!unarmed;
  if(hit.layer==='fracture')return {radius:Math.max(8,hit.radius??18),duration:.9,count:21,fracture:true};
  if(wreck)return {radius:Math.max(5,hit.radius*1.6),duration:1.25,count:22,fire:true,ring:true,wreck};
  if(hit.targetId?.startsWith('missile-') && hit.layer==='destruction'){
    return {radius:7.3,duration:.52,count:17,fire:true,ring:true,intercept:true};
  }
  if(warhead){
    const radius=Math.min(19,4+damage*.09+(weapon.radius??1));
    return {radius,duration:.43+radius*.025,count:16,fire:true,ring:true,shield};
  }
  const interception=hit.layer==='destruction';
  // Charged slugs hit about 1.6x larger with a pressure ring (Release C, W-R11 direction).
  const heavyKinetic=weapon?.primitive==='charged_projectile' && !shield && !unarmed && !interception;
  const radius=unarmed ? 1.4 : interception ? 4.5 : Math.min(heavyKinetic?9:5.6,(1.15+Math.sqrt(damage)*.26+(weapon?.radius??.5)*.33)*(heavyKinetic?1.6:1));
  return {radius,duration:interception ? .46 : .24+radius*.025,count:unarmed?4:shield?7:heavyKinetic?18:10,fire:!shield,ring:shield||heavyKinetic,shield};
}

function effectsMaterials(scene){
  const size=128;
  function textureTile(name,draw){
    const texture=new DynamicTexture(name,{width:size,height:size},scene,true);
    const ctx=texture.getContext();ctx.clearRect(0,0,size,size);draw(ctx);
    texture.hasAlpha=true;texture.update();
    return texture;
  }
  function tile(name,draw){
    return painted(name,textureTile(name,draw));
  }
  function painted(name,texture,color=Color3.White()){
    const m=new StandardMaterial(name,scene);
    m.diffuseTexture=texture;m.emissiveColor=color;
    m.disableLighting=true;m.useAlphaFromDiffuseTexture=true;m.backFaceCulling=false;
    m.alphaMode=Constants.ALPHA_ADD;m.disableDepthWrite=true;return m;
  }
  function glow(ctx,x,y,r,stops){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    for(const [at,color] of stops)g.addColorStop(at,color);
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  // Bake a domain-warped, ridged flame tile once per scene. The broad folds
  // establish the silhouette; the high-frequency ridges break it into filaments.
  const flameTile=textureTile('impact incandescent gases',ctx=>{
    function hash(x,y){
      let n=Math.imul(x,374761393)+Math.imul(y,668265263);
      n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
    }
    function noise(x,y){
      const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
      const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
      const a=hash(ix,iy)*(1-u)+hash(ix+1,iy)*u;
      const b=hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u;
      return a*(1-v)+b*v;
    }
    function turbulence(x,y){
      return noise(x,y)*.52+noise(x*2.1-6,y*2.1+8)*.26+noise(x*4.4+11,y*4.4)*.14+noise(x*9,y*9-7)*.08;
    }
    const palette=[[90,13,10],[174,37,9],[233,75,10],[255,136,23],[255,195,65],[255,237,152],[255,252,224]];
    const pixels=ctx.createImageData(size,size),clamp=v=>Math.min(1,Math.max(0,v));
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=(i+.5)/size*2-1,y=(j+.5)/size*2-1;
      const dx=x+.25*(turbulence(3*x+4,3*y-7)-.5),dy=y+.28*(turbulence(3*x-11,3*y+9)-.5);
      const broad=turbulence(3.2*dx+5,3.2*dy+13);
      const folds=turbulence(5*dx+4*broad,5*dy-3*broad);
      const edge=.76+.35*(broad-.5)+.22*(folds-.5)-Math.hypot(dx,dy);
      if(edge<-.07)continue;
      const ridge=Math.exp(-Math.abs(folds-.47)*19);
      const core=1-Math.min(1,Math.hypot(dx+.08,dy-.07)/.79);
      const heat=clamp(.04+.66*core+.47*ridge+.72*(broad-.47)+.16*(noise(i*.43,j*.43)-.5));
      const index=heat*(palette.length-1),low=Math.min(palette.length-2,Math.floor(index)),f=index-low;
      const start=(i+j*size)*4;
      for(let c=0;c<3;c++)pixels.data[start+c]=palette[low][c]*(1-f)+palette[low+1][c]*f;
      const visible=clamp((edge+.07)/.16);
      pixels.data[start+3]=255*visible*visible*(3-2*visible);
    }
    ctx.putImageData(pixels,0,0);
  });
  const fire=createFlameMaterial(scene,flameTile);
  function drawArc(ctx,neutral){
    glow(ctx,64,64,51,neutral?[[0,'rgba(255,255,255,1)'],[.13,'rgba(255,255,255,.98)'],
      [.37,'rgba(255,255,255,.8)'],[1,'rgba(255,255,255,0)']]:[[0,'rgba(250,255,255,1)'],[.13,'rgba(176,252,255,.98)'],
      [.37,'rgba(47,189,255,.8)'],[1,'rgba(24,110,255,0)']]);
    ctx.strokeStyle=neutral?'rgba(255,255,255,.85)':'rgba(117,230,255,.85)';ctx.lineWidth=1.7;
    for(let i=0;i<9;i++){
      const a=i*2.4;ctx.beginPath();ctx.moveTo(64,64);
      for(let k=1;k<=5;k++){
        const offset=a+.13*Math.sin(i+k*5);
        ctx.lineTo(64+k*8*Math.cos(offset),64+k*8*Math.sin(offset));
      }
      ctx.stroke();
    }
  }
  const arc=tile('impact shield discharge',ctx=>drawArc(ctx,false));
  const shieldArc=textureTile('faction shield discharge',ctx=>drawArc(ctx,true));
  const ring=tile('expanding impact rim',ctx=>{
    glow(ctx,64,64,63,[[0,'rgba(255,244,201,0)'],[.78,'rgba(255,244,201,0)'],[.86,'rgba(255,236,172,.23)'],
      [.9,'rgba(255,233,180,.68)'],[.94,'rgba(255,224,160,.17)'],[1,'rgba(255,218,160,0)']]);
  });
  const flash=tile('reactor ignition',ctx=>{
    glow(ctx,64,64,63,[[0,'#fffdf4'],[.12,'#fff5cb'],[.26,'rgba(190,225,255,.8)'],
      [.48,'rgba(69,155,245,.39)'],[1,'rgba(39,102,226,0)']]);
  });
  const blastRing=tile('reactor compression wave',ctx=>{
    // Broken tongues along a single thin pressure front. Bake once per scene.
    const pixels=ctx.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=x+.5-64,dy=y+.5-64,r=Math.hypot(dx,dy);
      if(r<43||r>63)continue;
      const a=Math.atan2(dy,dx),i=(y*size+x)*4;
      const knot=.5+.29*Math.cos(5*a)+.21*Math.sin(13*a);
      const depth=(r-59+1.5*Math.sin(7*a)+.45*Math.cos(19*a))/(1+1.1*knot);
      const hot=Math.exp(-depth*depth);
      pixels.data[i]=255;pixels.data[i+1]=126+113*hot;pixels.data[i+2]=61+158*hot;
      pixels.data[i+3]=255*(.12+.88*knot)*(hot+.21*Math.exp(-.08*depth*depth));
    }
    ctx.putImageData(pixels,0,0);
  });
  const shieldRing=new StandardMaterial('shield pressure rim',scene);
  const shieldRim=textureTile('shield rim texture',ctx=>{
    glow(ctx,64,64,63,[[0,'rgba(255,255,255,0)'],[.78,'rgba(255,255,255,0)'],[.86,'rgba(255,255,255,.23)'],
      [.9,'rgba(255,255,255,.68)'],[.94,'rgba(255,255,255,.17)'],[1,'rgba(255,255,255,0)']]);
  });
  shieldRing.diffuseTexture=ring.diffuseTexture;shieldRing.useAlphaFromDiffuseTexture=true;
  shieldRing.disableLighting=true;shieldRing.disableDepthWrite=true;shieldRing.backFaceCulling=false;
  shieldRing.alphaMode=Constants.ALPHA_ADD;
  shieldRing.emissiveColor=Color3.FromHexString('#76ddff');
  function streak(name,color){
    const m=new StandardMaterial(name,scene);m.disableLighting=true;m.emissiveColor=Color3.FromHexString(color);
    m.backFaceCulling=false;m.alphaMode=Constants.ALPHA_ADD;m.disableDepthWrite=true;return m;
  }
  const dust=new StandardMaterial('fractured rock fragments',scene);
  dust.diffuseColor=Color3.FromHexString('#b4a58e');dust.emissiveColor=Color3.FromHexString('#524b43');
  const warm=streak('hull ejecta','#ffc46b'),cool=streak('shield sparks','#ffffff'),shieldCache=new Map();
  function shield(tint){
    const key=tint.join(',');let entry=shieldCache.get(key);
    if(!entry){
      // Cloning a material also clones its DynamicTexture into a blank canvas.
      // Share the painted arc and rim across factions, with a private tint per material.
      const sparks=cool.clone('shield sparks '+key);
      sparks.emissiveColor=Color3.FromArray(shieldHighlight(tint,.2));
      entry={arc:painted('shield discharge '+key,shieldArc,Color3.FromArray(shieldHighlight(tint,.25))),
        ring:painted('shield rim '+key,shieldRim,Color3.FromArray(tint)),sparks};
      shieldCache.set(key,entry);
    }
    return entry;
  }
  // Round falloff for embers and smoke puffs, tinted per puff.
  const softTile=()=>textureTile('soft puff',ctx=>glow(ctx,64,64,63,[[0,'rgba(255,255,255,1)'],[.3,'rgba(255,255,255,.6)'],[.65,'rgba(255,255,255,.17)'],[1,'rgba(255,255,255,0)']]));
  return {fire,flameTile,softTile,arc,ring,blastRing,flash,shieldRing,dust,warm,cool,shield};
}

// One mesh carries the entire spray. Each splinter has a different end point
// and width so the moving fragments don't expand as a single circular shell.
export function sparkGeometry(scene,count,seed,wreck,shield=false){
  const positions=[],indices=[],colors=[];
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),a=i*2.4+seed*1.73;
    const dir=new Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
    const side=Vector3.Cross(dir,new Vector3(0,1,0)).normalize(),up=Vector3.Cross(side,dir);
    const radius=.45+.68*Math.sin(seed*1.21+i*5.72)**2;
    const w=wreck ? .030 : .027;
    const center=dir.scale(radius),tip=dir.scale(radius+.04),tail=dir.scale(radius-(wreck ? .12 : .32));
    for(const p of [tip,center.add(side.scale(w)),center.add(up.scale(w)),center.subtract(side.scale(w)),tail])
      positions.push(p.x,p.y,p.z);
    colors.push(...(shield?[1,1,1,.97, 1,1,1,.85, 1,1,1,.75, 1,1,1,.67, 1,1,1,.12]:
      [1,1,.93,.97, 1,.83,.65,.85, .89,.70,.47,.75, .79,.62,.42,.67, .56,.42,.27,.12]));
    const offset=i*5;
    for(const index of [0,1,2,0,2,3,0,3,1,4,2,1,4,3,2,4,1,3])indices.push(offset+index);
  }
  const mesh=new Mesh('impact fragments',scene),data=new VertexData();data.positions=positions;data.indices=indices;data.colors=colors;mesh.hasVertexAlpha=true;
  data.normals=[];VertexData.ComputeNormals(positions,indices,data.normals);data.applyToMesh(mesh);return mesh;
}

// Keep the plane's UVs but skip the transparent corners and the rim's empty
// centre. The arc ends at 51/64 and the ring starts at .78*63/64. Both
// octagons leave padding for filtering as the contact recedes.
function shieldBillboard(outer,inner=0){
  const data=new VertexData();
  data.positions=[];data.normals=[];data.uvs=[];data.indices=[];
  const k=Math.SQRT2-1;
  for(const r of inner?[outer,inner]:[outer]){
    for(const [x,y] of [[1,k],[k,1],[-k,1],[-1,k],[-1,-k],[-k,-1],[k,-1],[1,-k]]){
      data.positions.push(x*r,y*r,0);data.normals.push(0,0,-1);
      data.uvs.push(.5+.5*x*r,.5+.5*y*r);
    }
  }
  if(inner)for(let i=0;i<8;i++){
    const j=(i+1)%8;
    data.indices.push(i,j,j+8,i,j+8,i+8);
  }
  else for(let i=1;i<7;i++)data.indices.push(0,i,i+1);
  // Simultaneous contacts share buffers, released with the last visible hit.
  let geometry;
  return (name,scene)=>{
    const mesh=new Mesh(name,scene);
    if(geometry&&!geometry.isDisposed())geometry.applyToMesh(mesh);
    else{data.applyToMesh(mesh);geometry=mesh.geometry;}
    return mesh;
  };
}

// `hooks.glow` registers the hot core and spark mesh with the glow layer;
// `hooks.onImpact(hit,position)` lets the discharge system add its own burst;
// `hooks.onDetonate(hit,position)` fires once when a ship's reactor goes (the breakup timeline starts its blast).
export function createImpactEffects(scene,findHull,hooks){
  const materials=effectsMaterials(scene),active=new Map(),shortBreakup=createShortBreakupBudget();
  // Fires on damaged warships and embers on wrecks share one pool, made when the first warship arrives.
  let firePool,damageFailed=false;
  const fires={glow:(...puff)=>firePool?.glow(...puff)},wrecks=createWreckBudget();
  const damage=createCapitalFires(scene,findHull,{fire:(...puff)=>firePool.fire(...puff),glow:(...puff)=>firePool.glow(...puff),smoke:(...puff)=>firePool.smoke(...puff)});
  let lastSystem,seen=new Set(),snapshotTick=0,snapshotTime=0;
  const rotation=Quaternion.Identity();
  const shieldFlash=shieldBillboard(.86),shieldRim=shieldBillboard(1,.63);
  function plane(root,name,material,billboard){
    const p=billboard?billboard(name,scene):MeshBuilder.CreatePlane(name,{size:2},scene);
    p.parent=root;p.material=material;
    p.billboardMode=Mesh.BILLBOARDMODE_ALL;p.isPickable=false;return p;
  }
  function create(hit,elapsed){
    const shape=impactAppearance(hit),root=new TransformNode('impact '+hit.id,scene);
    const source=weapons[hit.weaponId];
    const beamHit=source?.primitive==='beam'&&!source.pointDefense&&
      (shape.shield||hit.layer==='armor'||hit.layer==='hull'||hit.layer==='structure');
    root.metadata={flameAge:0,flameStyle:hit.id&3};
    const shield=shape.shield?materials.shield(shieldColor(hit)):null;
    root.position.set(hit.x,hit.y,hit.z);
    const core=MeshBuilder.CreateIcoSphere('impact hot core',{radius:1,subdivisions:1},scene);
    core.parent=root;core.isPickable=false;core.material=shield?shield.sparks:materials.warm;
    const flash=plane(root,'contact flash',shield?shield.arc:shape.fire?materials.fire:materials.arc,shield&&shieldFlash);
    const rim=shape.ring?plane(root,'impact pressure rim',shield?shield.ring:shape.intercept?materials.shieldRing:materials.ring,shield&&shieldRim):null;
    const fragments=sparkGeometry(scene,shape.count,hit.id,shape.wreck || shape.fracture || shape.intercept,shape.shield);
    fragments.parent=root;fragments.material=shape.fracture?materials.dust:shield?shield.sparks:materials.warm;fragments.isPickable=false;
    if(shape.fracture){core.setEnabled(false);flash.setEnabled(false);}
    const offset=!shape.wreck&&Array.isArray(hit.localPoint)?Vector3.FromArray(hit.localPoint):null;
    const ruptures=[];
    if(hit.playerDefeat){
      // Secondary compartments rupture after the initial hull failure. Offsets
      // follow the ship's world attitude and stay with its drifting wreck.
      const hull=findHull(hit.targetId);
      const attitude=hull?.rotationQuaternion??(hull?Quaternion.RotationYawPitchRoll(hull.rotation.y,hull.rotation.x,hull.rotation.z):Quaternion.Identity());
      for(const [delay,x,y,z,magnitude] of [[.23,-.34,.17,.43,.76],[.57,.25,-.12,-.52,1.10]]){
        const cluster=new TransformNode('secondary rupture',scene);cluster.parent=root;
        new Vector3(x,y,z).scale(hit.radius).rotateByQuaternionToRef(attitude,cluster.position);
        const fire=plane(cluster,'ruptured compartment',materials.fire);
        const wave=plane(cluster,'rupture pressure rim',materials.ring);
        const debris=sparkGeometry(scene,11,hit.id+delay*100,true);debris.parent=cluster;
        debris.material=materials.warm;debris.isPickable=false;cluster.setEnabled(false);
        ruptures.push({delay,magnitude,cluster,fire,wave,debris});
      }
    }
    if(hooks && !hit.playerDefeat){
      if(!shape.fracture)hooks.glow?.add(core);
      hooks.glow?.add(fragments);
      hooks.onImpact?.(hit,root.position);
    }
    const initialAge=Number.isFinite(hit.tick)?Math.min(.09,Math.max(0,(snapshotTick-hit.tick)/pilotDefeatTickRate)):0;
    root.setEnabled(!hit.playerDefeat);
    return {hit,root,core,flash,rim,fragments,shape,beamHit,offset,ruptures,born:elapsed-initialAge};
  }
  function reset(){
    for(const item of active.values())item.dispose?item.dispose():item.root.dispose();
    active.clear();seen.clear();damage.reset();
  }
  function sync(state,elapsed){
    if(lastSystem!==state.systemId || state.tick<snapshotTick)reset();
    lastSystem=state.systemId;snapshotTick=state.tick??0;snapshotTime=elapsed;
    if(!firePool&&hasBurningHull(state))firePool=createFirePool(scene,{flame:materials.flameTile,soft:tiles().soft});
    damage.sync(state);
    const current=new Set();
    for(const hit of state.impacts??[]){
      current.add(hit.id);
      const kind=impactKind(hit);
      if(kind==='ship-detonation'){
        let item=active.get(hit.id);
        if(item)item.hit=hit;
        else if(!seen.has(hit.id)){
          item={hit,...createShipBreakup(scene,hit,materials,findHull,
            // Hyperspace moves the scenery past the pilot, so no wreck can stay behind there.
            {...hooks,fires,wrecks:state.hyper?null:wrecks})};
          active.set(hit.id,item);
        }
        // The scene synchronizes impacts before retiring the visible hull on
        // this snapshot. Capture it while the fitted model is still present.
        if(hit.detonated&&item)item.life=item.captureHull(shortBreakup)??item.life;
        continue;
      }
      if(kind==='part'){
        if(!seen.has(hit.id)&&Number.isFinite(hit.x))hooks?.onPart?.(hit,{x:hit.x,y:hit.y,z:hit.z});
        continue;
      }
      if(kind==='blast'){
        // An area blast (ammunition blast radius): a pure effect event, played once by the discharge system.
        if(!seen.has(hit.id)&&Number.isFinite(hit.x))hooks?.onBlast?.(hit,{x:hit.x,y:hit.y,z:hit.z});
        continue;
      }
      if(!seen.has(hit.id)&&!active.has(hit.id)){
        // The discharge pool can represent small contacts without creating
        // a separate sphere, billboard and fragment mesh for every spark.
        const p=scene.activeCamera?.position;
        const closeCut=p && hooks?.glow?.enabled && !hit.playerDefeat &&
          isCuttingContact(weapons[hit.weaponId],hit.layer) && Array.isArray(hit.localPoint) &&
          (p.x-hit.x)**2+(p.y-hit.y)**2+(p.z-hit.z)**2<=nearBeamContactRange**2;
        if(closeCut||hooks?.pooledContact?.(hit))hooks.onImpact?.(hit,new Vector3(hit.x,hit.y,hit.z));
        else active.set(hit.id,create(hit,elapsed));
      }
    }
    seen=current;
  }
  function frame(elapsed){
    firePool?.begin();
    try{if(firePool&&!damageFailed)damage.frame(elapsed,quality());}
    catch(error){damageFailed=true;console.warn('Warship damage fires are off',error);}
    events(elapsed);
    firePool?.end();
  }
  const quality=()=>scene.metadata?.celestialDetail?'high':scene.metadata?.transitLighting?'medium':'low';
  function events(elapsed){
    for(const [id,item] of active){
      if(item.frame){
        const age=(snapshotTick-item.hit.detonateTick)/pilotDefeatTickRate+Math.min(.2,elapsed-snapshotTime);
        if(item.done?item.done(age):age>=(item.life??2)){item.dispose?item.dispose():item.root.dispose();active.delete(id);continue;}
        item.frame(item.hit.detonated?Math.max(0,age):Math.min(-.001,age));
        if(item.hit.detonated && age>=0 && age<1.2 && !item.exploded){
          // The reactor has gone: let the discharge system add its ember glow, shock ring, debris and secondary blasts.
          item.exploded=true;
          const {hit}=item;
          // A capital's own breakup carries the fireball, so the shared ember burst is sized down to a supporting glow.
          const radius=hit.blastClass==='capital'?4:hit.blastRadius===0?hit.radius*.42:hit.radius;
          hooks?.onDetonate?.({...hit,radius,blastRadius:visualBlastRadius(hit)},
            {x:hit.x+(hit.vx??0)*age,y:hit.y+(hit.vy??0)*age,z:hit.z+(hit.vz??0)*age});
        }
        continue;
      }
      const {hit,root,core,shape,flash,rim,fragments,offset}=item;
      const eventAge=hit.playerDefeat?pilotDefeatAge(hit,snapshotTick,elapsed-snapshotTime):elapsed-item.born;
      const age=eventAge-(hit.playerDefeat?pilotDefeatTiming.blast:0);
      if(age<0)continue;
      root.metadata.flameAge=age;
      const progress=Math.min(1,age/(hit.playerDefeat ? .65 : shape.duration));
      if(age>=(hit.playerDefeat?1.42:shape.duration)){root.dispose();active.delete(id);continue;}
      root.setEnabled(true);
      const hull=offset&&findHull(hit.targetId);
      if(hull&&!hull.isDisposed()){
        const q=hull.rotationQuaternion??Quaternion.RotationYawPitchRollToRef(hull.rotation.y,hull.rotation.x,hull.rotation.z,rotation);
        offset.rotateByQuaternionToRef(q,root.position);root.position.addInPlace(hull.position);
      }else if(shape.wreck){
        root.position.set(hit.x+(hit.vx??0)*eventAge,hit.y+(hit.vy??0)*eventAge,hit.z+(hit.vz??0)*eventAge);
      }
      for(const {delay,magnitude,cluster,fire,wave,debris} of item.ruptures){
        const t=(age-delay)/.85;
        cluster.setEnabled(t>=0&&t<1);
        if(t<0||t>=1)continue;
        const size=shape.radius*magnitude;
        fire.scaling.setAll(size*(.16+.85*(1-Math.exp(-6*t))));
        fire.visibility=(1-t)**1.35;
        wave.scaling.setAll(size*(.18+1.3*(1-Math.exp(-5*t))));
        wave.visibility=.42*(1-t)**2;
        debris.scaling.setAll(size*(.1+2.25*t));debris.visibility=1-t;
      }
      const expansion=1-Math.exp(-5.8*progress);
      // Keep the existing faction-coloured contact visible past the particle
      // cutoff. Only the hot spot grows, never the physical shock rim or debris.
      const pixel=item.beamHit?distantPixel(scene,root.position):0;
      const coreRadius=shape.radius*(shape.wreck || shape.radius>6 ? .065 : .16);
      core.scaling.setAll(Math.max(coreRadius,pixel*.9)*Math.max(.02,1-progress));core.visibility=(1-progress)**1.4;
      flash.scaling.setAll(Math.max(shape.radius*(.22+.78*expansion),pixel*(2+2.8*expansion)));
      flash.visibility=(1-progress)**1.48;
      fragments.scaling.setAll(shape.radius*(.28+3.2*progress));
      if(shape.intercept){
        flash.scaling.scaleInPlace(1.05-.48*progress);
        fragments.rotation.z=progress*.27;fragments.scaling.y*=.71;
      }
      fragments.visibility=1-progress;
      if(rim){
        rim.scaling.setAll(shape.radius*(.32+1.13*expansion));
        rim.visibility=(shape.wreck ? .43 : .75)*(1-progress)**2;
      }
    }
  }
  // The painted gas and soft tiles, for another fire pool (station-charges-view.js). The materials stay their owner.
  let softTile;
  const tiles=()=>({flame:materials.flameTile,soft:softTile??=materials.softTile()});
  return {sync,frame,reset,tiles,shortBreakupStats:()=>({...shortBreakup.stats(),wrecks:wrecks.size,...damage.stats(),puffs:firePool?.stats()})};
}
