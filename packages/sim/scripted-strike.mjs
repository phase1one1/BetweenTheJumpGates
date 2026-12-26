// Bounded, purely scripted set-piece strikes. The victim alone is removed; there is no combat damage, loot or kill credit.
import {hullRadius} from './formations.mjs';
import {projectileSweep} from './compound-sweep.mjs';
import {worldBodies} from './planet-flight.mjs';
import {BLAST_WARNING_SECONDS,enqueueShipBlast} from './ship-blast.mjs';
import {shipBoxes} from './ship-boxes.mjs';
const linger=BLAST_WARNING_SECONDS+9,MAX_ROWS=8;
const alive=s=>s&&!s.destroyed&&s.hull>0;
const pos=s=>[s.x,s.y,s.z];
const point=([x,y,z])=>({x,y,z});
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// Refuse a blocked route rather than moving a ship or projectile through a planet.
function clearPath(world,a,b){
  const d=b.map((v,i)=>v-a[i]),length2=d.reduce((n,v)=>n+v*v,0);
  return (worldBodies(world)??[]).every(body=>{
    const c=[body.x,body.y,body.z],t=length2?Math.max(0,Math.min(1,c.reduce((n,v,i)=>n+(v-a[i])*d[i],0)/length2)):0;
    return Math.hypot(...a.map((v,i)=>v+d[i]*t-c[i]))>body.radius+body.clearance;
  });
}
export function startScriptedStrike(run,effect,receipt,find,region){
  // A ship already breaking from inside is not picked twice: the next charge of a row goes to the next ship.
  const breaking=ship=>effect.kind==='internal'&&run.scriptedStrikes?.some(row=>row.kind==='internal'&&row.victim===ship.id&&row.age<row.seconds);
  const victim=find(effect.group).find(ship=>alive(ship)&&!breaking(ship)),source=effect.by&&find(effect.by).find(alive),aim=effect.aimGroup&&find(effect.aimGroup).find(alive);
  if(!victim||effect.by&&!source||effect.aimGroup&&!aim)return;
  // `internal`: nothing strikes her. She breaks from inside after `seconds`, where she is.
  const from=effect.from??(source?pos(source):pos(victim)),target=aim?mix(from,pos(aim),.72):pos(victim);
  const world=region?.get(run.groups[effect.group].systemId);
  if(world&&(effect.kind!=='internal'&&!clearPath(world,from,target)||effect.kind==='missile'&&!clearPath(world,pos(victim),target)))return;
  const rows=run.scriptedStrikes??=[];
  // Four at a time. A row of ships that break from inside one after another counts only those still to go: each is done once it has blown.
  if(rows.filter(row=>effect.kind!=='internal'||row.kind!=='internal'||row.age<row.seconds).length>=4)return;
  if(rows.length>=MAX_ROWS)rows.splice(rows.findIndex(row=>row.kind==='internal'&&row.age>=row.seconds),1);
  rows.push({id:receipt,node:run.node,systemId:run.groups[effect.group].systemId,victim:victim.id,radius:victim.hullId?hullRadius(victim.hullId):100,kind:effect.kind,from:[...from],target,start:pos(victim),seconds:(effect.seconds??(effect.kind==='internal'?1:4))+(effect.windupSeconds??0),age:0,heldFire:!!victim.missionHoldFire,
    ...(source?.hullId==='shadow-planet-killer'&&effect.kind==='missile'&&{cloud:source.id})});
}
export function stepScriptedStrikes(region,run,dt){
  for(const row of run.scriptedStrikes??[]){
    const world=region.get(row.systemId),ship=world?.traffic.find(s=>s.id===row.victim);
    const impactAt=row.seconds;
    if(row.node!==run.node){if(alive(ship)&&row.kind==='missile'&&row.age<impactAt)ship.missionHoldFire=row.heldFire;continue;}
    row.age=Math.min(impactAt+linger,row.age+Math.max(0,dt));
    if(alive(ship)){
      if(row.kind==='missile'){
        const t=Math.min(1,row.age/row.seconds),p=mix(row.start,row.target,t),d=row.target.map((v,i)=>v-row.start[i]),flat=Math.hypot(d[0],d[2]);
        Object.assign(ship,{x:p[0],y:p[1],z:p[2],vx:0,vy:0,vz:0,speed:0,aggressor:null,npcTarget:null,missionHoldFire:true});
        if(Math.hypot(...d)>1){ship.yaw=Math.atan2(d[0],d[2]);ship.pitch=Math.atan2(d[1],flat);}
      }
      if(row.age>=impactAt){
        // Keep the scripted outcome immediate. The normal destruction event
        // retains the visual hull through the reactor warning, then breaks it apart.
        enqueueShipBlast(world,ship,null,null,{cosmetic:true});
        Object.assign(ship,{hull:0,shield:0,armor:0,destroyed:true,disabled:true,boardable:false,stock:0,cargoStock:0,creditStock:0});
      }
    }
  }
  if(run.scriptedStrikes)run.scriptedStrikes=run.scriptedStrikes.filter(row=>row.node===run.node&&row.age<row.seconds+linger);
}
export const scriptedMoving=(run,ship)=>run.scriptedStrikes?.some(row=>row.node===run.node&&row.victim===ship.id&&row.age<row.seconds);
function beamContact(row,ship){
  if(!alive(ship))return null;
  const entry=projectileSweep(point(row.from),point(row.target),ship,ship,shipBoxes(ship),0);
  return Number.isFinite(entry)?mix(row.from,row.target,entry):null;
}
export function scriptedStrikeView(region,world,pilot){
  const key=pilot.legalId||pilot.id,rows=[],rocks=[];
  for(const run of region.missionGraph?.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===key))continue;
    // Rebuild scenery from pinned events and their existing receipts on every join.
    const prefix=run.id+':'+run.node+':event:';
    const strikes=run.scriptedStrikes??[],reveals=strikes.some(row=>row.kind==='beam')?new Map():null;
    for(const event of run.definitionSnapshot?.nodes?.[run.node]?.events??[]){
      const fired=run.receipts.includes(prefix+event.id)||event.unless&&run.receipts.includes(prefix+event.unless);
      for(const [index,effect] of event.effects.entries()){
        if(effect.type==='scriptedStrike'&&effect.ancient)reveals?.set(prefix+event.id+':'+index,effect.windupSeconds??0);
        if(fired||effect.type!=='asteroidBlast'||run.groups[effect.group]?.systemId!==world.systemId)continue;
        for(const [i,[x,y,z]] of effect.rocks.entries()){
          if(rocks.length>=10)break;
          // A proximity event and its timed fallback can share the same rocks.
          if(rocks.some(rock=>rock.x===x&&rock.y===y&&rock.z===z))continue;
          rocks.push({id:prefix+event.id+':'+index+':'+i,x,y,z,radius:60+13*i,seed:17+i});
        }
      }
    }
    for(const row of strikes)if(row.node===run.node&&row.systemId===world.systemId){
      // The pinned event and its existing receipt describe the reveal even
      // after a save/reload. The row keeps the same total-time representation.
      const reveal=reveals?.has(row.id),windup=reveals?.get(row.id)??0;
      const seconds=row.seconds-windup,age=row.age-windup,progress=Math.max(0,Math.min(1,age/seconds));
      const preparing=age<0,impact=row.age>=row.seconds;
      const contact=reveal&&!impact?beamContact(row,world.traffic.find(ship=>ship.id===row.victim)):null;
      rows.push({id:row.id,kind:row.kind,victim:row.victim,radius:row.radius??100,start:row.start,from:row.from,to:row.target,
        progress,impact,impactAge:Math.max(0,row.age-row.seconds),seconds,
        ...(row.cloud&&{cloud:row.cloud}),...(reveal&&{ancient:true}),...(preparing&&{preparing:true,windupProgress:row.age/windup}),...(contact&&{contact})});
    }
  }
  return rows.length||rocks.length?{...(rows.length&&{scriptedStrikes:rows.slice(-4)}),...(rocks.length&&{scriptedRocks:rocks})}:null;
}
