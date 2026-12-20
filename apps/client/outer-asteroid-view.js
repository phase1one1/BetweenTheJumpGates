import {CreateIcoSphereVertexData} from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {nearbyAsteroids} from '../../packages/sim/outer-asteroids.mjs';
import {asteroidAssay} from '../../packages/sim/mining.mjs';
import {asteroidBreakupField} from './asteroid-breakup.js';
import {asteroidNearRange,createDistantAsteroidSampler} from './distant-asteroids.mjs';

export {asteroidHorizon} from './distant-asteroids.mjs';

// The same profiles at both resolutions keep the outline steady as a rock approaches.
const profiles=[
  {axes:[1.14,.80,1.03],tint:[.95,.87,.76]},
  {axes:[.84,1.13,1.02],tint:[.76,.80,.87]},
  {axes:[1.15,.80,.98],tint:[1,.77,.60]},
  {axes:[.98,1.03,.96],tint:[.88,.88,.89]},
  {axes:[1.07,1.02,.86],tint:[.83,.80,.72]},
  {axes:[.91,.87,1.14],tint:[.89,.79,.73]}
];

export const rockProfileCount=profiles.length;

// The belt's basalt material (also used by the planet-strike debris).
export function createBeltRockMaterial(scene) {
  const material=new StandardMaterial('Weathered belt basalt',scene);
  material.diffuseTexture=new Texture(new URL('./terrain/asteroid-crust.webp',import.meta.url).href,scene);
  material.bumpTexture=new Texture(new URL('./terrain/asteroid-crust-normal.webp',import.meta.url).href,scene);
  material.bumpTexture.level=.5;
  material.specularColor=Color3.FromHexString('#19191a');
  return material;
}

export function buildRock(scene,variant,close,material) {
  const mesh=new Mesh('Belt asteroid profile '+variant+(close?' close':' distant'),scene);
  const data=CreateIcoSphereVertexData({radius:1,subdivisions:close?10:3,flat:false});
  const {axes,tint}=profiles[variant], phase=variant*2.37;
  const positions=data.positions, normals=data.normals, keys=[], smooth=new Map();
  const bowls=Array.from({length:6},(_,i)=>{
    const y=1-2*(i+.5)/6, ring=Math.sqrt(1-y*y), a=i*2.4+phase;
    return [ring*Math.cos(a),y,ring*Math.sin(a),.27+.09*Math.sin(i+phase)];
  });
  data.colors=[];
  for(let i=0;i<positions.length;i+=3) {
    const x=positions[i],y=positions[i+1],z=positions[i+2];
    data.uvs[2*i/3]=.5+Math.atan2(z,x)/(2*Math.PI);
    data.uvs[2*i/3+1]=.5+Math.asin(y)/Math.PI;
    const key=[x,y,z].map(n=>Math.round(n*10000)).join(',');
    keys.push(key);
    if(!smooth.has(key))smooth.set(key,new Vector3());
    const strata=4*x+7*y+2*z+.8*Math.sin(4*z+phase)+phase;
    const fault=Math.max(0,1-Math.abs(Math.sin(strata))/.27);
    let radius=.99+.055*Math.sin(4*x-2*y+phase)*Math.cos(3*z+phase)
      +.035*Math.sin(8*y+3*z+phase)-.033*fault;
    let cavity=0;
    for(const [cx,cy,cz,width] of bowls) {
      const d=Math.hypot(x-cx,y-cy,z-cz)/width;
      if(d>=1.25)continue;
      cavity+=Math.max(0,1-d*d);
      radius+=.034*Math.max(0,1-Math.abs(d-.88)*5);
    }
    const cleavage=x*Math.sin(phase+.8)+z*Math.cos(phase+.8);
    radius=Math.min(radius-.115*cavity,.84/Math.max(.1,cleavage));
    positions[i]=x*radius*axes[0];positions[i+1]=y*radius*axes[1];positions[i+2]=z*radius*axes[2];
    const shade=.91+.07*Math.sin(strata)-.16*cavity;
    data.colors.push(tint[0]*shade+.12*fault,tint[1]*shade+.07*fault,tint[2]*shade,1);
  }
  // Triangles that cross the longitude seam must sample adjacent texels after wrapping.
  for(let i=0;i<data.uvs.length;i+=6) {
    const u=[data.uvs[i],data.uvs[i+2],data.uvs[i+4]];
    if(Math.max(...u)-Math.min(...u)>.5)for(let j=0;j<3;j++)if(u[j]<.5)data.uvs[i+j*2]++;
    for(let j=0;j<3;j++) {
      const v=data.uvs[i+2*j+1];
      if(v<.00001 || v>.99999)data.uvs[i+2*j]=(data.uvs[i+2*((j+1)%3)]+data.uvs[i+2*((j+2)%3)])/2;
    }
  }
  // Icosphere UV islands duplicate vertices. Average normals across each island boundary.
  VertexData.ComputeNormals(positions,data.indices,normals);
  for(let i=0;i<keys.length;i++)smooth.get(keys[i]).addInPlaceFromFloats(normals[3*i],normals[3*i+1],normals[3*i+2]);
  for(const normal of smooth.values())normal.normalize();
  const face=new Vector3();
  for(let i=0;i<keys.length;i++) {
    Vector3.FromArrayToRef(normals,3*i,face);
    Vector3.LerpToRef(smooth.get(keys[i]),face,.14,face);
    face.normalize().toArray(normals,3*i);
  }
  data.applyToMesh(mesh);
  mesh.material=material;mesh.isPickable=false;mesh.isVisible=false;
  return mesh;
}

export function createOuterAsteroidView(scene) {
  const templates=new Map(), active=new Map();
  const breakup=asteroidBreakupField(scene);
  const sampler=createDistantAsteroidSampler();
  const roots=new Map();
  let material,systemId,snapshotTick=0;
  function template(key,variant,close) {
    if(!material)material=createBeltRockMaterial(scene);
    if(!templates.has(key))templates.set(key,buildRock(scene,variant,close,material));
    return templates.get(key);
  }
  return {
    roots,
    contacts(){return Array.from(active.values(),entry=>entry.contact).filter(Boolean);},
    sync(state,pilot) {
      if(state.hyper || state.combatSpace)pilot=undefined;
      breakup.syncSystem(pilot?state.systemId:undefined);
      // Capture the old body before removing its intact mesh. A saved depleted
      // asteroid loaded later does not replay a fracture or manufacture ore.
      for(const [id,entry] of active)if(pilot && systemId===state.systemId && state.mining?.fractures?.[id]?.integrity===0)
        breakup.add(entry.body,material,entry.mesh.rotationQuaternion);
      if(systemId!==state.systemId) {
        for(const entry of active.values())entry.mesh.dispose();
        active.clear();roots.clear();systemId=state.systemId;
      }
      snapshotTick=(state.tick || 0)+(state.beltTickOffset || 0);
      const distant=sampler.sync(state,pilot);
      const seen=new Set();
      const near=pilot?nearbyAsteroids(state,pilot,asteroidNearRange):[];
      if(pilot)for(const rock of state.scriptedRocks??[])near.push({...rock,scripted:true,
        vx:0,vy:0,vz:0,spinPhase:rock.seed,spinRate:.03,spinAxis:{x:0,y:1,z:0}});
      const farAge=distant?(snapshotTick-distant.tick)/30:0;
      const visible=distant?near.concat(distant.rocks):near;
      for(let index=0;index<visible.length;index++){
        const source=visible[index];
        if(seen.has(source.id) || state.mining?.fractures?.[source.id]?.integrity===0)continue;
        const body=index>=near.length ? {...source,x:source.x+source.vx*farAge,y:source.y+source.vy*farAge,z:source.z+source.vz*farAge} : source;
        const {id,seed,radius}=body;
        const distance=Math.hypot(pilot.x-body.x,pilot.y-body.y,pilot.z-body.z);
        const variant=seed%profiles.length;
        let entry=active.get(id);
        const close=distance<radius*(entry?.close?24:20);
        if(!entry || entry.close!==close) {
          entry?.mesh.dispose();
          const mesh=template(variant*2+Number(close),variant,close).createInstance(id);
          mesh.isPickable=false;mesh.rotationQuaternion=Quaternion.Identity();mesh.scaling.setAll(radius);
          entry={mesh,close,axis:new Vector3(body.spinAxis.x,body.spinAxis.y,body.spinAxis.z)};
          active.set(id,entry);roots.set(id,mesh);
        }
        entry.body=body;seen.add(id);
        if(body.scripted)continue;
        const assay=asteroidAssay(body);
        const fracture=state.mining?.fractures?.[id];
        entry.contact={key:'asteroids:'+id,group:'asteroids',entity:{...body,...assay,
          name:body.giant?'Giant asteroid':assay.oreName+' asteroid',integrity:fracture?.integrity??assay.maxIntegrity},label:'Asteroid'};
      }
      for(const [id,entry] of active)if(!seen.has(id)){entry.mesh.dispose();active.delete(id);roots.delete(id);}
    },
    frame(secondsSinceSnapshot) {
      sampler.frame();
      breakup.frame();
      const dt=Math.min(.2,Math.max(0,secondsSinceSnapshot));
      for(const {mesh,axis,body} of active.values()) {
        mesh.position.set(body.x+body.vx*dt,body.y+body.vy*dt,body.z+body.vz*dt);
        Quaternion.RotationAxisToRef(axis,body.spinPhase+body.spinRate*(snapshotTick/30+dt),mesh.rotationQuaternion);
      }
    }
  };
}
