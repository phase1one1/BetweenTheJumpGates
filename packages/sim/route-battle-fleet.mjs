import {battleTheatre} from './battle-theatres.mjs';
import {encounterPositionClear,encounterRouteClear,encounterSegmentDistance} from './encounter-locations.mjs';
import {charterRandom,factionNames,fleetFits,member,navies,navyHull,weighted} from './fleet-roster.mjs';
import {clearanceFactor,driftMargin,fighterHulls,formationSlots,hullRadius} from './formations.mjs';
import {beginWingVortexArrival} from './jump-fx.mjs';
import {hasPartsHull} from './capital-hulls.mjs';
import {simRandom} from './sim-random.mjs';

// A theatre weighs these. Its `scene` size has no entry here: that battle is
// staged as its scene is written, with no plan.
const sizes=[
  {size:'patrol',min:2,max:4,opening:4},
  {size:'tactical',min:5,max:7,opening:7},
  // Both sides are led by their heaviest ship, and neither has to die: they break off.
  {size:'warships',min:6,max:9,opening:7,seconds:[150,200]},
  {size:'fleet',min:8,max:12,opening:7},
  {size:'major',min:22,max:24,opening:14,seconds:[180,220],headroom:14},
];
const localNavies={
  outlaw:{capital:'salt-jackal',cruiser:'salt-jackal',fighter:'salt-jackal'},
  drazi:{capital:'sun-hawk',cruiser:'sun-hawk',fighter:'sun-hawk'},
  shadow:{capital:'shadow-vessel',cruiser:'shadow-scout',fighter:'shadow-fighter'},
  vorlon:{capital:'vorlon-transport',cruiser:'vorlon-transport',fighter:'vorlon-fighter'},
};
const plans=new WeakMap(),assembly=new WeakMap();
const planned=clash=>{const plan=plans.get(clash);return plan?.tier?plan:undefined;};
// The scheduler reuses its clash object for the next battle.
export const clearRouteFleet=clash=>plans.delete(clash);
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const alive=craft=>craft&&!craft.destroyed&&!craft.disabled&&craft.hull>0;
const sizeFor=(weights,roll)=>{const size=weighted(weights,()=>roll);return sizes.find(tier=>tier.size===size);};
const objectiveFor=(pair,tier)=>tier.size==='major'?'flagship':pair.cargo?'convoy':tier.min>=8?'flagship':undefined;
export const hullFor=(faction,role,random,year)=>localNavies[faction]?.[role]??navyHull(faction,role,random,year);
function leadHull(world,faction,random){
  const local=battleTheatre(world)?.lead?.[faction];
  return local?weighted(local,random):hullFor(faction,'capital',random,world.campaignYear);
}
const fieldsWarships=(world,pair)=>[pair.a,pair.b].some(faction=>isWarship(leadHull(world,faction,()=>0)));
// Unidentified attackers keep to their scene: a larger force would name itself.
const eligible=pair=>pair&&pair.kind!=='occupation'&&!pair.unidentified&&[pair.a,pair.b].every(faction=>navies[faction]||localNavies[faction]);

export function routeFleetHeadroom(world,plan){
  if(plan)return plan.tier.headroom??0;
  if(world.clash?.phase==='live'&&world.clash.endedAt===null)return planned(world.clash)?.tier.headroom??0;
  return 0;
}

export function routeFleetDuration(world,random){
  const seconds=planned(world.clash)?.tier.seconds;
  if(seconds)return seconds[0]+random()*(seconds[1]-seconds[0]);
}

export function routeFleetTrafficHeld(world){
  const clash=world.clash,plan=planned(clash);
  return plan?.tier.size==='major'&&(clash.phase==='abstract' ||
    clash.phase==='live'&&clash.endedAt===null&&plan.reserves.some(side=>side.length));
}

// Rangers fly with whatever fighters their scene gives them.
const wingFighter=(faction,side,random,year)=>(faction==='rangers'?side.find(hullId=>fighterHulls.has(hullId)):undefined)??hullFor(faction,'fighter',random,year);

function majorRoster(world,faction,side,target,random){
  const hull=role=>hullFor(faction,role,random,world.campaignYear);
  const fighter=wingFighter(faction,side,random,world.campaignYear);
  const escort=()=>hull(localNavies[faction]?'cruiser':'frigate');
  const hulls=[leadHull(world,faction,random),fighter,hull('cruiser'),fighter,escort(),fighter,escort(),fighter,fighter,escort(),fighter,fighter];
  hulls.length=target;
  if(side.includes('cargo'))hulls.splice(1,0,'cargo');
  return hulls;
}

// A warship leads each side that has one, sometimes with a cruiser beside her.
// A side without any makes up for it in numbers. The ships the radio names come
// first, and the battle does not open without them.
function warshipRoster(world,factions,sides,total,random){
  const year=world.campaignYear,leads=factions.map(faction=>leadHull(world,faction,random));
  const pack=leads.findIndex(hull=>!isWarship(hull)),consort=pack<0&&random()<.35?Math.floor(random()*2):-1;
  const required=[1,1];
  const roster=sides.map((side,i)=>{
    const hulls=[leads[i]],fighter=wingFighter(factions[i],side,random,year);
    if(i===consort)hulls.push(hullFor(factions[i],'cruiser',random,year));
    if(side.includes('cargo'))hulls.push('cargo');
    required[i]=hulls.length;
    const target=pack<0?Math.floor((total+i)/2):i===pack?total-3:3;
    while(hulls.length<target)hulls.push(fighter);
    return hulls;
  });
  return {roster,required};
}

// What Traffic Control calls the ships: the warships by class, the rest by name.
const isWarship=hullId=>hasPartsHull(hullId)||hullId==='shadow-vessel';
const classNames={omega:'destroyer','omega-hybrid':'destroyer',nova:'dreadnought',gquan:'heavy cruiser',octurion:'battleship',sharlin:'war cruiser','shadow-vessel':'vessel'};
const className=hullId=>classNames[hullId]??'cruiser';
const packNames={outlaw:'a raider pack',rangers:'Ranger White Stars',drazi:'Drazi Sun-Hawks',shadow:'Shadow scouts',vorlon:'Vorlon transports'};
const withArticle=name=>(/^[aeiou]/i.test(name)?'an ':'a ')+name;

function sideTitle(faction,hulls){
  const [lead,second]=hulls.filter(isWarship),navy=factionNames[faction];
  if(!lead)return packNames[faction]??navy+' ships';
  if(!second)return withArticle(navy+' '+className(lead));
  return className(second)===className(lead)||className(lead).endsWith('cruiser')?'two '+navy+' cruisers':
    withArticle(navy+' '+className(lead))+' and '+withArticle(className(second));
}

// The big ships of a planned battle in a few words, to follow "Report of". Nothing when it has none: its scene title says enough.
export function routeFleetTitle(clash){
  const plan=planned(clash);
  if(!plan?.roster||clash.phase==='idle')return;
  const {pair,roster,required,tier}=plan,leads=roster.map((hulls,i)=>hulls.slice(0,tier.size==='warships'?required[i]:1));
  if(!leads.flat().some(isWarship))return;
  if(tier.size==='major'&&leads.every(([lead])=>isWarship(lead)))return factionNames[pair.a]+' and '+factionNames[pair.b]+
    ' battle fleets led by '+leads.map(([lead])=>withArticle(className(lead))).join(' and ');
  const [a,b]=leads.map((hulls,i)=>sideTitle([pair.a,pair.b][i],hulls)),cargo=pair.cargo&&withArticle(pair.cargo);
  if(pair.a==='outlaw')return b+(cargo?' holding '+a+' off '+cargo:' breaking up '+a);
  return a+' against '+b+(cargo?' covering '+cargo:'');
}

export function routeClashScale(world,clash){
  const plan=planned(clash);
  if(!plan||clash.phase==='idle')return;
  return {size:plan.tier.size,objective:plan.objective};
}

// Sample once per selected contact, so placement retries reuse the same
// order of battle. A preview neither spawns ships nor commits a reserve.
export function prepareRouteFleet(world,pair,count,sides){
  const weights=battleTheatre(world)?.sizes;
  if(!weights||!eligible(pair)||!world.clash||world.clash.authored)return;
  let plan=plans.get(world.clash);
  if(!plan||plan.count!==count||plan.row!==pair.id){
    const tier=sizeFor(weights,simRandom(world)());
    plan={count,row:pair.id,pair};
    if(tier&&(tier.size!=='warships'||fieldsWarships(world,pair)))Object.assign(plan,{tier,objective:objectiveFor(pair,tier)});
    plans.set(world.clash,plan);
  }
  if(!plan.tier)return;
  const withRoster=order=>Object.assign(plan,order);
  const random=charterRandom('front-fleet|'+world.systemId+'|'+world.campaignYear+'|'+count+'|'+pair.id);
  const total=plan.tier.min+Math.floor(random()*(plan.tier.max-plan.tier.min+1));
  const factions=[pair.a,pair.b],cargoSide=sides.findIndex(side=>side.includes('cargo'));
  const protectedSide=cargoSide>=0?cargoSide:plan.objective==='flagship'?1:-1;
  if(plan.tier.size==='major'){
    const roster=sides.map((side,i)=>majorRoster(world,factions[i],side,i===0?Math.floor(total/2):Math.ceil(total/2),random));
    return {...withRoster({roster,protectedSide,required:sides.map((_,i)=>i===cargoSide?5:4)})};
  }
  if(plan.tier.size==='warships')return {...withRoster({...warshipRoster(world,factions,sides,total,random),protectedSide})};
  const required=sides.map((_,i)=>i===cargoSide?2:1);
  const roster=sides.map((side,i)=>{
    const hulls=side.slice(),year=world.campaignYear;
    if(plan.tier.min>=8)hulls[0]=i===protectedSide?leadHull(world,factions[i],random):hullFor(factions[i],'cruiser',random,year);
    return hulls;
  });
  // Balance the two wings while retaining the transport and its armed lead.
  const original=sides[0].length+sides[1].length;
  const wanted=Math.max(total,Math.min(original,plan.tier.max),required[0]+required[1]);
  const targets=[Math.floor(wanted/2),Math.ceil(wanted/2)];
  if(cargoSide===0&&targets[0]<2){targets[0]=2;targets[1]=wanted-2;}
  roster.forEach((hulls,i)=>{
    hulls.length=Math.min(hulls.length,targets[i]);
    while(hulls.length<targets[i])hulls.push(hullFor(factions[i],random()<.75?'fighter':'cruiser',random,world.campaignYear));
  });
  return {...withRoster({roster,protectedSide,required})};
}

export function routeFleetOpening(plan,capacity){
  const total=Math.min(capacity,plan.tier.opening);
  const opening=plan.required.map((minimum,i)=>plan.roster[i].slice(0,minimum));
  if(opening[0].length+opening[1].length>total)return null;
  while(opening[0].length+opening[1].length<total){
    const available=[0,1].filter(i=>opening[i].length<plan.roster[i].length);
    if(!available.length)break;
    const side=available.reduce((a,b)=>opening[a].length<=opening[b].length?a:b);
    opening[side].push(plan.roster[side][opening[side].length]);
  }
  return opening;
}

export function commitRouteFleet(world,plan,waves,axis){
  const protectedWave=waves[plan.protectedSide];
  const target=plan.objective==='convoy'?protectedWave?.members.find(craft=>craft.hullId==='cargo'):protectedWave?.members[0];
  const major=plan.tier.size==='major';
  const progress=major?{lastArrival:0,lastContact:0,damage:0,sampleAt:0,ids:new Set(waves.flatMap(wave=>wave.members.map(craft=>craft.id)))}:undefined;
  plans.set(world.clash,{...plan,axis,target,defender:protectedWave?.faction,progress,next:major?12:24,
    reserves:plan.roster.map((side,i)=>side.slice(waves[i].members.length))});
}

export function routeFleetDisengaged(world,waves){
  const clash=world.clash,plan=plans.get(clash),progress=plan?.progress;
  if(!progress)return false;
  const elapsed=clash.elapsed;
  if(world.shots.some(shot=>progress.ids.has(shot.ownerId)))progress.lastContact=elapsed;
  if(elapsed>=progress.sampleAt){
    const damage=waves.reduce((total,wave)=>wave.members.reduce((sum,ship)=>
      Object.values(ship.damageBy??{}).reduce((n,hit)=>n+hit,sum),total),0);
    if(damage!==progress.damage)progress.lastContact=elapsed;
    progress.damage=damage;
    progress.sampleAt=elapsed+1;
  }
  // Give the next wave its scheduled interval and room to retry a blocked
  // jump point. A capacity or placement failure cannot prolong a dead fight.
  if(plan.reserves.some(side=>side.length)&&elapsed-progress.lastArrival<65)return false;
  return elapsed-Math.max(progress.lastArrival,progress.lastContact)>=30;
}

export function routeFleetTarget(world,faction){
  const plan=plans.get(world.clash);
  if(plan?.objective==='flagship'&&plan.tier.size!=='major'&&plan.defender!==faction&&alive(plan.target))return plan.target;
}

export function routeFleetOutcome(world){
  const plan=plans.get(world.clash);
  if(!plan?.target)return;
  if(plan.target.departed)return plan.defender;
  if(!alive(plan.target))return world.clash.sides.find(faction=>faction!==plan.defender);
}

export const isCommittedRouteFleet=world=>!!plans.get(world.clash)?.reserves;
export const routeReservesDue=(world,wave)=>plans.get(world.clash)?.reserves?.[world.clash.waveIds.indexOf(wave.id)]?.length>0;
export const isRouteFleetWave=(world,wave)=>wave.clashId!==undefined&&world.clash?.waveIds?.includes(wave.id)&&isCommittedRouteFleet(world);

export function routeFleetReserve(world){
  const plan=planned(world.clash);
  if(!plan)return 0;
  if(world.clash.phase==='abstract')return plan.tier.opening;
  if(world.clash.phase==='live'&&world.clash.endedAt===null)
    return Math.min(plan.tier.size==='major'?plan.tier.opening:4,plan.reserves?.reduce((count,side)=>count+side.length,0)??0);
  return 0;
}

function reserveWing(world,plan,wave,side,hulls,existing,pilots,center){
  const major=plan.tier.size==='major';
  const offsets=formationSlots(hulls,major?'line':'wedge',wave.members.length);
  const direction=side===0?-1:1,dx=Math.cos(plan.axis),dz=Math.sin(plan.axis);
  for(const flank of major?[1.25,-1.25,1.55,-1.55]:[1,-1,1.35,-1.35]){
    const origin={x:center.x+direction*(dx*1800-dz*flank*2150),y:center.y+direction*300,
      z:center.z+direction*(dz*1800+dx*flank*2150)};
    const yaw=Math.atan2(center.x-origin.x,center.z-origin.z),c=Math.cos(yaw),s=Math.sin(yaw);
    const poses=offsets.map(({x,y,t})=>({x:origin.x+x*c+t*s,y:origin.y+y,z:origin.z-x*s+t*c,yaw}));
    const goals=poses.map(pose=>({x:center.x+pose.x-origin.x,y:center.y+pose.y-origin.y,z:center.z+pose.z-origin.z,yaw,pitch:0}));
    const wing=hulls.map((hullId,i)=>{
      const name=(factionNames[wave.faction]??wave.faction)+' '+fleetFits[hullId].name;
      return Object.assign(member(wave.id+'-reserve-'+(wave.members.length+i),hullId,name),poses[i],
        {vx:0,vy:0,vz:0,fleetFaction:wave.faction});
    });
    if(major)beginWingVortexArrival(wing);
    if(wing.some((craft,i)=>{
      const radius=hullRadius(craft.hullId),pose=poses[i];
      const distance=point=>major?encounterSegmentDistance(point,craft,pose):range(point,pose);
      return !encounterPositionClear(world,pose,radius)||
        major&&(!encounterPositionClear(world,craft,radius)||!encounterRouteClear(world,craft,pose,radius))||
        !encounterRouteClear(world,pose,goals[i],radius)||
        pilots.some(pilot=>distance(pilot)<3000)||
        existing.some(other=>{
          const gap=Math.max(350,clearanceFactor*(radius+hullRadius(other.hullId))+driftMargin);
          if(distance(other)<gap)return true;
          const target=major&&other.inTransit&&other.missionVortex?.shared?.target;
          return target&&distance({x:target[0],y:target[1],z:target[2]})<gap;
        });
    }))continue;
    wing.forEach((craft,i)=>assembly.set(craft,goals[i]));
    return wing;
  }
}

export function routeReserveApproach(craft){
  const center=assembly.get(craft);
  if(center&&(craft.npcTarget||craft.aggressor||range(craft,center)<650))assembly.delete(craft);
  return assembly.get(craft);
}

export function advanceRouteReserves(world,waves,capacity,pilots){
  const clash=world.clash,plan=plans.get(clash);
  if(!plan?.reserves||!pilots.length||clash.elapsed<plan.next)return;
  plan.next=clash.elapsed+4;
  if(capacity<1)return;
  const existing=[...(world.traffic??[]),...(world.ambientTraffic??[]),...(world.raiders??[]),...(world.targets??[]),
    ...world.fleetWaves.flatMap(wave=>wave.members)].filter(craft=>!craft.destroyed);
  const order=[0,1].sort((a,b)=>waves[a].members.filter(alive).length-waves[b].members.filter(alive).length);
  const major=plan.tier.size==='major';
  let arrived=false;
  for(const side of order){
    const pending=plan.reserves[side],limit=Math.min(major?2:3,pending.length,capacity);
    for(let count=limit;count>0;count--){
      const wing=reserveWing(world,plan,waves[side],side,pending.slice(0,count),existing,pilots,clash.center);
      if(!wing)continue;
      waves[side].members.push(...wing);
      existing.push(...wing);
      pending.splice(0,count);
      if(major){
        plan.progress.lastArrival=clash.elapsed;
        for(const craft of wing)plan.progress.ids.add(craft.id);
      }
      capacity-=count;
      arrived=true;
      break;
    }
  }
  if(arrived)plan.next=clash.elapsed+(major?34:26);
}
