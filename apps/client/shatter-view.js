// A planet breaking under one great beam, and the field it leaves (kind 'shatter', packages/sim/body-strike.mjs; body-strike-view.js decides when).
// When what happens and where the crust parts is shatter-plan.mjs; the looks are shatter-shaders.js; what the break throws out is shatter-blast-view.js; the
// small stones are debris-rocks.js.
//   prepare(wound)  builds everything ahead in the scene's build queue, shaders included. The pieces are cut for one wound; another cuts them anew.
//   show(state,...) draws one moment (shatterAt or settled), at any age, whether or not the pilot saw what came before.
// The globe is swapped for its pieces while they still lie closed, wearing the planet's own material: nothing jumps at the break.
import {SubMesh} from '@babylonjs/core/Meshes/subMesh.js';
import {createShatterMaterials} from './shatter-shaders.js';
import {grainSteps} from './shatter-grain.js';
import {createDebrisRocks} from './debris-rocks.js';
import {buildBlast} from './shatter-blast-view.js';
import {compileSteps,outOfSight,sceneBuilds} from './build-queue.js';
import {BREAK,DRIFT,PIECES,cutCrust,layoutPuffs,pieceCourses,piecePose,unit} from './shatter-plan.mjs';

const JOB='breaking planet',BEAM_WIDE=2.5; // the drawn tube over the beam's radius: its soft edge
const PLUME=150,DUST=40,IDLE_SECONDS=30;
const clamp=v=>Math.max(0,Math.min(1,v)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

export function createShatterView(B,scene,{planet,atmosphere,centre,radius,sunDirection,onShake}){
  const builds=sceneBuilds(scene);
  let parts=null,wound=null,rocks=null,spin=0,lastSeconds=null,last=null,idleSince=null;
  const turns=new Float32Array(PIECES*4),places=new Float32Array(PIECES*4),sun=new B.Vector3(),upward=new B.Vector3(0,1,0),away=new B.Vector3(),pose={};
  const glowing={x:0,y:1,z:0,r:0,g:0,b:0,level:0};

  function puffs(name,list,material){
    const mesh=new B.Mesh(name,scene),position=[],info=[],look=[],indices=[];
    for(const [i,puff] of list.entries())for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      position.push(...puff.way);info.push(puff.speed,puff.size,puff.delay,puff.life);look.push(x,y,puff.hot,puff.seed);
      if(x===-1&&y===-1)indices.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3);
    }
    mesh.setVerticesData('position',position);mesh.setVerticesData('info',info,false,4);mesh.setVerticesData('look',look,false,4);mesh.setIndices(indices);
    mesh.material=material;return mesh;
  }
  // Every mesh in steps of a few milliseconds; the last ones compile the shaders.
  function* construct(way){
    const meshes=[],made={materials:{},meshes,way,textures:[],extra:[]};
    let done=false;
    try{
      const grain=yield* grainSteps(scene);if(grain){made.textures.push(grain);yield;}
      const materials=made.materials=createShatterMaterials(scene,grain);
      const {outer,crust,sites,seams}=yield* cutCrust(way);
      made.courses=pieceCourses(sites,way);
      made.pieces=[];
      for(const [i,data] of outer.entries()){
        const mesh=new B.Mesh('planet piece '+i,scene);Object.assign(new B.VertexData(),data).applyToMesh(mesh);
        mesh.material=planet.material;mesh.rotationQuaternion=new B.Quaternion();made.pieces.push(mesh);meshes.push(mesh);
        if(i%4===3)yield;
      }
      const joined=(name,indices,material)=>{
        const mesh=new B.Mesh(name,scene);
        mesh.setVerticesData('position',crust.positions);mesh.setVerticesData('normal',crust.normals);mesh.setVerticesData('data',crust.data,false,2);
        mesh.setIndices(indices);mesh.material=material;meshes.push(mesh);return mesh;
      };
      made.surface=joined('breaking surface',crust.outerIndices,materials.surface);yield;
      made.crust=joined('broken crust',crust.indices,materials.crust);
      // A part for each piece, so that the nearest can be drawn first and what it hides costs nothing.
      made.crust.releaseSubMeshes();made.crust.subMeshes=[];
      made.parts=crust.ranges.map(([start,count])=>new SubMesh(0,0,crust.positions.length/3,start,count,made.crust,undefined,false));yield;
      made.core=B.MeshBuilder.CreateSphere('molten core',{diameter:2,segments:40},scene);made.core.material=materials.core;
      made.shock=B.MeshBuilder.CreateSphere('shock front',{diameter:2,segments:40},scene);made.shock.material=materials.shock;
      made.beam=B.MeshBuilder.CreateCylinder('planet-killing beam',{height:1,diameter:2,tessellation:40,cap:B.Mesh.NO_CAP},scene);made.beam.material=materials.beam;
      made.beam.rotationQuaternion=new B.Quaternion();
      meshes.push(made.core,made.shock,made.beam);yield;
      made.plume=puffs('thrown rock',layoutPuffs(way,PLUME),materials.plume);made.dust=puffs('dust of the break',layoutPuffs(way,DUST,{wide:true}),materials.dust);
      meshes.push(made.plume,made.dust);yield;
      made.blast=yield* buildBlast(B,scene,{seams,way,centre,radius,grain});
      const texture=new B.DynamicTexture('strike flare',{width:128,height:128},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [at,colour] of [[0,'rgba(255,255,250,1)'],[.1,'rgba(255,246,214,.86)'],[.24,'rgba(255,205,130,.4)'],[.5,'rgba(255,140,56,.12)'],[1,'rgba(255,90,20,0)']])gradient.addColorStop(at,colour);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);texture.update();texture.hasAlpha=true;made.textures.push(texture);
      const flare=new B.StandardMaterial('strike flare',scene);made.extra.push(flare);
      flare.disableLighting=true;flare.diffuseColor=B.Color3.Black();flare.specularColor=B.Color3.Black();flare.emissiveColor=B.Color3.Black();
      flare.emissiveTexture=texture;flare.opacityTexture=texture;flare.alphaMode=B.Engine.ALPHA_ADD;flare.disableDepthWrite=true;flare.backFaceCulling=false;
      made.flares=['muzzle','wound','heart','burst'].map(name=>{
        const mesh=B.MeshBuilder.CreatePlane('strike flare '+name,{size:2},scene);mesh.material=flare;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;meshes.push(mesh);return mesh;
      });
      for(const [name,value] of [['wound',way]])for(const m of [materials.surface,materials.ground,materials.plume,materials.dust])m.setVector3(name,B.Vector3.FromArray(value));
      materials.plume.setFloat('wide',0);materials.dust.setFloat('wide',1);
      for(const mesh of meshes){
        mesh.isPickable=false;mesh.position.copyFrom(centre);mesh.alwaysSelectAsActiveMesh=true;
        if(!made.flares.includes(mesh)&&mesh!==made.beam)mesh.scaling.setAll(radius);
      }
      for(const piece of made.pieces)piece.alwaysSelectAsActiveMesh=false;
      // Babylon sorts a part that does not draw its whole mesh by bounds of its own, and stops the frame's drawing where it has none.
      for(const mesh of [...meshes,...made.blast.meshes])for(const part of mesh.subMeshes)part.setBoundingInfo(mesh.getBoundingInfo());
      // Behind each other in this order, wherever the eye is.
      made.surface.alphaIndex=1;made.plume.alphaIndex=2;made.dust.alphaIndex=3;made.beam.alphaIndex=5;made.shock.alphaIndex=6;for(const flare of made.flares)flare.alphaIndex=7; // the blast's lie between
      yield;
      done=true;return made;
    }finally{if(!done)discard(made);}
  }
  function* ready(made){
    yield* compileSteps([made.pieces[0],...made.meshes.slice(PIECES),...made.blast.meshes]);
    made.surface.material=made.materials.ground;yield* compileSteps([made.surface]);made.surface.material=made.materials.surface;
    for(const mesh of all(made))mesh.setEnabled(false);
  }
  function discard(made){
    for(const mesh of made.meshes)mesh.dispose(true,false); // the pieces wear the planet's own material
    made.blast?.dispose();
    for(const material of [...Object.values(made.materials),...made.extra])material.dispose();
    for(const texture of made.textures)texture.dispose();
  }
  const all=made=>[...made.meshes,...made.blast.meshes];
  const near=way=>wound&&dot(wound,way)>.995;
  function prepare(direction,{rank=2}={}){
    const way=unit(direction);
    if(near(way))return;
    builds.cancel(JOB);wound=way;
    builds.add(JOB,outOfSight(scene,construct(way),ready),{rank,done(made){if(parts)discard(parts);parts=made;}});
  }
  const stones=()=>rocks??=createDebrisRocks(B,scene,{centre,radius});

  // eye: the pieces' walls are drawn from the nearest to the furthest.
  function place(made,state,eye){
    const near=[];
    for(const [i,course] of made.courses.entries()){
      const {p,q}=piecePose(course,state,pose);
      turns.set(q,4*i);places.set([...p,0],4*i);
      const piece=made.pieces[i];
      piece.rotationQuaternion.copyFromFloats(...q);
      if(spin)B.Quaternion.RotationAxisToRef(upward,spin,piece.rotationQuaternion).multiplyInPlace(new B.Quaternion(...q));
      away.set(p[0]*radius,p[1]*radius,p[2]*radius);
      if(spin){const c=Math.cos(spin),s=Math.sin(spin),x=away.x;away.x=c*x+s*away.z;away.z=c*away.z-s*x;}
      piece.position.copyFrom(centre).addInPlace(away);
      const middle=B.Vector3.FromArray(course.away).scaleInPlace(radius*.9).applyRotationQuaternionInPlace(piece.rotationQuaternion).addInPlace(piece.position);
      near.push(B.Vector3.DistanceSquared(middle,eye));
    }
    made.crust.subMeshes=made.parts.map((part,i)=>[near[i],part]).sort((a,b)=>a[0]-b[0]).map(([,part])=>part);
    for(const material of [made.materials.surface,made.materials.ground,made.materials.crust]){material.setArray4('turns',turns);material.setArray4('places',places);}
  }
  function flare(mesh,at,size,level){mesh.setEnabled(level>.01);if(level>.01){mesh.position.copyFrom(at);mesh.scaling.setAll(size);mesh.visibility=clamp(level);}}

  /**
   * state: from shatterAt or settled. muzzle: [x,y,z] where the beam leaves the ship, if it fires; mark: an object of the strike's own (the shake runs once).
   */
  function show(state,seconds,{muzzle=null,reduced=false,mark={}}={}){
    const dt=lastSeconds===null?0:clamp(seconds-lastSeconds);lastSeconds=seconds;
    const broken=state.pieces!==null,made=parts;last=state;idleSince=null;
    // The field turns slowly, from nothing at the break.
    if(!broken)spin=0;else spin+=dt*.012*Math.min(1,state.pieces*1.5);
    if(broken){const s=stones();s.root.rotation.y=spin;s.show(state.pieces,seconds,{reduced});}else rocks?.hide();
    const split=state.bulge>0&&!!made;
    planet.isVisible=!split&&!broken;atmosphere.isVisible=!broken;
    if(!made){glowing.level=0;return;}
    const camera=scene.activeCamera,eye=camera?.globalPosition??centre,{materials}=made,quality=scene.metadata?.quality,grade=quality==='low'?0:quality==='medium'?.5:1,time=reduced?seconds*.25:seconds;
    sunDirection().scaleToRef(-1,sun).normalize();
    place(made,state,eye);
    const on=(mesh,wanted)=>mesh.setEnabled(wanted);
    const worked=state.wound>0;
    // Once the crust has wholly parted, its broken ground hides the planet's own and is drawn alone, solid.
    const alone=(state.pieces??0)>=.3,skin=alone?materials.ground:materials.surface;made.surface.material=skin;
    for(const piece of made.pieces)on(piece,(split||broken)&&!alone);
    on(made.surface,worked);on(made.crust,split||broken);on(made.core,split||broken);
    for(const mesh of [made.surface,made.crust])mesh.rotation.y=spin;
    for(const material of [skin,materials.crust,materials.core]){material.setVector3('eye',eye);material.setVector3('sun',sun);material.setFloat('time',time);material.setFloat('heat',state.heat);material.setFloat('flash',state.flash);}
    materials.crust.setFloat('lift',1);skin.setFloat('lift',alone?1:split||broken?1.0002:1.0012); // the whole globe is a coarser ball than the pieces
    skin.setFloat('detail',grade);skin.setVector4('state',{x:state.wound,y:state.crack,z:state.pieces??0,w:state.beam});
    const gone=state.pieces??0,sunk=clamp(gone/.3),coreSize=.985+(.71-.27*gone-.985)*sunk*sunk*(3-2*sunk); // it fills the cracks until the pieces part, then sinks
    materials.crust.setFloat('fresh',1-clamp((gone-.05)*1.3));materials.crust.setVector3('coreAt',centre);materials.crust.setFloat('coreLight',.9*state.heat**2);materials.crust.setColor3('rock',made.rock??=new B.Color3(.56,.40,.28));
    materials.core.setFloat('lumps',(.1+.32*gone)*sunk);made.core.scaling.setAll(radius*coreSize);made.core.rotation.y=spin*1.6;
    // The beam.
    const burning=state.beam>.004&&Array.isArray(muzzle);
    on(made.beam,burning);
    away.set(made.way[0]*radius,made.way[1]*radius,made.way[2]*radius).addInPlace(centre); // the wound
    const start=muzzle?B.Vector3.FromArray(muzzle):away,wide=state.beamRadius;
    if(burning){
      const run=away.subtract(start),span=run.length()+radius*.02;run.normalize();
      made.beam.position.copyFrom(start).addInPlace(run.scale(span/2));made.beam.scaling.set(wide*BEAM_WIDE,span,wide*BEAM_WIDE);
      B.Quaternion.FromUnitVectorsToRef(upward,run,made.beam.rotationQuaternion);
      const from=eye.subtract(start),along=Math.max(0,Math.min(span,B.Vector3.Dot(from,run)));
      materials.beam.cullBackFaces=from.subtract(run.scale(along)).length()>wide*BEAM_WIDE*1.05; // from inside, its far wall is drawn
      materials.beam.setVector3('eye',eye);materials.beam.setVector3('start',start);materials.beam.setVector3('way',run);
      materials.beam.setFloat('span',span);materials.beam.setFloat('radius',wide);materials.beam.setFloat('power',state.beam);materials.beam.setFloat('time',time);
    }
    // Light at the weapon's focus, at the wound and out of the breaking heart.
    const [mouth,hit,heart,burst]=made.flares,pulse=reduced||state.still?1:1+.05*Math.sin(seconds*9);
    flare(mouth,start,(170+620*state.charge**1.4+1050*state.beam)*pulse,muzzle?Math.max(state.charge,state.beam):0);
    // The glow over the wound stands clear of the ground it lies on, toward the eye, and goes with the wound beyond the edge of the globe.
    const wideHit=radius*(.16+.24*clamp(state.wound/4)),toEye=eye.subtract(away),off=toEye.length(),step=Math.min(wideHit,off*.5);
    // Close by, the ground itself would cut it in two: there the light on the land does the work.
    const facing=clamp((B.Vector3.Dot(toEye,away.subtract(centre))/(off*radius)+.12)/.3)*clamp((off/radius-.75)/.6);
    flare(hit,away.add(toEye.scale(step/Math.max(1,off))),wideHit*(1-step/Math.max(1,off)),state.beam*.95*facing);
    const since=broken&&Number.isFinite(state.t)?state.t-BREAK:null,bloom=since===null?0:Math.min(1,since/.35)*Math.exp(-since*.42);
    flare(heart,centre,radius*(2.1+.9*clamp((since??0)/6)),reduced?bloom*.45:bloom*.8);
    // The burst itself stands over the wound, clear of the globe, where the lane sees it.
    flare(burst,away.add(away.subtract(centre).scale(.3)),radius*(1+.25*state.flash),state.flash*.95);
    // What is thrown out.
    const thrown=[[made.plume,materials.plume,worked&&Number.isFinite(state.t)&&state.t<BREAK+9?state.t-.15:null,PLUME],[made.dust,materials.dust,since!==null&&since<DRIFT-.2?since:null,DUST]];
    for(const [mesh,material,clock,count] of thrown){
      on(mesh,clock!==null);if(clock===null)continue;
      mesh.subMeshes[0].indexCount=6*Math.round(count*(.5+.5*grade));
      material.setFloat('since',clock);material.setFloat('scale',radius*(1.25-.25*grade));material.setFloat('thin',1);material.setVector3('sun',sun);
    }
    const front=state.shock===null?null:state.shock*radius;
    made.blast.show({since:broken?state.t-BREAK:null,flash:state.flash,gone,heat:state.heat,front,spin,time},{eye,sun,rock:made.rock,grade,reduced});
    // The shock front: a shell of light and dust that passes the lane.
    // Once it has passed the pilot it fades at once: seen from within, its far wall would cut the hulls beyond in two.
    const far=B.Vector3.Distance(eye,centre)/radius,veil=state.shock===null?0:clamp(1-(state.shock-far)/.2);
    on(made.shock,veil>0);
    if(state.shock!==null){
      made.shock.scaling.setAll(radius*state.shock);
      materials.shock.setVector3('eye',eye);materials.shock.setVector3('sun',sun);materials.shock.setVector3('centre',centre);materials.shock.setFloat('front',front);materials.shock.setFloat('radius',radius);
      materials.shock.setFloat('lumps',0);materials.shock.setFloat('heat',state.heat);materials.shock.setFloat('power',clamp((5.4-state.shock)/3.6)**1.3*clamp(since*4));
      materials.shock.setFloat('veil',veil);materials.shock.cullBackFaces=far>state.shock; // from inside, its far wall is drawn
      if(!mark.shook&&state.shock>=far){mark.shook=true;if(state.shock-far<.4&&!reduced)onShake?.(Math.min(.65,1.5/far));} // not for a pilot who joins after it has passed
    }
    // What the light does to the ships around (environment-lighting.js): warm, from the beam, then from the open heart of the planet.
    const source=broken?centre:burning?away:start,level=broken?.75*state.heat**3*(since===null?.25:1)+1.7*state.flash:Math.max(.3*state.charge,.8*state.beam)+1.7*state.flash;
    const reach=clamp(9000/Math.max(3000,B.Vector3.Distance(eye,source)));
    away.copyFrom(source).subtractInPlace(eye).normalize();
    Object.assign(glowing,{x:away.x,y:away.y,z:away.z,r:1,g:(broken?.42:.66)+.3*state.flash*(broken?1:.6),b:(broken?.16:.34)+.4*state.flash*(broken?1:.6),level:level*reach});
  }
  return {
    prepare,show,
    built:()=>!!parts,
    /** What the light of the strike adds to the ships around: {x,y,z (toward it),r,g,b,level}. */
    glow:()=>glowing,
    /** Nothing to show. When no strike is planned either (`idle`) the built parts are let go after a while. */
    hide(seconds=0,idle=false){
      idleSince=idle&&wound?idleSince??seconds:null;
      if(idleSince!==null&&seconds-idleSince>IDLE_SECONDS){builds.cancel(JOB);if(parts)discard(parts);parts=null;wound=null;idleSince=null;}
      glowing.level=0;rocks?.hide();lastSeconds=null;last=null;spin=0;
      if(parts)for(const mesh of all(parts))mesh.setEnabled(false);
    },
    frame(seconds){rocks?.frame(seconds);},
    stats:()=>({wound,built:!!parts,pieces:last?.pieces??null,chunks:rocks?.count??0,triangles:parts?all(parts).reduce((n,mesh)=>n+(mesh.isEnabled()?mesh.getTotalIndices()/3:0),0):0,enabled:parts?all(parts).filter(mesh=>mesh.isEnabled()).length:0}),
    dispose(){builds.cancel(JOB);if(parts)discard(parts);parts=null;wound=null;rocks?.dispose();rocks=null;},
  };
}
