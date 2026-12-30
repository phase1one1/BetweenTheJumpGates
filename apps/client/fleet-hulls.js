import {buildSharlin} from './sharlin.js';
import {buildVorchan} from './vorchan.js';
import {buildGquan} from './gquan.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {fleetMaterial} from './fleet-paint.js';
import {createDagKar} from './dagkar.js';
import {createOcturion} from './octurion.js';
import {createOmega} from './omega.js';
import {createHyperion} from './hyperion.js';
import {createNova} from './nova.js';
import {createOlympus} from './olympus.js';
import {createGridSatellite} from './grid-satellite.js';
import {createTinashi} from './tinashi.js';
import {createArtemis} from './artemis.js';
import {createTLoth} from './tloth.js';
import {createThentus} from './thentus.js';
import {createMaximus} from './maximus.js';
import {createTorotha} from './torotha.js';
import {createCaravanFreighter} from './caravan-freighter.js';
import {createBulkFreighter} from './bulk-freighter.js';
import {createVorlonFighter,createVorlonTransport,createVorlonPlanetKiller} from './vorlon-ships.js';
import {createTechnomageShip} from './technomage-ship.js';
import {createSunHawk} from './sun-hawk.js';
import {cargoFreighterScale} from '../../packages/sim/caravan.mjs';
import {capitalScale} from '../../packages/sim/capital-hulls.mjs';
import {scaleHullGeometry} from './hull-scale.mjs';
import {battlecrabLimb} from './battlecrab-limb.js';
import {battlecrabCore,battlecrabLimbs,battlecrabMuzzle,shadowWreckBreaks,shadowWreckCore,shadowWreckLimbs} from '../../packages/sim/shadow-vessel.mjs';
import {createShadowPlanetKiller} from './shadow-planet-killer.js';
import {createShadowScout} from './shadow-scout.js';
import {createDarkShip} from './dark-ship.js';
import {createShadowFighter} from './shadow-fighter.js';
import {createThunderbolt} from './thunderbolt.js';
import {createSaltJackal} from './salt-jackal.js';
import {createCargoCrate} from './cargo-crate.js';
import {createGroundBuilding,createGroundHouse,createRescueRoof,createRoofLamp,createSignalMast} from './ground-structures.js';
import {createEarthforceOne} from './earthforce-one.js';
import {earthWreckBuilders} from './earth-wreck.js';
import {createGalleryScout} from './gallery-scout.js';
import {createGalleryBreacher} from './gallery-breacher.js';
import {createGalleryCarrier} from './gallery-carrier.js';

// Working cross sections are scaled into the combat simulation's meter envelope.
const designs={
  dagkar:['narn',48,12,96],
  octurion:['centauri',194,41,280],
  // Omega, Hyperion and Maximus have their own builders (omega.js, hyperion.js, maximus.js); their envelopes here are informational.
  omega:['earth',48,58,176],'omega-hybrid':['earth',48,58,176],hyperion:['earth',27,34,104],
  // Nova has its own builder (nova.js, game metres); not registered for play yet, the envelope here is informational.
  nova:['earth',45,65,264],
  // Olympus has its own builder (olympus.js, game metres); the envelope here is informational.
  olympus:['earth',37,22,65],
  // Earth defence-grid satellite has its own builder (grid-satellite.js, game metres); the envelope here is informational.
  'grid-satellite':['earth',118,76,88],
  // Thunderbolt and Shadow fighter have their own builders (thunderbolt.js, shadow-fighter.js); envelopes are informational.
  thunderbolt:['earth',20,6,17],'shadow-fighter':['shadow',9,4,15],
  // T'Loth has its own builder (tloth.js); its envelope here is informational.
  gquan:['narn',92,24,150],tloth:['narn',58,46,127],
  vorchan:['centauri',80,65,88],
  sharlin:['minbari',84,192,172],
  // Tinashi has its own builder (tinashi.js); its envelope here is informational.
  tinashi:['minbari',31,82,110],
  artemis:['earth',41,18,76],thentus:['narn',45,8,64],maximus:['centauri',104,30,70],
  // Torotha has its own builder (torotha.js); its envelope here is informational.
  torotha:['minbari',24,12,74],
  // Shadow scout has its own builder (shadow-scout.js); its envelope here is informational.
  'shadow-scout':['shadow',43,31,52],'dark-ship':['shadow',36,19,74],'shadow-vessel':['shadow',256,26,128],'shadow-wreck':['shadow',62,26,60],'salt-jackal':['jackal',16,8,24],
  // The bulk freighter has its own builder (bulk-freighter.js, canon Achilles type); its envelope here is informational.
  cargo:['cargo',34,24,66],'bulk-freighter':['cargo',50,24,139],
  // Own model builders (technomage-ship.js, sun-hawk.js); the envelope here is informational.
  technomage:['technomage',50,19,37],'sun-hawk':['drazi',78,33,96],
};
const ancientBuilders={'vorlon-fighter':createVorlonFighter,'vorlon-transport':createVorlonTransport,
  'vorlon-planet-killer':createVorlonPlanetKiller,'shadow-planet-killer':createShadowPlanetKiller,'earthforce-one':createEarthforceOne,'cargo-crate':createCargoCrate,'ground-building':createGroundBuilding,'ground-house':createGroundHouse,'rescue-roof':createRescueRoof,'roof-lamp':createRoofLamp,'signal-mast':createSignalMast,...earthWreckBuilders,
  'gallery-scout':createGalleryScout,'gallery-breacher':createGalleryBreacher,'gallery-carrier':createGalleryCarrier};
export const isFleetHull=id=>Object.hasOwn(designs,id)||Object.hasOwn(ancientBuilders,id);
const freightLoads=new WeakMap();

// A pod is an exterior representation of the manifest, never another cargo
// source. Only explicit empty/plundered state clears it; unknown traffic stays
// loaded rather than inventing a fictional partial manifest.
export function syncFreightLoad(root,ship){
  const loads=freightLoads.get(root);if(!loads)return;
  const stock=ship.cargoStock;
  const knownEmpty=Number.isFinite(stock)?stock===0:stock && typeof stock==='object'
    ? Object.values(stock).every(n=>Number.isFinite(n)&&n===0):false;
  const loaded=ship.boardingState!=='plundered' && !knownEmpty;
  for(const mesh of loads)mesh.setEnabled(loaded);
}

export function createFleetHull(scene,id,name=id){
  return scaleHullGeometry(buildFleetHull(scene,id,name),id);
}

function buildFleetHull(scene,id,name){
  if(id==='dagkar')return createDagKar(scene,name);
  if(id==='octurion')return createOcturion(scene,name);
  if(id==='omega'||id==='omega-hybrid')return createOmega(scene,name,id==='omega-hybrid');
  if(id==='hyperion')return createHyperion(scene,name);
  if(id==='nova')return createNova(scene,name);
  if(id==='olympus')return createOlympus(scene,name);
  if(id==='grid-satellite')return createGridSatellite(scene,name);
  if(id==='tinashi')return createTinashi(scene,name);
  if(id==='artemis')return createArtemis(scene,name);
  if(id==='tloth')return createTLoth(scene,name);
  if(id==='thentus')return createThentus(scene,name);
  if(id==='maximus')return createMaximus(scene,name);
  if(id==='torotha')return createTorotha(scene,name);
  if(id==='bulk-freighter'){
    const root=createBulkFreighter(scene,name);
    freightLoads.set(root,root.metadata.freightMeshes);
    return root;
  }
  if(Object.hasOwn(ancientBuilders,id))return ancientBuilders[id](scene,name);
  if(id==='technomage')return createTechnomageShip(scene,name);
  if(id==='sun-hawk')return createSunHawk(scene,name);
  if(id==='shadow-scout')return createShadowScout(scene,name);
  if(id==='dark-ship')return createDarkShip(scene,name);
  if(id==='thunderbolt')return createThunderbolt(scene,name);
  if(id==='shadow-fighter')return createShadowFighter(scene,name);
  // The Salt Jackal corsair has its own builder (salt-jackal.js, 2026-12-04); its containers are freight meshes.
  if(id==='salt-jackal'){const root=createSaltJackal(scene,name);freightLoads.set(root,root.metadata.freightMeshes);return root;}
  // NPC cargo freighters fly the Caravan spine freighter model at the 64 m traffic envelope (2026-11-27).
  if(id==='cargo'){
    const root=createCaravanFreighter(scene,name,{scale:cargoFreighterScale});
    freightLoads.set(root,root.metadata.freightMeshes);
    return root;
  }
  const [group,baseWidth,baseHeight,baseLength]=designs[id],factor=capitalScale(id);
  const width=baseWidth*factor,height=baseHeight*factor,length=baseLength*factor;
  const root=new TransformNode(name,scene), parts=[], drives=[], banks=[], brakes=[];
  const symmetric=[-1,1];
  const metal=role=>fleetMaterial(scene,group,role);
  let freight=false;
  function part(mesh,role){
    mesh.material=metal(role);mesh.isPickable=false;
    mesh.metadata={freight};parts.push(mesh);return mesh;
  }
  // A cross section is [distance, half-width, half-height, vertical offset, lateral offset].
  // Wing stations run outboard and use half-width for the fore-aft chord.
  function skin(label,sections,role='armor',axis='z',side=1,faces=8) {
    const data=new VertexData(),p=[],uv=[],ix=[];
    function point(row,k){
      const [d,w,h,y=0,x=0]=row,a=(k%faces)*Math.PI*2/faces;
      const u=x+Math.cos(a)*w,v=y+Math.sin(a)*h;
      if(axis==='x')return [side*d,v,u];
      if(axis==='y')return [v,side*d,u];
      return [u,v,d];
    }
    for(let i=0;i<sections.length;i++)for(let k=0;k<=faces;k++){
      p.push(...point(sections[i],k));uv.push(k/faces*2,(sections[i][0]-sections[0][0])/32);
      if(i && k){const j=i*(faces+1)+k;ix.push(j-faces-2,j-1,j,j-faces-2,j,j-faces-1);}
    }
    for(const i of [0,sections.length-1])for(let k=1;k<faces-1;k++){
      const j=i*(faces+1);
      if(i)ix.push(j,j+k+1,j+k);else ix.push(j,j+k,j+k+1);
    }
    if((axis==='x'&&side===1)||(axis==='y'&&side===-1))ix.reverse();
    data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(label,scene);data.applyToMesh(mesh);
    return part(mesh,role);
  }
  function pod(label,x,y,z,w,h,l,role='armor'){
    return skin(label,[[-.5,.48],[-.43,.85],[-.25,1],[.19,.94],[.38,.68],[.5,.12]]
      .map(([d,s])=>[z+d*l,w*s/2,h*s/2,y,x]),role);
  }
  function block(label,x,y,z,w,h,d,role='structure'){
    const mesh=MeshBuilder.CreateBox(label,{width:w,height:h,depth:d},scene);
    mesh.position.set(x,y,z);return part(mesh,role);
  }
  function drive(x,y,z,r){
    skin('flared drive bell',[[z,r,r,y,x],[z+1.6,r*1.08,r*1.08,y,x],[z+5,r*.82,r*.82,y,x]],'structure','z',1,12);
    skin('ion aperture',[[z-.08,r*.77,r*.77,y,x],[z+.04,r*.77,r*.77,y,x]],'glow','z',1,12);
    drives.push([x,y,z-.1,r*1.5]);
  }
  function rail(x,y,z,l){
    pod('forward outrigger',x,y,z,2.3,2.1,l,'structure');
    pod('emitter sleeve',x,y,z+l*.24,1.5,1.4,l*.45,'trim');
  }
  function portBanks(x,y,z){
    for(const s of symmetric)banks.push([s*x,y,z,1]);
  }
  if(id==='gquan'){
    buildGquan(scene,{skin,block,drive,portBanks});
  }else if(id==='vorchan'){
    buildVorchan(scene,{skin,pod,block,drive,portBanks});
  }else if(id==='sharlin'){
    buildSharlin(scene,{skin,pod,drive,portBanks});
  }else if(id==='shadow-vessel'){
    skin('living central carapace',battlecrabCore,'membrane','z',1,32);
    for(const side of symmetric){
      for(const stations of battlecrabLimbs)part(battlecrabLimb(scene,stations,side),'membrane');
      skin('paired mantle lobe',[[4,1.2,.9,1,side*13],[7,4,4,1,side*14],[14,7,6,2,side*12],
        [24,8,7,5,side*13],[31,7,6,5,side*12],[37,3,3,3,side*10]],'membrane','z',1,24);
    }
    pod('axial slicer iris',...battlecrabMuzzle,2.3,1.7,1.2,'slicer');
  }else if(id==='shadow-wreck'){
    // The same living hull, torn: violet light at every break and in the seams that are closing over.
    skin('torn carapace',shadowWreckCore,'membrane','z',1,20);
    for(const stations of shadowWreckLimbs)part(battlecrabLimb(scene,stations,1),'membrane');
    for(const [x,w,h,y,z] of shadowWreckBreaks)pod('broken limb',x,y,z,w*1.5,h*1.5,w*1.1,'slicer');
    for(const [a,lift] of [[.35,1.01],[1.2,1.01],[2.1,1.01],[2.8,1.01],[4.3,1.01],[5.4,1.01]])skin('closing seam',shadowWreckCore.slice(1,-1).map(([z,w,h,y,x],i)=>{
      const turn=a+(i%2?.16:-.16);return [z,.55,.45,y+Math.sin(turn)*h*lift,x+Math.cos(turn)*w*lift];
    }),'slicer','z',1,6);
    const [z,w,h,y,x]=shadowWreckCore[0];pod('open wound',x,y,z-.2,w*1.7,h*1.7,1.4,'slicer');
  }
  // Seat each maneuver housing on the nearest stationary triangle. The nominal
  // bank positions choose a region without assuming a rectangular hull there.
  const shell=parts.map(mesh=>{
    const matrix=mesh.computeWorldMatrix(true),positions=mesh.getVerticesData('position'),vertices=[];
    for(let i=0;i<positions.length;i+=3)
      vertices.push(Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix));
    return {vertices,indices:mesh.getIndices()};
  });
  function attachHousing(socket) {
    const [x,y,z,d]=socket,requested=new Vector3(x,y,z);
    const nearest=Vector3.Zero(),candidate=Vector3.Zero();
    const sideProbe=id==='cargo'&&banks.includes(socket);
    const ray=sideProbe?new Ray(requested,new Vector3(-Math.sign(x),0,0)):null;
    let best=Infinity;
    for(const {vertices,indices} of shell)for(let i=0;i<indices.length;i+=3){
      const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
      let distance;
      if(ray){
        const hit=ray.intersectsTriangle(a,b,c);
        if(!hit||hit.distance<0)continue;
        distance=hit.distance;
        candidate.copyFrom(requested).addInPlace(ray.direction.scale(distance));
      }else distance=Vector3.ProjectOnTriangleToRef(requested,a,b,c,candidate);
      if(distance<best){best=distance;nearest.copyFrom(candidate);}
    }
    if(!Number.isFinite(best))throw new Error('Unseated maneuver bank on '+id);
    pod('maneuver thruster housing',nearest.x,nearest.y,nearest.z,d*.85,d*.7,d*2,'structure');
    socket.splice(0,3,nearest.x+Math.sign(nearest.x)*d*.3,nearest.y,nearest.z);
  }
  if(group!=='shadow')for(const s of symmetric)brakes.push([s*2,0,50,1]);
  for(const socket of [...banks,...brakes])attachHousing(socket);
  // Merge stationary pieces by finish. All instances in a scene share paint and materials.
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(const part of parts){
    part.computeWorldMatrix(true);
    const bounds=part.getBoundingInfo().boundingBox;
    min.minimizeInPlace(bounds.minimumWorld);max.maximizeInPlace(bounds.maximumWorld);
  }
  const center=min.add(max).scale(.5), span=max.subtract(min);
  const scale=new Vector3(width/span.x,height/span.y,length/span.z);
  if(id==='shadow-vessel'||id==='shadow-wreck'){center.set(0,0,0);scale.set(1,1,1);}
  const sizes=[scale.x,scale.y,scale.z];
  const normalizeSocket=([x,y,z,d])=>[(x-center.x)*scale.x,(y-center.y)*scale.y,(z-center.z)*scale.z,d*Math.min(...sizes)];
  const carrier=new TransformNode(name+' dimensions',scene);carrier.parent=root;
  carrier.scaling.copyFrom(scale);carrier.position.copyFrom(center.multiply(scale).negate());
  const finishes=new Set(parts.map(p=>p.material));
  const loadMeshes=[];
  for(const cargo of [false,true])for(const mat of finishes){
    const bucket=parts.filter(p=>p.metadata?.freight===cargo&&p.material===mat);
    if(!bucket.length)continue;
    const merged=Mesh.MergeMeshes(bucket,true,true);merged.name=name+' '+mat.name;
    merged.parent=carrier;merged.isPickable=true;
    if(cargo)loadMeshes.push(merged);
  }
  if(loadMeshes.length)freightLoads.set(root,loadMeshes);

  root.metadata={driveSockets:drives.map(normalizeSocket),maneuverBanks:banks.map(normalizeSocket),brakeSockets:brakes.map(normalizeSocket)};
  return root;
}
