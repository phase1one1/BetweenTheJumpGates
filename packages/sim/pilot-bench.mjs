// A small open-space bench for the player model's fight() (pilot-model.mjs), used by pilot-human.test.mjs. Not a test file.
// Real region, real hulls spawned by the real mission spawn effect, real controls, real combat: the model only sends input.
import {createRegion,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {addPilot,setInput} from './flight.mjs';
import {botAlive} from './combat-bot.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {rng,BENCH_ORIGIN} from './aim-assist-eval.mjs';
import {pilotModel} from './pilot-model.mjs';
import {clearAim,friendlyShips} from './mission-combat-flight.mjs';

const DT=1/30;
const health=ship=>ship.hull+ship.armor+ship.shield,full=ship=>ship.maxHull+ship.maxArmor+ship.maxShield;

/**
 * bench({skill, seed, overrides, loadout, groups:[{name, hullId, count, position, hostile, attackGroup, idle, passive}], wardGroup, seconds, speed, warmup, goal, escape,
 * model (reuse one model across benches), until(out,pilot,t,model), soft (names of groups to disable, not destroy: the model's `soft` rule; once
 * one is disabled and spareDisabled is true it is dropped from the hostiles and a lone one counts as won; out.disabledAt, out.destroyedAt of the `watch` groups, default `soft`)})
 * -> {won, lost, survived (s), left (fraction), firstTarget, firstFireTarget, engagedAt {id: s}, firstShotAt, stats, overdriveFloorBreaches}.
 * The pilot starts at BENCH_ORIGIN facing +z; group positions and the goal are relative to it. `idle` hostiles hold fire until provoked (a ship minding its own business); `passive` ones are spawned non-hostile and never fire, but the model is still handed them as hostiles (a stray that is no threat however it is hit; an idle hostile off the station's safe space fires once it sees the pilot).
 */
export function bench({skill='average',seed=1,overrides=null,loadout='meridian-courier',groups=[],wardGroup=null,seconds=90,speed=100,warmup=0,until=null,goal=null,escape=false,model:given=null,soft=null,watch=null,spareDisabled=true}){
  const random=rng(seed*7919+13),realRandom=Math.random;Math.random=random;
  try{
    const region=createRegion(),world=region.get('epsilon');seedSimRandom(region,seed*7919+13);world.traffic=[];world.ambientTraffic=[];world.targets=[];
    addPilot(world,'p','Pilot',loadout);
    const pilot=world.pilots.get('p');
    // Away from Epsilon III (BENCH_ORIGIN): every position and goal below is relative to it, so a miss never strikes the planet.
    const o=BENCH_ORIGIN,at=p=>[o.x+p[0],o.y+p[1],o.z+p[2]];
    Object.assign(pilot,{x:o.x,y:o.y,z:o.z,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:speed,speed,legalId:'seat:p'});
    const run={id:'bench',stage:'active',title:'Bench',members:[{id:'seat:p'}],groups:{},receipts:[]};
    for(const group of groups){
      applyMissionEffect(region,{},run,{type:'spawn',group:group.name,systemId:'epsilon',position:at(group.position),ships:[{hullId:group.hullId,name:group.name,count:group.count??1,...(group.tier&&{tier:group.tier}),...(group.faction&&{faction:group.faction})}],hostile:group.hostile!==false&&!group.passive,...(group.attackGroup?{attackGroup:group.attackGroup}:{})},group.name);
    }
    const ships=name=>findMissionEntities(region,run,name);
    const hostiles=groups.filter(g=>g.hostile!==false).flatMap(g=>ships(g.name)),wards=wardGroup?ships(wardGroup):[];
    const idle=new Set(groups.filter(g=>g.idle||g.passive).flatMap(g=>ships(g.name).map(ship=>ship.id)));
    const passive=new Set(groups.filter(g=>g.passive).flatMap(g=>ships(g.name).map(ship=>ship.id)));
    // A fight already under way when the pilot arrives: the world runs `warmup` seconds with the pilot coasting on, hands off.
    // An idle hostile holds fire until the pilot's fire lands on it.
    const provoked=new Set();
    const holdIdle=()=>{
      for(const hit of world.impacts??[])if(hit.ownerId==='p'&&idle.has(hit.targetId)&&!passive.has(hit.targetId))provoked.add(hit.targetId);
      for(const ship of hostiles)if(idle.has(ship.id)&&!provoked.has(ship.id))Object.assign(ship,{missionHoldFire:true,aggressor:null,npcTarget:null,alertSeconds:0});
    };
    let seq=0;
    for(let w=0;w<warmup;w+=DT){holdIdle();setInput(world,'p',{seq:++seq,thrust:.3});moveMissionEntities(region,run,DT);tickRegion(region,DT);}
    const model=given??pilotModel({skill,seed,random,overrides});
    model.begin(0);
    const out={engagedAt:{},firstTarget:null,firstFireTarget:null,overdriveFloorBreaches:0,overdriveTicks:0,friendlyHits:0,awayTicks:0,ticks:0};
    const point=goal&&{x:o.x+goal[0],y:o.y+goal[1],z:o.z+goal[2]},wardIds=new Set(wards.map(ship=>ship.id)),seenImpacts=new Set();
    let t=0;
    for(;t<seconds;t+=DT){
      const softNames=new Set(soft??[]),isSoft=ship=>softNames.has(ship.missionGroup);
      const watched=new Set(watch??soft??[]);
      for(const ship of hostiles)if(watched.has(ship.missionGroup)){if(ship.disabled)out.disabledAt??=t;if(!botAlive(ship))out.destroyedAt??=t;}
      const live=hostiles.filter(ship=>botAlive(ship)&&!(spareDisabled&&isSoft(ship)&&ship.disabled));
      if(!live.length){out.won=true;break;}
      if(pilot.hull<=0||pilot.trainingRecoverySeconds>0){out.lost=true;break;}
      holdIdle();
      const friends=[...friendlyShips(world,pilot),...(spareDisabled?hostiles.filter(ship=>isSoft(ship)&&ship.disabled&&botAlive(ship)):[])];
      const decision=model.fight({pilot,world,hostiles:live,wards:wards.filter(botAlive),goal:point??(wards[0]&&botAlive(wards[0])?{x:wards[0].x,y:wards[0].y+80,z:wards[0].z-300}:null),escape,t,dt:DT,soft:isSoft,aimOf:ship=>clearAim(pilot,ship,friends)});
      const target=decision.target;
      if(model.stats.evades>0)out.evadeAt??=t;
      if(decision.cmd.fire)out.fireAt??=t;// this bench's own first trigger pull (model.stats run on across benches)
      if(target)(out.targetTicks??={})[target.id]=(out.targetTicks?.[target.id]??0)+1;
      if(target){out.firstTarget??=target.id;out.engagedAt[target.id]??=t;if(decision.cmd.fire||decision.cmd.kinetic)out.firstFireTarget??=target.id;}
      setInput(world,'p',{seq:++seq,...decision.cmd});
      moveMissionEntities(region,run,DT);
      tickRegion(region,DT);
      if(pilot.overdrive){out.overdriveTicks++;if(pilot.capacitor<pilot.overdriveFloor-1e-6)out.overdriveFloorBreaches++;}
      // Hit rate as aim-assist-eval scores it: a beam per live tick (hit when it has an impact), a projectile per shot.
      for(const shot of world.shots??[]){
        if(shot.ownerId!=='p')continue;
        if(shot.primitive==='beam'){out.beamTicks=(out.beamTicks??0)+1;if(shot.impact)out.beamHitTicks=(out.beamHitTicks??0)+1;}
      }
      if(out.firstHitAt===undefined&&(world.impacts??[]).some(hit=>hit.ownerId==='p'&&hostiles.some(ship=>ship.id===hit.targetId)))out.firstHitAt=t;
      // Friendly hits, time away from the ward, first hit taken, goal and ward reached.
      for(const hit of world.impacts??[]){
        if(seenImpacts.has(hit.id))continue;seenImpacts.add(hit.id);
        if(hit.ownerId==='p'&&wardIds.has(hit.targetId))out.friendlyHits++;
        if(hit.targetId==='p'&&hit.ownerId)out.hitTakenAt??=t;
      }
      for(const id of seenImpacts)if(!(world.impacts??[]).some(hit=>hit.id===id))seenImpacts.delete(id);
      out.ticks++;
      if(wards[0]){const gap=Math.hypot(pilot.x-wards[0].x,pilot.y-wards[0].y,pilot.z-wards[0].z);if(gap>1500)out.awayTicks++;if(gap<800)out.wardReachedAt??=t;}
      if(point&&Math.hypot(pilot.x-point.x,pilot.y-point.y,pilot.z-point.z)<800)out.goalReachedAt??=t;
      if(until&&until(out,pilot,t,model))break;
    }
    out.survived=out.lost?t:seconds;out.left=out.lost?0:health(pilot)/full(pilot);
    out.firstShotAt=model.stats.firstShotAt;out.firstFireAt=model.stats.firstFireAt;out.stats={...model.stats};
    return out;
  }finally{Math.random=realRandom;}
}
export const median=values=>{const sorted=[...values].sort((a,b)=>a-b),mid=sorted.length>>1;return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;};
