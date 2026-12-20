import {occupiedHold} from './cargo.mjs';
import {sweptContact} from './swept-contact.mjs';
import {orbitRadius,GIANT_INTEGRITY_FACTOR,GIANT_FRAGMENTS,maxRockRadius} from './outer-asteroids.mjs';

export const tungstenId='tungsten-concentrate';
export const deepAssayRadius=orbitRadius(22000);
const scoopRadius=18;
const axes=['x','y','z'];
const clock=world=>world.tick+(world.beltTickOffset || 0);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function asteroidAssay(rock){
  const tungsten=rock.radius>=42 && Math.hypot(rock.x,rock.y,rock.z)>=deepAssayRadius;
  const rich=rock.id==='ore-rock-4';
  return {oreType:tungsten?tungstenId:'ore',oreName:tungsten?'Tungsten concentrate':rich?'High-grade bulk ore':'Bulk ore',
    maxIntegrity:rock.giant?GIANT_INTEGRITY_FACTOR*Math.round(30+maxRockRadius*1.2):Math.round(30+rock.radius*1.2)};
}

export function rockReserve(world,rock){
  if(Number.isFinite(rock.initialOre))return world.mining?.beltReserves?.[rock.id] ?? rock.initialOre;
  return world.mining?.veinReserves?.[rock.id] ?? 0;
}
export function rockBroken(world,rock){
  return world.mining?.fractures?.[rock.id]?.integrity===0;
}

function orbitPose(anchor,elapsed){
  const {x,y,z,vx=0,vy=0,vz=0}=anchor;
  const rate=Math.hypot(vx,vy,vz)/Math.max(1,Math.hypot(x,y,z));
  if(!rate)return {x,y,z,vx:0,vy:0,vz:0};
  const angle=rate*elapsed,cos=Math.cos(angle),sin=Math.sin(angle);
  return {x:x*cos+vx*sin/rate,y:y*cos+vy*sin/rate,z:z*cos+vz*sin/rate,
    vx:vx*cos-x*rate*sin,vy:vy*cos-y*rate*sin,vz:vz*cos-z*rate*sin};
}
function spawnChunks(world,rock,{oreType,oreName},units){
  if(!units)return;
  const count=Math.min(units,5),chunks=[];
  for(let i=0;i<count;i++){
    const up=1-2*(i+.5)/count,a=i*2.39996+(rock.seed??rock.radius)%113*.116,side=Math.sqrt(1-up*up);
    chunks.push({id:rock.id+'-chunk-'+i,units:Math.floor(units/count)+Number(i<units%count),
      dx:Math.cos(a)*side,dy:up,dz:Math.sin(a)*side,radius:3+i%2});
  }
  const loose=world.mining.looseOre??={};
  loose[rock.id]={tick:clock(world),radius:rock.radius,origin:orbitPose(rock,0),chunks,oreType,oreName};
}
function chunkPose(rockId,field,chunk,at){
  const seconds=Math.max(0,(at-field.tick)/30),center=orbitPose(field.origin,seconds);
  // The fragments coast out of the parent. Their relative drift settles so a
  // wing returning to the site can still find its share of the load.
  const fade=Math.exp(-seconds/5),offset=field.radius*(.38+.62*(1-fade));
  const result={id:chunk.id,rockId,oreType:field.oreType,oreName:field.oreName,units:chunk.units,radius:chunk.radius};
  for(const axis of axes){
    result[axis]=center[axis]+chunk['d'+axis]*offset;
    result['v'+axis]=center['v'+axis]+chunk['d'+axis]*field.radius*.62/5*fade;
  }
  return result;
}
export function damageAsteroid(world,rock,damage,pilot){
  if(!(damage>0) || !Number.isFinite(damage) || rockBroken(world,rock))return;
  const storage=world.mining??={};
  const records=storage.fractures??={};
  const {maxIntegrity,oreType,oreName}=asteroidAssay(rock);
  const record=records[rock.id]??={...orbitPose(rock,0),
    tick:clock(world),integrity:maxIntegrity,maxIntegrity,oreType,oreName};
  record.integrity=Math.max(0,record.integrity-damage);
  storage.revision=(storage.revision??0)+1;
  if(record.integrity>0){
    // Partial damage does not change saveRevision: a beam hits every tick, and the save host would write a full checkpoint on each
    // (a blocking database round trip per tick). The periodic once-a-second checkpoint keeps the damage.
    if(pilot)pilot.account.miningMessage=(rock.giant?'Giant asteroid':oreName)+' · rock integrity '+Math.ceil(record.integrity/maxIntegrity*100)+'%.';
    return 'mineral';
  }
  storage.saveRevision=(storage.saveRevision??0)+1;// a rock broke: worth a checkpoint of its own
  const units=rockReserve(world,rock);
  if(Number.isFinite(rock.initialOre))(storage.beltReserves??={})[rock.id]=0;
  else{
    storage.veinReserves[rock.id]=0;
    storage.reserve-=units;
    if(rock.id==='ore-rock-4')storage.richReserve=0;
  }
  spawnChunks(world,rock,record,units);
  if(pilot && rock.giant)pilot.account.miningMessage='Giant asteroid shattered into '+GIANT_FRAGMENTS+' rocks. Cut them for ore.';
  else if(pilot)pilot.account.miningMessage=units?'Rock fractured. Fly through the '+oreName.toLowerCase()+' fragments to collect '+units+' crates.':'Barren rock fractured. No minerals recovered.';
  return 'fracture';
}
export function miningDebrisView(world,pilot){
  const fractures={},chunks=[],now=clock(world);
  if(pilot && !pilot.docked){
    for(const [id,record] of Object.entries(world.mining?.fractures??{})){
      const position=orbitPose(record,(now-record.tick)/30);
      if(distance(position,pilot)<=12500)fractures[id]={integrity:Math.ceil(record.integrity),maxIntegrity:record.maxIntegrity};
    }
    for(const [rockId,field] of Object.entries(world.mining?.looseOre??{})){
      const center=orbitPose(field.origin,(now-field.tick)/30);
      if(distance(center,pilot)<=1800)for(const chunk of field.chunks)chunks.push(chunkPose(rockId,field,chunk,now));
    }
  }
  return {fractures,chunks};
}
export function collectOreChunks(world,starts){
  const loose=world.mining?.looseOre;
  if(!loose)return;
  const pilots=[...world.pilots.values()].filter(p=>!p.docked && !p.jump && !p.disabled && !p.trainingRecoverySeconds && starts.has(p.id));
  if(!pilots.length)return;
  const now=clock(world);
  for(const [rockId,field] of Object.entries(loose)){
    if(now<=field.tick)continue;
    const center=orbitPose(field.origin,(now-field.tick)/30);
    const nearby=pilots.filter(p=>distance(p,center)<=field.radius+scoopRadius+6+distance(p,starts.get(p.id)));
    if(!nearby.length)continue;
    for(const chunk of field.chunks){
      const current=chunkPose(rockId,field,chunk,now),prev=chunkPose(rockId,field,chunk,now-1);
      const crossing=nearby.map(p=>({p,time:sweptContact(starts.get(p.id),p,prev,current,scoopRadius+chunk.radius)}))
        .filter(hit=>Number.isFinite(hit.time)).sort((a,b)=>a.time-b.time || a.p.id.localeCompare(b.p.id));
      for(const {p} of crossing){
        const amount=Math.min(chunk.units,p.cargoCapacity-occupiedHold(p.account));
        if(amount<=0)continue;
        if(field.oreType===tungstenId){const cargo=p.account.commodityCargo??={};cargo[tungstenId]=(cargo[tungstenId]??0)+amount;}
        else p.account.ore=(p.account.ore??0)+amount;
        chunk.units-=amount;
        world.mining.revision++;world.mining.saveRevision=(world.mining.saveRevision??0)+1;
        p.account.miningMessage='Collected '+amount+' '+field.oreName.toLowerCase()+' crate'+(amount===1?'':'s')+'.';
        if(!chunk.units)break;
      }
    }
    field.chunks=field.chunks.filter(chunk=>chunk.units>0);
    if(!field.chunks.length)delete loose[rockId];
  }
}
