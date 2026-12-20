import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {fleetMaterial} from './fleet-paint.js';
import {planetKillerClaws,planetKillerControl,planetKillerEmitters,planetKillerFingers,planetKillerHub,
  planetKillerScale as S,planetKillerSpines,planetKillerThroat} from '../../packages/sim/shadow-planet-killer.mjs';

// Shadow planet-killer: NPC-only story hull, about 2.7 km across. Every part is original procedural
// geometry in the Shadow finishes the battlecrab uses (reticulated black membrane, veined carapace, violet emitters).
// Pieces are merged by finish, so the whole ship costs four draw calls; pods and drills drop out beyond 12 km.
const v=a=>new Vector3(a[0],a[1],a[2]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const norm=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Keep the reticulation, hub detail and pod launch offsets proportional to the original hull.
const detailScale=S/1.5,TILE=34*24*detailScale;

function geometry(scene,label,p,ix,uv){
  const data=new VertexData();data.positions=p;data.indices=ix;data.uvs=uv;data.normals=[];
  VertexData.ComputeNormals(p,ix,data.normals);
  const mesh=new Mesh(label,scene);data.applyToMesh(mesh);return mesh;
}
// Sweep round rings along a path of [x,y,z,radius] with parallel-transported frames.
function tube(scene,label,path,faces=12){
  const p=[],uv=[],ix=[];
  const girth=2*Math.PI*path.reduce((n,row)=>n+row[3],0)/path.length,around=Math.max(1,Math.round(girth/TILE*2))/2;
  let normal=null,length=0;
  for(let i=0;i<path.length;i++){
    const here=path[i],before=path[Math.max(0,i-1)],after=path[Math.min(path.length-1,i+1)];
    const t=norm(sub(after,before));
    if(!normal){const seed=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];normal=norm(cross(cross(t,seed),t));}
    else{const d=dot(normal,t);normal=norm(normal.map((x,k)=>x-d*t[k]));}
    const binormal=cross(t,normal);
    if(i)length+=Math.hypot(...sub(here,before));
    for(let k=0;k<=faces;k++){
      const a=k/faces*Math.PI*2,c=Math.cos(a)*here[3],s=Math.sin(a)*here[3];
      p.push(here[0]+c*normal[0]+s*binormal[0],here[1]+c*normal[1]+s*binormal[1],here[2]+c*normal[2]+s*binormal[2]);
      uv.push(k/faces*around,length/TILE);
      if(i&&k){const j=i*(faces+1)+k;ix.push(j-faces-2,j-1,j,j-faces-2,j,j-faces-1);}
    }
  }
  return geometry(scene,label,p,ix,uv);
}
// The hub loft: rings about Z with a slow, mirror-symmetric organic swell; the mouth rows stay round.
function hub(scene){
  const faces=48,p=[],uv=[],ix=[];
  const rows=[[planetKillerHub[0][0]-6*detailScale,detailScale,detailScale],...planetKillerHub];
  let profile=0;
  rows.forEach(([z,w,h],i)=>{
    const phase=z/detailScale;
    // V runs along the profile's arc length, so the cells stay even down into the mouth.
    if(i)profile+=Math.hypot(z-rows[i-1][0],w-rows[i-1][1]);
    for(let k=0;k<=faces;k++){
      const a=k/faces*Math.PI*2,fromDorsal=a-Math.PI/2;
      // Low mirror-symmetric harmonics give a lumpy, muscular body rather than a turned spheroid.
      const swell=i>10?1:1+.07*Math.cos(3*fromDorsal+phase*.002)+.05*Math.cos(5*fromDorsal-phase*.003)+.03*Math.cos(9*fromDorsal-phase*.005);
      p.push(Math.cos(a)*w*swell,Math.sin(a)*h*swell,z);uv.push(k/faces*Math.round(2*Math.PI*380*S/TILE),profile/TILE);
      if(i&&k){const j=i*(faces+1)+k;ix.push(j-faces-2,j-1,j,j-faces-2,j,j-faces-1);}
    }
  });
  return geometry(scene,'planet-killer hub',p,ix,uv);
}
function sphereUv(mesh,size){
  // Rescale a built-in sphere's UVs so its membrane cells match the tubes'.
  const uv=mesh.getVerticesData('uv'),k=Math.max(1,Math.round(Math.PI*size/TILE));
  for(let i=0;i<uv.length;i++)uv[i]*=k;mesh.setVerticesData('uv',uv);return mesh;
}
// Orient a mesh whose own +Y axis should point along `axis`.
function alignY(mesh,axis){
  const from=Vector3.Up(),to=v(norm(axis)),c=Vector3.Cross(from,to),d=Vector3.Dot(from,to);
  mesh.rotationQuaternion=c.length()<1e-6?(d>0?Quaternion.Identity():Quaternion.RotationAxis(Vector3.Right(),Math.PI)):
    Quaternion.RotationAxis(c.normalize(),Math.acos(Math.max(-1,Math.min(1,d))));
}
// The forward face of a spine: world forward with the spine direction taken out.
const forwardFace=dir=>{const d=dir[2];return norm([-d*dir[0],-d*dir[1],1-d*dir[2]]);};
const POD=[[0,.5],[.12,.9],[.4,1],[.7,.78],[.88,.38],[1,0]],podLength=40*S,podRadius=7*S;

export function planetKillerPods(){
  const pods=[];
  for(const spine of planetKillerSpines)for(const pod of spine.pods){
    const n=forwardFace(pod.dir),b=norm(cross(pod.dir,n));
    for(const s of [-1,1])pods.push({base:pod.at.map((x,k)=>x+n[k]*pod.rod*.55+b[k]*s*pod.rod*.95),axis:n});
  }
  return pods;
}

// The battlecrab's finishes with a stronger violet sheen: the canon Death Cloud reads as black glass catching purple.
const finishCache=new WeakMap();
function finishes(scene){
  if(finishCache.has(scene))return finishCache.get(scene);
  // New materials sharing the fleet textures (cloning would copy the dynamic textures, which never upload).
  const derive=(role,label,diffuse,specular,power,emissive)=>{
    const source=fleetMaterial(scene,'shadow',role),m=new StandardMaterial('planet-killer '+label,scene);
    m.diffuseTexture=source.diffuseTexture;m.specularTexture=source.specularTexture;
    m.diffuseColor=Color3.FromHexString(diffuse);m.specularColor=Color3.FromHexString(specular);m.specularPower=power;
    m.emissiveColor=Color3.FromHexString(emissive);return m;
  };
  const membrane=derive('membrane','membrane','#ffffff','#6c5c96',20,'#07050c');
  const carapace=derive('carapace','carapace','#24222e','#8a7aa8',30,'#060409');
  const emitter=new StandardMaterial('planet-killer beam emitter',scene);
  emitter.diffuseColor=Color3.Black();emitter.emissiveColor=Color3.FromHexString('#c99aff');emitter.disableLighting=true;
  // A soft violet halo around each emitter, as in the canon frame where the beam ports flare.
  const halo=new StandardMaterial('planet-killer emitter halo',scene);
  halo.diffuseColor=Color3.Black();halo.emissiveColor=Color3.FromHexString('#8a3cff');halo.disableLighting=true;
  halo.alpha=.24;halo.alphaMode=1;halo.backFaceCulling=false;
  const darkness=new StandardMaterial('planet-killer throat',scene);
  darkness.diffuseColor=Color3.Black();darkness.specularColor=Color3.Black();darkness.emissiveColor=Color3.FromHexString('#030106');darkness.disableLighting=true;
  const result={membrane,carapace,emitter,halo,void:darkness};finishCache.set(scene,result);return result;
}

export function createShadowPlanetKiller(scene,name='Shadow planet-killer'){
  const root=new TransformNode(name,scene),parts=new Map();
  const add=(mesh,role)=>{mesh.isPickable=false;const list=parts.get(role)??[];list.push(mesh);parts.set(role,list);return mesh;};
  add(hub(scene),'membrane');
  const [throatZ,throatW,throatH]=planetKillerThroat;
  const throat=MeshBuilder.CreateDisc('mouth throat',{radius:1,tessellation:32,sideOrientation:Mesh.DOUBLESIDE},scene);
  throat.scaling.set(throatW*1.02,throatH*1.02,1);throat.position.z=throatZ-2*detailScale;add(throat,'void');
  // Swollen lobes on the after face, between the spine roots.
  // Broad, low swellings sunk deep into the after face (canon: the smooth bulbous masses behind the struts).
  for(const [deg,lift] of [[0,1],[120,.9],[-120,.9]]){
    const a=deg*Math.PI/180,size=330*S*lift;
    const lobe=sphereUv(MeshBuilder.CreateSphere('aft lobe',{segments:16,diameterX:size,diameterY:size*.8,diameterZ:250*S},scene),size);
    lobe.position.set(Math.sin(a)*120*S,Math.cos(a)*110*S,-215*S);add(lobe,'membrane');
  }
  for(const spine of planetKillerSpines){
    add(tube(scene,'lattice spine '+spine.id,spine.path,14),'membrane');
    for(const junction of spine.junctions){
      const n=forwardFace(junction.dir),b=norm(cross(junction.dir,n)),r=junction.rod*(junction.major?1.3:.9);
      // A thick, flattened ring with a small eye, swollen where the strut enters and leaves it.
      const ring=MeshBuilder.CreateTorus('lattice junction',{diameter:r*5,thickness:r*2.9,tessellation:24},scene);
      // Canon (A Call to Arms scan): the node body is oblong along the strut, its eye facing forward.
      ring.position=v(junction.at);alignY(ring,n);ring.scaling.y=.62;ring.bakeCurrentTransformIntoVertices();
      const along=Matrix.Identity(),k=.38,d=junction.dir,c=junction.at;
      // Stretch by 1+k along the strut direction about the node centre.
      along.setRowFromFloats(0,1+k*d[0]*d[0],k*d[0]*d[1],k*d[0]*d[2],0);along.setRowFromFloats(1,k*d[1]*d[0],1+k*d[1]*d[1],k*d[1]*d[2],0);
      along.setRowFromFloats(2,k*d[2]*d[0],k*d[2]*d[1],1+k*d[2]*d[2],0);
      along.setRowFromFloats(3,-k*d[0]*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]),-k*d[1]*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]),-k*d[2]*(d[0]*c[0]+d[1]*c[1]+d[2]*c[2]),1);
      ring.bakeTransformIntoVertices(along);add(sphereUv(ring,r*8),'membrane');
      for(const s of [-1,1]){
        const knot=MeshBuilder.CreateSphere('junction knot',{segments:10,diameterX:r*2.3,diameterY:r*3.2,diameterZ:r*2.3},scene);
        knot.position=v(junction.at.map((x,k)=>x+junction.dir[k]*s*r*2.6));alignY(knot,junction.dir);add(knot,'membrane');
      }
      if(!junction.major)continue;
      // Two segmented drill missiles hang off the node body, beside its eye, splayed a little outward.
      for(const s of [-1,1]){
        const start=junction.at.map((x,k)=>x+b[k]*s*r*2.6+n[k]*r*.6),aim=norm(n.map((x,k)=>x+b[k]*s*.42));
        const len=r*7.5,rings=[[0,1.05],[.12,1.1],[.2,.82],[.32,.92],[.42,.7],[.55,.74],[.66,.52],[.78,.5],[.9,.22],[1,.02]];
        add(tube(scene,'drill missile',rings.map(([f,w])=>[...start.map((x,k)=>x+aim[k]*len*f),w*r*.62]),8),'carapace');
      }
    }
  }
  for(const claw of planetKillerClaws)add(tube(scene,'hub claw',claw,12),'membrane');
  // The control junction: a swollen node on the dorsal spine with five beam fingers curling forward.
  const c=planetKillerControl;
  const node=MeshBuilder.CreateSphere('control junction',{segments:18,diameterX:c.radius*2.6,diameterY:c.radius*1.8,diameterZ:c.radius*2.2},scene);
  node.position=v(c.at);add(sphereUv(node,c.radius*2.6),'membrane');
  for(const finger of planetKillerFingers)add(tube(scene,'beam finger',[[...c.at,c.radius*.55],...finger],10),'membrane');
  for(const tip of planetKillerEmitters){
    const emitter=MeshBuilder.CreateSphere('beam emitter',{segments:10,diameter:17*S},scene);emitter.position=v(tip);add(emitter,'emitter');
    const halo=MeshBuilder.CreateSphere('beam emitter halo',{segments:8,diameter:30*S},scene);halo.position=v(tip);add(halo,'halo');
  }
  // Bomb pods: paired spindles on the forward face of every strut.
  for(const pod of planetKillerPods())
    add(tube(scene,'missile pod',POD.map(([f,w])=>[...pod.base.map((x,k)=>x+pod.axis[k]*podLength*f),w*podRadius]),7),'carapace');
  const materials=finishes(scene);
  for(const [role,list] of parts){
    const mesh=Mesh.MergeMeshes(list,true,true);mesh.name=name+' '+role;mesh.material=materials[role];mesh.parent=root;mesh.isPickable=true;
    if(role==='carapace')mesh.addLODLevel(12000,null);
  }
  root.metadata={driveSockets:[],maneuverBanks:[],brakeSockets:[]};
  return root;
}

// A visual bomb swarm: a cloud of small dark pods leaves the forward face and converges on a world ahead.
// One thin-instanced mesh, parented to the hull. start() animates it from the render loop, seek(seconds) poses it.
export function releaseBombSwarm(scene,hull,{count=420,seconds=16,reach=8000}={}){
  const sources=planetKillerPods();
  const pod=tube(scene,'bomb swarm pod',POD.map(([f,w])=>[0,0,f*podLength-podLength/2,w*podRadius]),7);
  pod.material=finishes(scene).carapace;pod.parent=hull;pod.isPickable=false;pod.alwaysSelectAsActiveMesh=true;
  let seed=2261;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const bombs=Array.from({length:count},(_,i)=>({base:sources[i%sources.length].base,delay:random()*seconds*.35,
    speed:.75+random()*.5,spread:[(random()-.5)*.9,(random()-.5)*.9],wobble:random()*Math.PI*2}));
  const buffer=new Float32Array(count*16),m=new Matrix(),q=new Quaternion(),s=new Vector3(),t=new Vector3();
  function seek(time){
    bombs.forEach((bomb,i)=>{
      const age=Math.max(0,time-bomb.delay),f=Math.min(1,age/seconds)*bomb.speed,travel=reach*f*f;
      // Each bomb leaves its strut along the forward face, then the cloud draws together ahead of the hub.
      const converge=Math.min(1,travel/(reach*.7));
      t.set(bomb.base[0]*(1-converge*.55)+bomb.spread[0]*travel*.35+Math.sin(bomb.wobble+age)*9,
        bomb.base[1]*(1-converge*.55)+bomb.spread[1]*travel*.35+Math.cos(bomb.wobble+age)*9,bomb.base[2]+podLength/3+travel);
      s.setAll(age>0?1:0);Matrix.ComposeToRef(s,q,t,m);m.copyToArray(buffer,i*16);
    });
    pod.thinInstanceSetBuffer('matrix',buffer,16,false);
  }
  seek(0);
  let clock=0,observer=null;
  return {mesh:pod,seek,
    start(){clock=0;observer=scene.onBeforeRenderObservable.add(()=>{clock+=scene.getEngine().getDeltaTime()/1000;seek(clock);});},
    dispose(){if(observer)scene.onBeforeRenderObservable.remove(observer);pod.dispose();}};
}
