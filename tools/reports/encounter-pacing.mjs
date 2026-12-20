// Seeded freight shuttle benchmark. Node 24: node tools/reports/encounter-pacing.mjs
// Optional arguments: --minutes=30 --seeds=1,2,3 --year=2259
import {addPilot,createWorld,tick} from '../../packages/sim/flight.mjs';
import {neighbors} from '../../packages/sim/galaxy-sortie.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {gateChargeSeconds,gateExitDistance,vortexSeconds} from '../../packages/sim/jump-timing.mjs';
import {legMilli,transitSeconds} from '../../packages/sim/hyperspace.mjs';
import {frontierContactView,frontierOpportunity} from '../../packages/sim/frontier-encounters.mjs';
import {distressView} from '../../packages/sim/distress-rescue.mjs';
import {eligibleSeasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {clashPairs,stampWorldWar} from '../../packages/sim/faction-war.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';

const options=Object.fromEntries(process.argv.slice(2).map(arg=>arg.slice(2).split('=')));
const minutes=Number(options.minutes ?? 30);
const seeds=(options.seeds ?? '1,2,3').split(',').map(Number);
const year=options.year===undefined?null:Number(options.year);
if(!Number.isSafeInteger(minutes) || minutes<1 || !seeds.every(Number.isSafeInteger) ||
  (year!==null && ![2258,2259,2260,2261,2262].includes(year)))throw Error('Use --minutes, --seeds and optionally --year');

const cases=[
  {year:2258,front:['ragesh','centauri_prime'],secure:['riftwatch','wayfarer']},
  {year:2259,front:['gorash','narn'],secure:['new_harbor','copper_exchange']},
  {year:2260,front:['gorash','narn'],secure:['copper_exchange','new_harbor'],shadow:true,flags:{'canon.narnSurrender':true}},
  {year:2261,front:['proxima','sol'],secure:['new_harbor','copper_exchange'],shadow:true,flags:{'canon.narnFreed':true}},
  {year:2262,secure:['zhabar','split_crest'],flags:{'canon.narnFreed':true,'canon.earthLiberated':true,'canon.ancientsDeparted':true}},
];
const worldOf=(system,{year,flags={},shadow=false})=>{
  const world=createWorld(system);
  world.shadowWar=shadow;
  stampWorldWar(world,year,flags,shadow);
  return world;
};
const portOf=world=>world.sites.find(site=>site.kind==='port' && !site.surface);
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

function passage(world,inbound,speed){
  const port=portOf(world),mouth=gatePoint(world.gate,0,0,-gateExitDistance);
  // Start clear of the berth hull and fly to the gate's inner staging point.
  const shoulder=lerp(port,mouth,Math.min(.5,400/range(port,mouth)));
  const [from,to]=inbound?[mouth,shoulder]:[shoulder,mouth];
  const distance=range(from,to);
  const yaw=Math.atan2(to.x-from.x,to.z-from.z);
  const duration=Math.ceil(distance/speed+6);
  return {duration,fly(pilot,elapsed){
    // Sample a straight transit with a slow approach at either end. Brisk
    // departure and braking are modelled as averages against the schedule.
    const t=Math.min(1,elapsed/duration);
    const edge=.15;
    const cruise=1/(1-edge);
    const fraction=t<edge?cruise*t*t/(2*edge):t>1-edge?1-cruise*(1-t)**2/(2*edge):cruise*(t-edge/2);
    const velocity=distance/duration*cruise*Math.min(1,t/edge,(1-t)/edge);
    Object.assign(pilot,lerp(from,to,fraction),{yaw,speed:velocity,
      vx:(to.x-from.x)/distance*velocity,vy:(to.y-from.y)/distance*velocity,vz:(to.z-from.z)/distance*velocity});
  }};
}

function run(scenario,route,seed){
  const worlds=route.map(id=>seedSimRandom(worldOf(id,scenario),seed));
  const speed=[200,300,400][seeds.indexOf(seed)%3];
  let seconds=0,eligible=0,ready=0,flying=0,quietFlying=0,system=0;
  const firstSeen=new Map(),rolls=new Set(),liveBattles=new Set(),modes={},gaps=[];
  const arrivals=worlds.map(world=>passage(world,true,speed));
  const departures=worlds.map(world=>passage(world,false,speed));
  addPilot(worlds[0],'trade','Freight survey');
  const pilot=worlds[0].pilots.get('trade');
  pilot.account.commodityCargo={'pressure-seals':4};
  for(const world of worlds){
    // Place only the observed pilot. The hulls, shots, combat, and expiry
    // continue through the production flight tick even between transits.
    world.flyPilot=()=>{};
    world.clock=()=>seconds*1000;
  }
  function sight(key,mode){
    if(firstSeen.has(key))return;
    firstSeen.set(key,seconds);
    modes[mode]=(modes[mode] ?? 0)+1;
  }
  function sample(duration,leg=null){
    const world=worlds[system];
    for(let t=0;t<duration && seconds<minutes*60;t++,seconds++){
      if(leg){
        leg.fly(pilot,t);
        flying++;
        if(frontierOpportunity(world)){
          eligible++;
          if((world.frontierClock ?? 0)>=0)ready++;
        }
      }
      for(const local of worlds)tick(local,1);
      if(!leg)continue;
      const event=world.frontierEncounter;
      if(event)rolls.add(event.id);
      const radio=distressView(world,pilot);
      const contact=frontierContactView(world,pilot);
      if(radio?.broadcast && radio.stage==='under-fire' || contact)
        sight(event.id,event.mode ?? (event.type==='distress'?'defense':event.type));
      const clash=world.clash;
      if(clash?.phase==='live' && clash.endedAt==null)liveBattles.add(world.systemId+'/'+clash.count);
      const battle=pilot.encounterHail;
      const liveHail=battle?.systemId===world.systemId && battle.expiresAt>seconds*1000 && battle.id.endsWith('-open');
      if(liveHail)sight(battle.id,'battle');
      const raider=world.raiders?.find(s=>!s.frontierEventId && s.aggressor===pilot.id && !s.disabled && !s.destroyed);
      if(raider)sight(world.systemId+'/'+raider.id,'ambient raid');
      if(!radio?.broadcast && !contact && !liveHail && !raider)quietFlying++;
    }
  }
  while(seconds<minutes*60){
    pilot.docked=true;
    sample(35);
    pilot.docked=false;
    sample(departures[system].duration,departures[system]);
    worlds[system].pilots.delete(pilot.id);
    const next=1-system;
    sample(Math.ceil(transitSeconds(legMilli(route[system],route[next]),1)+gateChargeSeconds+2*vortexSeconds));
    system=next;
    worlds[system].pilots.set(pilot.id,pilot);
    sample(arrivals[system].duration,arrivals[system]);
  }
  const sightings=[...firstSeen.values()].sort((a,b)=>a-b);
  for(let i=1;i<sightings.length;i++)gaps.push(sightings[i]-sightings[i-1]);
  const longestQuiet=Math.max(0,sightings[0]??seconds,seconds-(sightings.at(-1)??0),...gaps);
  return {seconds,flying,eligible,ready,quietFlying,spawned:rolls.size,liveBattles:liveBattles.size,modes,gaps,longestQuiet,sightings:sightings.length};
}

const total=(rows,key)=>rows.reduce((sum,row)=>sum+row[key],0);
const minute=seconds=>Number.isFinite(seconds)?Number((seconds/60).toFixed(2)):null;
const pct=(part,whole)=>Math.round(part/whole*100);
function summarized(scenario,className){
  const route=scenario[className];
  if(!route)return {year:scenario.year,className,route:null,reason:'No open war with staged clashes in this campaign year'};
  const worlds=route.map(id=>worldOf(id,scenario));
  const theaters=worlds.map(world=>({
    system:world.systemId,warLevel:world.warLevel,
    battles:clashPairs(world).map(pair=>pair.id),seasonal:eligibleSeasonIncidents(world).map(row=>row.id),
  }));
  if(!neighbors[route[0]].includes(route[1]) || worlds.some(world=>!portOf(world)) ||
    (className==='front' && !theaters.some(theater=>theater.battles.length)) ||
    (className==='secure' && theaters.some(theater=>theater.warLevel>=1)))throw Error('Invalid '+className+' route '+route.join('–'));
  const samples=seeds.map(seed=>run(scenario,route,seed));
  const modes={};
  for(const row of samples)for(const [mode,count] of Object.entries(row.modes))modes[mode]=(modes[mode] ?? 0)+count;
  const gaps=samples.flatMap(row=>row.gaps).sort((a,b)=>a-b),sightings=total(samples,'sightings');
  const quantile=q=>minute(gaps[Math.floor((gaps.length-1)*q)]);
  const flying=total(samples,'flying');
  return {year:scenario.year,className,route,theaters,flags:scenario.flags??{},minutes:minutes*seeds.length,
    flightMinutes:minute(flying),eligibleFlightPercent:pct(total(samples,'eligible'),flying),
    readyFlightPercent:pct(total(samples,'ready'),flying),quietFlightPercent:pct(total(samples,'quietFlying'),flying),
    spawnedFrontier:total(samples,'spawned'),liveBattles:total(samples,'liveBattles'),sightings,modes,
    minutesPerSighting:minute(total(samples,'seconds')/sightings),completeGaps:gaps.length,
    medianGapMinutes:quantile(.5),p90GapMinutes:quantile(.9),longestQuietMinutes:minute(Math.max(...samples.map(row=>row.longestQuiet)))};
}

console.log(JSON.stringify({seeds,minutesPerSeed:minutes,
  method:'One-second local flight ticks along linked port-to-gate routes. Thirty-five seconds berthed per visit and content-based hyperspace dwell. Four crates aboard, ignore all incidents. No missions, hyperspace encounters, or reaction to incoming fire.'}));
for(const scenario of cases.filter(scenario=>year===null || scenario.year===year)){
  for(const className of ['front','secure'])console.log(JSON.stringify(summarized(scenario,className)));
}
