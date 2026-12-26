// A planet strike (packages/sim/body-strike.mjs), drawn on the system's planet. Two inputs from the pilot's own snapshot:
//   state.bodyStrikes   [{id, kind:'shatter'|'bombard', charge, age, from?, city?}]  a strike under way, only for the run's members in the system
//   state.bodyShattered {name}                                                a debris field, for a pilot whose flags list the system
// Shatter timeline (seconds from the start): beam grows for `charge`, full beam and fracture lines for 4 s, then one flash, the globe is
// swapped for an expanding debris shell around a glowing core over 10 s, and that final state stays as the debris field. Bombard: the
// beam charges, then impact flashes scatter over the night side while the strike lasts. With `city` (a direction from the planet's centre)
// they fall there instead, and that place burns: fires lying on the ground, under a red glow. Under reduced motion the flash is a slow fade.
// The debris is made of the belt's asteroid models (near and far detail, thin instances), a small hot set near the core, and a lit, cracked
// remnant core. While a strike charges, a HUD alert counts down and points at the planet; the break adds a shock ring and a camera shake.
// Everything is cosmetic. Meshes, materials, textures and the HUD elements are created once on first use and disposed with the view.
import {buildRock,createBeltRockMaterial,rockProfileCount} from './outer-asteroid-view.js';
import {createGlassStrikeView} from './glass-strike-view.js';
import {planetKillerFocus} from '../../packages/sim/vorlon-ships.mjs';
import {strikeMuzzle} from './strike-presentation.mjs';
import {createCityFires} from './city-fires.js';
import {createGroundHits} from './ground-hits.js';
import {CHUNKS,HOT_CHUNKS,VARIANTS,layoutChunks,chunkDistance,chunkScale,nearFlags,needsRepartition,seeded} from './body-strike-layout.js';
const BEAM_FULL=4,SHELL_SECONDS=10,CRACK_STAGES=3,FLASHES=10,RING_SECONDS=3;
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);

// `onShake(trauma)` is optional: the scene turns it into a camera shake (and drops it when the pilot turned camera motion off).
export function createBodyStrikeView(B,scene,{planet,atmosphere,body,sunDirection,onShake}){
  const centre=new B.Vector3(body.x,body.y,body.z),radius=body.radius;
  const glass=createGlassStrikeView(B,scene,{body,onShake});// the failure cinematic (kind 'glass'): its own small meshes, built on its first strike
  const fires=createCityFires(B,scene,{centre,radius});
  const ground=createGroundHits(B,scene,{centre});// hits on the ground from the ships' own guns
  const materials=[],textures=[],meshes=[];
  let built=false,beam,beamMaterial,beamAura,muzzle,beamParticles=[],cracks=[],core,coreMaterial,halo,haloMaterial,hot,hotMaterial,ring,debrisRoot,flashElement,alertElement,markerElement,pool=[];
  let markerMode='',alertText='',alertLive=false,reducedMotion=false,lastSeconds=0,crackImpact;
  const chunks=[],variantMeshes=[];// variantMeshes[v*2+near] = {mesh,data,count}
  const seen=new Map();// strike id -> {age, at, shook}
  const hotData=new Float32Array(HOT_CHUNKS*16);
  const flags=new Uint8Array(CHUNKS+HOT_CHUNKS);
  let shellP=null,lastBuiltP=-1,lastPartition=null,dirty=false;
  const tmpMatrix=new B.Matrix(),tmpScale=new B.Vector3(),tmpPosition=new B.Vector3(),tmpRotation=new B.Quaternion(),tmpInverse=new B.Matrix(),tmpCamera=new B.Vector3();

  function material(name,color,{additive=true,alpha=1}={}){
    const mat=new B.StandardMaterial(name,scene);
    mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.emissiveColor=B.Color3.FromHexString(color);mat.alpha=alpha;mat.backFaceCulling=false;mat.disableDepthWrite=true;
    if(additive)mat.alphaMode=B.Engine.ALPHA_ADD;
    materials.push(mat);return mat;
  }
  function glowTexture(name,stops){
    const texture=new B.DynamicTexture(name,{width:128,height:128},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);texture.update();texture.hasAlpha=true;textures.push(texture);return texture;
  }
  // Cracks: great-circle walks over the globe from the impact point, in stages (main cracks, branches, twigs).
  function crackPaths(origin,random){
    const point=direction=>direction.scale(radius*1.004).add(centre);
    const tangent=(p)=>{const helper=Math.abs(p.y)>.9?new B.Vector3(1,0,0):new B.Vector3(0,1,0);return B.Vector3.Cross(p,helper).normalize();};
    function walk(start,heading,length,steps){
      const points=[],p=start.clone(),t=heading.clone();
      points.push(point(p));
      for(let i=0;i<steps;i++){
        const step=length/steps;
        const q=p.scale(Math.cos(step)).add(t.scale(Math.sin(step))),u=t.scale(Math.cos(step)).subtract(p.scale(Math.sin(step)));
        p.copyFrom(q.normalize());
        const jitter=(random()-.5)*.9,axis=p,rotated=u.scale(Math.cos(jitter)).add(B.Vector3.Cross(axis,u).scale(Math.sin(jitter)));
        t.copyFrom(rotated.subtract(p.scale(B.Vector3.Dot(rotated,p))).normalize());
        points.push(point(p));
      }
      return {points,start:p.clone(),heading:t.clone()};
    }
    const stages=[[],[],[]],main=[];
    const base=tangent(origin);
    for(let i=0;i<9;i++){
      const angle=i/9*Math.PI*2+random()*.3,heading=base.scale(Math.cos(angle)).add(B.Vector3.Cross(origin,base).scale(Math.sin(angle)));
      const crack=walk(origin,heading,.5+random()*.35,12);stages[0].push(crack.points);main.push({origin,heading,length:.7});
    }
    for(let i=0;i<18;i++){
      const parent=stages[0][i%stages[0].length],index=2+Math.floor(random()*8),at=parent[index].subtract(centre).normalize();
      const along=parent[index+1].subtract(parent[index]).normalize(),side=(random()<.5?-1:1)*(.5+random()*.5),
        heading=along.scale(Math.cos(side)).add(B.Vector3.Cross(at,along).scale(Math.sin(side)));
      stages[1].push(walk(at,heading.subtract(at.scale(B.Vector3.Dot(heading,at))).normalize(),.18+random()*.2,7).points);
    }
    for(let i=0;i<32;i++){
      const parent=stages[1][i%stages[1].length],index=1+Math.floor(random()*5),at=parent[index].subtract(centre).normalize();
      const along=parent[index+1].subtract(parent[index]).normalize(),side=(random()<.5?-1:1)*(.6+random()*.6),
        heading=along.scale(Math.cos(side)).add(B.Vector3.Cross(at,along).scale(Math.sin(side)));
      stages[2].push(walk(at,heading.subtract(at.scale(B.Vector3.Dot(heading,at))).normalize(),.07+random()*.1,4).points);
    }
    return stages;
  }
  function build(from){
    if(built)return;
    built=true;
    beamMaterial=material('strike beam','#ffe9c4');
    beam=B.MeshBuilder.CreateBox('strike beam',{width:1,height:1,depth:1},scene);beam.material=beamMaterial;beam.isPickable=false;beam.setEnabled(false);meshes.push(beam);
    beamAura=B.MeshBuilder.CreateBox('strike beam aura',{width:1,height:1,depth:1},scene);
    beamAura.material=material('strike beam aura','#ff9b42',{alpha:.22});beamAura.isPickable=false;beamAura.setEnabled(false);meshes.push(beamAura);
    const flareTexture=glowTexture('strike energy glow',[[0,'rgba(255,255,255,1)'],[.18,'rgba(255,244,185,.95)'],[.45,'rgba(255,145,48,.5)'],[1,'rgba(255,90,20,0)']]);
    const flareMaterial=material('strike energy glow','#ffffff');flareMaterial.emissiveTexture=flareTexture;flareMaterial.opacityTexture=flareTexture;flareMaterial.emissiveColor=B.Color3.Black();
    const glow=name=>{const mesh=B.MeshBuilder.CreateDisc(name,{radius:1,tessellation:24,sideOrientation:B.Mesh.DOUBLESIDE},scene);mesh.material=flareMaterial;mesh.isPickable=false;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;mesh.setEnabled(false);meshes.push(mesh);return mesh;};
    muzzle=glow('strike muzzle flare');
    beamParticles=Array.from({length:18},()=>glow('strike energy particle'));
    const random=seeded(26122261),impact=impactDirection(from);crackImpact=impact;
    const crackMaterial=material('strike fracture','#ffd9a0');
    cracks=crackPaths(impact,random).map((paths,stage)=>{
      const tubes=paths.map((path,index)=>B.MeshBuilder.CreateTube('crack '+stage+'.'+index,{path,radius:stage===0?15:stage===1?10:6,tessellation:5},scene));
      const merged=B.Mesh.MergeMeshes(tubes,true,true)??tubes[0];
      merged.material=crackMaterial;merged.isPickable=false;merged.visibility=0;merged.setEnabled(false);meshes.push(merged);return merged;
    });
    buildCore();
    haloMaterial=material('debris halo','#ffffff');
    const haloTexture=glowTexture('debris halo',[[0,'rgba(255,236,190,1)'],[.25,'rgba(255,150,60,.6)'],[1,'rgba(255,90,20,0)']]);
    haloMaterial.emissiveTexture=haloTexture;haloMaterial.opacityTexture=haloTexture;haloMaterial.emissiveColor=B.Color3.Black();
    halo=B.MeshBuilder.CreateDisc('debris halo',{radius:1,tessellation:32,sideOrientation:B.Mesh.DOUBLESIDE},scene);halo.material=haloMaterial;halo.isPickable=false;
    halo.billboardMode=B.Mesh.BILLBOARDMODE_ALL;halo.position.copyFrom(centre);halo.setEnabled(false);meshes.push(halo);
    debrisRoot=new B.TransformNode('debris field',scene);debrisRoot.position.copyFrom(centre);
    // Debris: the belt's rock models (3 profiles, near and far detail) as thin instances; the belt's own meshes are never shared.
    const rockMaterial=createBeltRockMaterial(scene);materials.push(rockMaterial);
    const thin=(mesh,data)=>{
      mesh.isVisible=true;mesh.parent=debrisRoot;mesh.alwaysSelectAsActiveMesh=true;mesh.setEnabled(false);
      mesh.thinInstanceSetBuffer('matrix',data,16,false);mesh.thinInstanceCount=0;meshes.push(mesh);
    };
    for(let v=0;v<VARIANTS;v++)for(const close of [false,true]){
      const mesh=buildRock(scene,(v*2)%rockProfileCount,close,rockMaterial),data=new Float32Array(CHUNKS*16);
      thin(mesh,data);variantMeshes[v*2+Number(close)]={mesh,data,count:0};
    }
    hotMaterial=createBeltRockMaterial(scene);hotMaterial.name='hot debris';hotMaterial.emissiveColor=B.Color3.FromHexString('#ff6a20');materials.push(hotMaterial);
    hot=buildRock(scene,1%rockProfileCount,true,hotMaterial);thin(hot,hotData);
    chunks.push(...layoutChunks(radius));
    ring=B.MeshBuilder.CreateDisc('strike shock ring',{radius:1,tessellation:48,sideOrientation:B.Mesh.DOUBLESIDE},scene);
    const ringMaterial=material('strike shock ring','#ffffff'),ringTexture=ringGradient();
    ringMaterial.emissiveTexture=ringTexture;ringMaterial.opacityTexture=ringTexture;ringMaterial.emissiveColor=B.Color3.Black();
    ring.material=ringMaterial;ring.isPickable=false;ring.billboardMode=B.Mesh.BILLBOARDMODE_ALL;ring.setEnabled(false);meshes.push(ring);
    for(let i=0;i<FLASHES;i++){
      const mat=material('impact flash '+i,'#ffffff');mat.emissiveTexture=haloTexture;mat.opacityTexture=haloTexture;mat.emissiveColor=B.Color3.Black();
      const disc=B.MeshBuilder.CreateDisc('impact flash',{radius:1,tessellation:16,sideOrientation:B.Mesh.DOUBLESIDE},scene);disc.material=mat;disc.isPickable=false;disc.billboardMode=B.Mesh.BILLBOARDMODE_ALL;disc.setEnabled(false);meshes.push(disc);
      pool.push({disc,born:-99,life:.9,size:0});
    }
    if(typeof document!=='undefined'){
      flashElement=document.createElement('div');flashElement.setAttribute('aria-hidden','true');
      Object.assign(flashElement.style,{position:'fixed',inset:'0',background:'#fff6e0',opacity:'0',pointerEvents:'none',zIndex:'5'});document.body.appendChild(flashElement);
      alertElement=document.createElement('div');alertElement.setAttribute('role','alert');
      Object.assign(alertElement.style,{position:'fixed',top:'25%',left:'50%',transform:'translateX(-50%)',display:'none',padding:'6px 16px',font:'700 15px/1.2 ui-monospace,Consolas,monospace',
        letterSpacing:'.14em',color:'#ffd9a0',background:'rgba(24,8,3,.66)',border:'1px solid #ff8040',textShadow:'0 0 8px #ff6a20',pointerEvents:'none',zIndex:'6',whiteSpace:'nowrap'});
      document.body.appendChild(alertElement);
      markerElement=document.createElement('div');markerElement.setAttribute('aria-hidden','true');
      Object.assign(markerElement.style,{position:'fixed',display:'none',pointerEvents:'none',zIndex:'6',left:'0',top:'0'});document.body.appendChild(markerElement);
    }
  }
  function ringGradient(){
    const texture=new B.DynamicTexture('strike shock ring',{width:256,height:256},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(128,128,0,128,128,128);
    for(const [at,color] of [[0,'rgba(255,200,140,0)'],[.62,'rgba(255,190,120,0)'],[.8,'rgba(255,225,180,.55)'],[.9,'rgba(255,255,255,1)'],[.96,'rgba(255,170,90,.35)'],[1,'rgba(255,120,40,0)']])gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256);texture.update();texture.hasAlpha=true;textures.push(texture);return texture;
  }
  // The remnant: a lumpy, broken, lit crust (planes cut off a noisy ball) over a molten interior shown through an emissive crack texture.
  function buildCore(){
    const random=seeded(7741),cuts=[];
    for(let i=0;i<9;i++){const u=random()*2-1,t=random()*Math.PI*2,s=Math.sqrt(1-u*u);cuts.push([s*Math.cos(t),u,s*Math.sin(t),.78+random()*.1]);}
    core=B.MeshBuilder.CreateSphere('debris core',{diameter:2,segments:48,updatable:true},scene);
    const positions=core.getVerticesData('position'),indices=core.getIndices(),normals=new Array(positions.length).fill(0),keys=[],smooth=new Map();
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2],len=Math.hypot(x,y,z)||1,dx=x/len,dy=y/len,dz=z/len;
      let r=1+.09*Math.sin(3*dx+1.3)*Math.sin(2.7*dy+.4)+.05*Math.sin(6*dz+2)*Math.cos(4*dx);
      for(const [nx,ny,nz,d] of cuts)r=Math.min(r,d/Math.max(.12,dx*nx+dy*ny+dz*nz));
      positions[i]=dx*r;positions[i+1]=dy*r;positions[i+2]=dz*r;
      keys.push([dx,dy,dz].map(n=>Math.round(n*1000)).join(','));
    }
    B.VertexData.ComputeNormals(positions,indices,normals);
    for(let i=0;i<keys.length;i++){const sum=smooth.get(keys[i])??[0,0,0];sum[0]+=normals[3*i];sum[1]+=normals[3*i+1];sum[2]+=normals[3*i+2];smooth.set(keys[i],sum);}
    for(let i=0;i<keys.length;i++){const [a,b,c]=smooth.get(keys[i]),l=Math.hypot(a,b,c)||1;normals[3*i]=a/l;normals[3*i+1]=b/l;normals[3*i+2]=c/l;}
    core.updateVerticesData('position',positions);core.updateVerticesData('normal',normals);
    coreMaterial=createBeltRockMaterial(scene);coreMaterial.name='debris core';coreMaterial.diffuseColor=B.Color3.FromHexString('#5c4c44');materials.push(coreMaterial);
    for(const texture of [coreMaterial.diffuseTexture,coreMaterial.bumpTexture]){texture.uScale=3;texture.vScale=2;}
    coreMaterial.emissiveColor=B.Color3.Black();coreMaterial.emissiveTexture=magmaTexture();
    core.material=coreMaterial;core.isPickable=false;core.position.copyFrom(centre);core.setEnabled(false);meshes.push(core);
  }
  // Glowing cell edges (cracks between crust plates) over a faint molten glow, wrapped in longitude so the seam does not show.
  function magmaTexture(){
    const W=512,H=256,texture=new B.DynamicTexture('debris magma',{width:W,height:H},scene,true),ctx=texture.getContext(),image=ctx.createImageData(W,H),random=seeded(31337),points=[];
    for(let i=0;i<64;i++)points.push([random()*W,random()*H]);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let d1=1e9,d2=1e9;
      for(const [px,py] of points){
        let dx=Math.abs(x-px);if(dx>W/2)dx=W-dx;const d=Math.hypot(dx*(1+.35*Math.abs(y/H-.5)*2),y-py);
        if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;
      }
      const edge=clamp(1-(d2-d1)/13),heat=edge*edge*(.55+.45*Math.sin(x*.07+y*.11)*Math.sin(y*.05-x*.03))+.03,at=(y*W+x)*4;
      image.data[at]=255*Math.min(1,heat*1.35+.04);image.data[at+1]=255*Math.min(1,heat*heat*1.25);image.data[at+2]=255*Math.min(1,heat*heat*heat*.8);image.data[at+3]=255;
    }
    ctx.putImageData(image,0,0);texture.update();textures.push(texture);return texture;
  }
  function impactDirection(from){
    const toward=from?new B.Vector3(from[0],from[1],from[2]).subtract(centre):new B.Vector3(.3,.9,-.3);
    return toward.lengthSquared()>1?toward.normalize():new B.Vector3(0,1,0);
  }
  function setBeam(from,impact,width,intensity,age=0,reduced=false){
    const top=centre.add(impact.scale(radius*1.002)),start=from?new B.Vector3(from[0],from[1],from[2]):centre.add(impact.scale(radius*3.4)),length=B.Vector3.Distance(start,top);
    if(!(length>1)){hideBeam();return;}
    beam.position.copyFrom(start.add(top).scale(.5));beam.scaling.set(width,width,length);beam.lookAt(top);
    beam.visibility=clamp(intensity);beam.setEnabled(intensity>.01);
    beamAura.position.copyFrom(beam.position);beamAura.rotation.copyFrom(beam.rotation);beamAura.scaling.set(width*3,width*3,length);beamAura.visibility=clamp(intensity);beamAura.setEnabled(intensity>.01);
    muzzle.position.copyFrom(start);muzzle.scaling.setAll(width*4.5);muzzle.visibility=clamp(intensity);muzzle.setEnabled(intensity>.01);
    const axis=top.subtract(start);
    beamParticles.forEach((particle,i)=>{
      const t=((i/beamParticles.length)+(reduced?0:age*.12))%1;
      particle.position.copyFrom(start.add(axis.scale(t)));
      particle.scaling.setAll(width*(1.3+(i%3)*.45));particle.visibility=clamp(intensity)*(reduced?.35:.7);particle.setEnabled(intensity>.01);
    });
  }
  function hideBeam(){beam.setEnabled(false);beamAura.setEnabled(false);muzzle.setEnabled(false);for(const particle of beamParticles)particle.setEnabled(false);}
  function flash(level,reduced){
    if(!flashElement)return;
    flashElement.style.opacity=String(Math.round(clamp(level)*(reduced?.4:1)*100)/100);
  }
  // The camera in the debris root's frame (falls back to far away when there is no camera).
  function cameraOffset(){
    const camera=scene.activeCamera;
    if(!camera){tmpCamera.set(radius*40,0,0);return tmpCamera;}
    debrisRoot.computeWorldMatrix(true);debrisRoot.getWorldMatrix().invertToRef(tmpInverse);
    B.Vector3.TransformCoordinatesToRef(camera.position,tmpInverse,tmpCamera);return tmpCamera;
  }
  // Fill the near and far buffers of every variant for shell progress p, splitting the chunks by distance to the camera.
  function layout(p){
    const grown=ease(clamp(p)),camera=cameraOffset();
    nearFlags(chunks,grown,radius,camera,flags);
    for(const entry of variantMeshes)entry.count=0;
    let hotCount=0;
    chunks.forEach((chunk,i)=>{
      const distance=chunkDistance(chunk,grown,radius);
      tmpPosition.set(chunk.dx*distance,chunk.dy*distance,chunk.dz*distance);tmpScale.setAll(chunkScale(chunk,grown));
      B.Quaternion.RotationYawPitchRollToRef(chunk.spin*(1+grown),chunk.spin*.6,chunk.spin*.3,tmpRotation);
      B.Matrix.ComposeToRef(tmpScale,tmpRotation,tmpPosition,tmpMatrix);
      if(chunk.hot){tmpMatrix.copyToArray(hotData,hotCount*16);hotCount++;return;}
      const entry=variantMeshes[chunk.variant*2+flags[i]];tmpMatrix.copyToArray(entry.data,entry.count*16);entry.count++;
    });
    for(const entry of variantMeshes){entry.mesh.thinInstanceCount=entry.count;entry.mesh.thinInstanceBufferUpdated('matrix');entry.mesh.setEnabled(entry.count>0);}
    hot.thinInstanceCount=hotCount;hot.thinInstanceBufferUpdated('matrix');hot.setEnabled(hotCount>0);
    lastBuiltP=p;lastPartition={x:camera.x,y:camera.y,z:camera.z,at:lastSeconds};
  }
  function shell(p){
    const grown=ease(clamp(p));shellP=p;
    if(lastBuiltP<0||Math.abs(p-lastBuiltP)>.004||p>=1&&lastBuiltP<1)layout(p);
    const cool=clamp(p*1.4),pulse=reducedMotion?1:1+.1*Math.sin(lastSeconds*2.3);
    hotMaterial.emissiveColor=B.Color3.Lerp(B.Color3.FromHexString('#ff6a20'),B.Color3.FromHexString('#3a1204'),clamp(p*1.2)).scale(pulse);
    coreMaterial.emissiveTexture.level=(2.4-1.3*cool)*pulse;// white-hot to deep orange: the texture centre clips to white while it is bright
    core.scaling.setAll(radius*(.38*(1-.45*grown)));core.rotation.y=lastSeconds*.05;core.setEnabled(true);
    // Bright and wide for the first third, then it shrinks to a glow round the remnant: a pilot inside the debris field must not sit in an orange wash.
    const settle=ease(clamp((p-.35)/.65));
    halo.scaling.setAll(radius*((1.4+1.3*grown)*(1-settle)+.75*settle));halo.visibility=.85*(1-.6*settle);
    halo.setEnabled(true);
  }
  function showGlobe(on){planet.isVisible=on;atmosphere.isVisible=on;}
  function hideShell(){
    if(!built)return;
    shellP=null;lastBuiltP=-1;lastPartition=null;
    for(const entry of variantMeshes)entry.mesh.setEnabled(false);
    hot.setEnabled(false);core.setEnabled(false);halo.setEnabled(false);
  }
  // The shock ring at the break: grows to about 2.5 radii and fades over RING_SECONDS.
  function shockRing(since){
    const t=since/RING_SECONDS;
    if(t<0||t>=1){ring.setEnabled(false);return;}
    ring.scaling.setAll(radius*(.4+2.1*(1-(1-t)*(1-t))));ring.position.copyFrom(centre);ring.visibility=.9*Math.pow(1-t,1.5);ring.setEnabled(true);
  }
  // HUD alert: count-down text, and a ring on the planet when it is on screen or an arrow at the screen edge pointing to it.
  const MARKER={
    ring:{width:'76px',height:'76px',margin:'-38px 0 0 -38px',border:'2px solid #ffb060',borderRadius:'50%',boxShadow:'0 0 14px #ff6a20',borderTop:'2px solid #ffb060',borderBottom:'2px solid #ffb060',borderLeft:'2px solid #ffb060',borderRight:'2px solid #ffb060'},
    arrow:{width:'0',height:'0',margin:'-14px 0 0 -14px',border:'0',borderRadius:'0',boxShadow:'none',borderTop:'14px solid transparent',borderBottom:'14px solid transparent',borderLeft:'28px solid #ffb060',borderRight:'0'},
  };
  function updateAlert(seconds){
    if(!alertElement)return;
    if(!alertLive){alertElement.style.display='none';markerElement.style.display='none';return;}
    alertElement.style.display='block';alertElement.style.opacity=reducedMotion?'1':String(.8+.2*Math.sin(seconds*6));
    const camera=scene.activeCamera,canvas=scene.getEngine().getRenderingCanvas();
    if(!camera||!canvas){markerElement.style.display='none';return;}
    const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height,v=B.Vector3.TransformCoordinates(centre,camera.getViewMatrix()),t=Math.tan(camera.fov/2);
    const ndcx=v.x/(v.z*t*(w/h)),ndcy=v.y/(v.z*t);
    let mode,x,y,angle=0;
    if(v.z>1&&Math.abs(ndcx)<.92&&Math.abs(ndcy)<.92){mode='ring';x=(ndcx+1)/2*w;y=(1-ndcy)/2*h;}
    else{
      mode='arrow';let dx=v.x,dy=-v.y;const l=Math.hypot(dx,dy);if(l<1e-6){dx=0;dy=1;}else{dx/=l;dy/=l;}
      const k=Math.min((w/2-70)/Math.max(1e-6,Math.abs(dx)),(h/2-70)/Math.max(1e-6,Math.abs(dy)));x=w/2+dx*k;y=h/2+dy*k;angle=Math.atan2(dy,dx);
    }
    if(mode!==markerMode){Object.assign(markerElement.style,MARKER[mode]);markerMode=mode;}
    markerElement.style.transform='translate('+Math.round(rect.left+x)+'px,'+Math.round(rect.top+y)+'px) rotate('+angle+'rad)';
    markerElement.style.opacity=alertElement.style.opacity;markerElement.style.display='block';
  }
  function setAlert(text){
    alertLive=!!text;
    if(alertElement&&text&&text!==alertText){alertElement.textContent=text;alertText=text;}
  }
  function hideEffects(){if(!built)return;hideBeam();for(const crack of cracks){crack.setEnabled(false);crack.visibility=0;}for(const spark of pool)spark.disc.setEnabled(false);ring.setEnabled(false);setAlert(null);flash(0);}
  function nightPoint(random){
    const sun=sunDirection().normalize();// the direction the light travels: the night side faces along it
    for(let tries=0;tries<12;tries++){
      const u=random()*2-1,theta=random()*Math.PI*2,s=Math.sqrt(1-u*u),d=new B.Vector3(s*Math.cos(theta),u,s*Math.sin(theta));
      if(B.Vector3.Dot(d,sun)>.25)return d;
    }
    return sun;
  }
  let lastNightFlash=-9;
  function bombard(strike,age,now,reduced){
    const p=impactDirection(strike.from);
    const charge=clamp(age/Math.max(1,strike.charge));
    setBeam(strike.from,p,radius*.004*(.3+charge),age<strike.charge?.2+.5*charge:.0);
    setAlert(age<strike.charge?'PLANET BOMBARDMENT · '+(strike.name??'planet')+' · '+Math.max(0,Math.ceil(strike.charge-age))+' s':null);
    if(age<strike.charge)return;
    const interval=reduced?1.3:.45;
    if(now-lastNightFlash>=interval){
      lastNightFlash=now;const random=seeded(Math.floor(now*100)+7),spark=pool.reduce((a,b)=>a.born<b.born?a:b);
      const d=strike.city?fires.pointNear(strike.city,random):nightPoint(random);spark.disc.position.copyFrom(centre.add(d.scale(radius*1.004)));spark.born=now;spark.size=radius*(.05+random()*.07)*(strike.city?.35:1);spark.disc.setEnabled(true);
    }
  }
  function tickSparks(now){
    for(const spark of pool){
      const t=(now-spark.born)/spark.life;
      if(t<0||t>=1){spark.disc.setEnabled(false);continue;}
      spark.disc.scaling.setAll(spark.size*(.4+t));spark.disc.visibility=(1-t)*(1-t);spark.disc.setEnabled(true);
    }
  }
  function shatter(strike,age,reduced,mark){
    const C=strike.charge,impact=crackImpact;
    if(age<C+BEAM_FULL){
      showGlobe(true);hideShell();ring.setEnabled(false);
      setAlert(strike.kind==='shatter'?'PLANET STRIKE · '+(strike.name??'planet')+' · '+Math.max(0,Math.ceil(C+BEAM_FULL-age))+' s':null);
      const charge=age<C?ease(clamp(age/Math.max(1,C))):1;
      setBeam(strike.from,impact,radius*(age<C?.01+.018*charge:.045),age<C?.35+.55*charge:1,age,reduced);
      cracks.forEach((crack,stage)=>{const start=C+[0,1.4,2.7][stage],level=ease(clamp((age-start)/1.6));crack.visibility=level;crack.setEnabled(level>.01);});
      flash(0,reduced);
      return;
    }
    // The strike: one flash, the globe is gone, the shell expands.
    const since=age-C-BEAM_FULL;
    showGlobe(false);hideBeam();for(const crack of cracks)crack.setEnabled(false);setAlert(null);
    shell(since/SHELL_SECONDS);shockRing(since);
    if(!mark.shook&&since<1.5){mark.shook=true;onShake?.(.6);}// once, and only when the pilot watches the break, not when they join long after it
    const level=reduced?ease(clamp(since/1.6))*(1-ease(clamp((since-1.6)/2.4))):Math.max(0,1-since/1.4);
    flash(level,reduced);
  }
  return {
    sync(state,seconds,reduced=false){
      lastSeconds=seconds;reducedMotion=reduced;
      const realspace=!state.hyper && !state.combatSpace;
      const rows=realspace?state.bodyStrikes??[]:[];
      ground.sync(realspace?state.impacts:[],seconds,reduced);
      const strikes=rows.filter(strike=>!['glass','burning'].includes(strike.kind)),shattered=realspace && state.bodyShattered;
      glass.sync(rows,seconds,reduced);fires.sync(rows.find(strike=>['bombard','burning'].includes(strike.kind)&&strike.city&&strike.age>=strike.charge)?.city??null,seconds,reduced);
      if(!strikes.length&&!shattered){
        if(built){showGlobe(true);hideShell();hideEffects();updateAlert(seconds);}
        else{planet.isVisible=true;atmosphere.isVisible=true;}
        seen.clear();return;
      }
      build(strikes[0]?.from);
      const live=new Set();let drawn=false;
      for(const strike of strikes){
        live.add(strike.id);
        let mark=seen.get(strike.id);
        if(!mark||mark.age!==strike.age){mark={age:strike.age,at:seconds,shook:mark?.shook};seen.set(strike.id,mark);}
        const age=strike.age+Math.min(.35,seconds-mark.at);
        if(strike.kind==='shatter'){shatter({...strike,from:strikeMuzzle(strike.from,state.traffic,body,planetKillerFocus[2])},age,reduced,mark);drawn=true;}
        else{showGlobe(true);bombard(strike,age,seconds,reduced);drawn=true;}
      }
      for(const id of [...seen.keys()])if(!live.has(id))seen.delete(id);
      if(!drawn&&shattered){showGlobe(false);hideBeam();for(const crack of cracks)crack.setEnabled(false);shell(1);ring.setEnabled(false);setAlert(null);flash(0,reduced);}
      else if(!strikes.some(strike=>strike.kind==='bombard'))for(const spark of pool)spark.disc.setEnabled(false);
      tickSparks(seconds);
      if(debrisRoot&&shellP!==null)debrisRoot.rotation.y=seconds*.012;
    },
    // Every frame, after the camera is placed: re-split the debris by camera distance (only when it moved or time passed) and place the alert marker.
    frame(seconds){
      if(!built)return;
      lastSeconds=seconds;
      if(shellP!==null&&needsRepartition(lastPartition,cameraOffset(),seconds))layout(shellP);
      updateAlert(seconds);
    },
    state:()=>({globeVisible:planet.isVisible,built,chunks:built?CHUNKS+HOT_CHUNKS:0,meshesEnabled:meshes.filter(mesh=>mesh.isEnabled()).length,alert:alertLive?alertText:''}),
    dispose(){
      glass.dispose();fires.dispose();ground.dispose();
      planet.isVisible=true;atmosphere.isVisible=true;
      for(const mesh of meshes)mesh.dispose(false,true);debrisRoot?.dispose();
      for(const mat of materials)mat.dispose(false,true);for(const texture of textures)texture.dispose();
      flashElement?.remove();alertElement?.remove();markerElement?.remove();flashElement=alertElement=markerElement=null;
      meshes.length=0;materials.length=0;textures.length=0;chunks.length=0;variantMeshes.length=0;pool=[];built=false;shellP=null;lastBuiltP=-1;lastPartition=null;alertLive=false;alertText='';markerMode='';
    },
  };
}
