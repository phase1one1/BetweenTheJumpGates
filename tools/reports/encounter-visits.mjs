// Seeded route observations: node tools/reports/encounter-visits.mjs [--fronts] [--quick | --seeds=1,2,...] [--hz=2|30]
// Run the same command on each revision, on the same machine, with no concurrent heavy work.
import {performance} from 'node:perf_hooks';
import {addPilot} from '../../packages/sim/flight.mjs';
import {createRegion,tickRegion} from '../../packages/sim/regional.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {gateExitDistance,gateExitSpeed,gateSlots} from '../../packages/sim/jump-timing.mjs';
import {arrivalPose,runHeading} from '../../packages/sim/gate-run.mjs';
import {applyCampaignZones} from '../../packages/sim/campaign-era.mjs';
import {patrolOrder} from '../../packages/sim/patrol-response.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';
import {isPirate,observationRoster,observeCombat,observeOptional,range} from './encounter-visit-observations.mjs';

const args=process.argv.slice(2);
if(args.some(a=>!['--quick','--fronts'].includes(a)&&!a.startsWith('--seeds=')&&!a.startsWith('--hz=')))throw Error('Use --fronts, --quick, --seeds=1,2,... and --hz=2|30');
const hz=Number(args.find(a=>a.startsWith('--hz='))?.slice(5)??2);
if(![2,30].includes(hz))throw Error('--hz must be 2 or 30');
const dt=1/hz, sampleEvery=hz/2;
const seedArg=args.find(a=>a.startsWith('--seeds='));
const seeds=seedArg?seedArg.slice(8).split(',').map(Number):args.includes('--quick')?[1,2,3]:Array.from({length:20},(_,i)=>i+1);
if(!seeds.length||seeds.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(seeds).size!==seeds.length)throw Error('Seeds must be distinct positive integers');
const fronts=args.includes('--fronts');
const classicRoutes=[['epsilon','Epsilon',2258],['vesari_gate','Beta Hydri',2258],['selari_crossing','Delta Pavonis',2258],['centauri_prime','Centauri Prime',2258],['narn','Narn',2259]];
const occupation={'canon.narnSurrender':true,'canon.b5Secession':true};
const liberated={...occupation,'canon.narnFreed':true};
const afterCoriana={...liberated,'canon.ancientsDeparted':true,'canon.zagrosBlockadeLifted':true,'canon.proximaIndependence':true};
const alliance={...afterCoriana,'canon.earthLiberated':true,'canon.allianceFounded':true};
const corianaResolved=['ch4-into-the-fire'];
const frontRoutes=[
  ['ragesh','Ragesh',2258,'border-skirmish'],
  ['vesari_gate','Beta Hydri',2258,'border-skirmish'],
  ['selari_crossing','Delta Pavonis',2259,'open-narn-centauri-war'],
  ['gthar_approach',"G’Thar Approach",2259,'open-narn-centauri-war'],
  ['zhabar','Zhabar',2260,'shadow-war',occupation],
  ['zagros','Zagros',2260,'shadow-war',occupation],
  ['zagros','Zagros',2261,'before-coriana',liberated],
  ['zagros','Zagros',2261,'after-coriana',afterCoriana,corianaResolved],
  ['proxima','Proxima',2261,'earth-civil-war',afterCoriana,corianaResolved],
  ['zhabar','Zhabar',2262,'shipping-crisis-early',alliance,corianaResolved],
  ['zhabar','Zhabar',2262,'shipping-crisis-open',alliance,[...corianaResolved,'ch5-movements']],
  ['epsilon','Epsilon',2261,'neutral-control',afterCoriana,corianaResolved],
  ['markab','Markab',2261,'closed-control',afterCoriana,corianaResolved],
];
const routes=(fronts?frontRoutes:classicRoutes).map(([system,name,year,phase='default',flags={},resolved=[]])=>
  ({route:`${system}/${year}/${phase}`,system,name,year,phase,flags,resolved}));
const percentile=(rows,q)=>rows.length?rows.toSorted((a,b)=>a-b)[Math.floor((rows.length-1)*q)]:null;
const round=n=>n===null?null:Number(n.toFixed(3));
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

function visit(route,seed,collect=true){
  const {system:id,year,flags:storyFlags,resolved}=route;
  const region=createRegion();
  seedSimRandom(region,seed);
  region.missionGraph={year,flags:{...storyFlags},resolved:[...resolved]};
  applyCampaignZones(region);
  region.measureFocus=true;
  const world=region.get(id);
  let seconds=0;
  region.clock=world.clock=()=>seconds*1000;
  addPilot(world,'survey','Route survey');
  const pilot=world.pilots.get('survey');
  pilot.account.commodityCargo={'pressure-seals':4};
  pilot.docked=true;
  world.flyPilot=()=>{};
  // Advance the actual traffic and war clocks to seed-derived phases without placing an encounter.
  const warmupSeconds=30+(Math.imul(seed,37)>>>0)%(fronts?121:61);
  for(let i=0;i<warmupSeconds*hz;i++){tickRegion(region,dt);seconds=(i+1)*dt;}
  const port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  if(!port)throw Error('No orbital port in '+id);
  const emergence=arrivalPose(world.gate,...gateSlots[0],1);
  const from=fronts?{x:emergence.x,y:emergence.y,z:emergence.z}:gatePoint(world.gate,0,0,-gateExitDistance);
  const to=lerp(port,from,Math.min(.5,400/range(port,from)));
  const distance=range(from,to), duration=Math.ceil(distance/300+6), direction={x:(to.x-from.x)/distance,y:(to.y-from.y)/distance,z:(to.z-from.z)/distance};
  const heading=fronts?runHeading(from,to):{yaw:Math.atan2(direction.x,direction.z)};
  const flags={ambient:false,faction:false,patrol:false,forwardAmbient:false,forwardFaction:false,forwardPatrol:false,forwardCivilian:false,forwardPurposefulFaction:false,forwardConvoyEscort:false,forwardGateMovement:false,forwardDispatch:false,forwardFactionCombat:false,optional:false,optionalNoncombat:false,customsWarrant:false,distressContact:false,conflict:false,factionCombat:false,piratesVsCivilian:false,unattributedCombat:false,raid:false,playerTargeted:false};
  const timings=[],counts=[],previous=new Map(),visibleFactions=new Set(),fights=new Map();
  let previousRoster=observationRoster(world);
  const warmClash={phase:world.clash?.phase??null,timer:round(world.clash?.timer??null),elapsed:round(world.clash?.elapsed??null)};
  pilot.docked=false;
  let reached=false,disabled=false;
  for(let step=0;step<=duration*hz;step++){
    const t=step*dt;
    const p=Math.min(1,t/duration),edge=.15,scale=1/(1-edge);
    const fraction=p<edge?scale*p*p/(2*edge):p>1-edge?1-scale*(1-p)**2/(2*edge):scale*(p-edge/2);
    const speed=distance/duration*scale*Math.min(1,p/edge,(1-p)/edge);
    if(fronts){
      // Ease the release velocity and heading into the gate-to-port course.
      const blend=Math.max(0,1-t/2);
      const turn=Math.atan2(Math.sin(emergence.yaw-heading.yaw),Math.cos(emergence.yaw-heading.yaw));
      Object.assign(pilot,lerp(from,to,fraction),{yaw:heading.yaw+turn*blend,pitch:heading.pitch*(1-blend),
        speed:speed+gateExitSpeed*blend,vx:direction.x*speed+Math.sin(emergence.yaw)*gateExitSpeed*blend,
        vy:direction.y*speed,vz:direction.z*speed+Math.cos(emergence.yaw)*gateExitSpeed*blend});
    }else Object.assign(pilot,lerp(from,to,fraction),{...heading,speed,vx:direction.x*speed,vy:direction.y*speed,vz:direction.z*speed});
    const start=performance.now();tickRegion(region,dt);const elapsed=performance.now()-start;
    seconds=warmupSeconds+(step+1)*dt;
    if(collect)timings.push(elapsed);
    const roster=observationRoster(world),sample=step%sampleEvery===0;
    const ships=[...roster.values()].filter(({ship})=>!ship.disabled);
    if(sample)counts.push(ships.length);
    for(const {ship,wave} of ships){
      const old=previous.get(ship.id),distanceToPilot=range(ship,pilot),near=distanceToPilot<=4000;
      const moving=old&&range(ship,old)>=1;
      const forward=distanceToPilot<=3000 && distanceToPilot>0 && ((ship.x-pilot.x)*direction.x+(ship.y-pilot.y)*direction.y+(ship.z-pilot.z)*direction.z)/distanceToPilot>=Math.SQRT1_2;
      const patrol=ship.kind==='patrol'||wave?.contractId==='patrol'||!!wave?.security||!!wave?.occupation;
      const faction=ship.fleetFaction??ship.faction;
      const navy=!!faction&&!['civilian','independent','outlaw','raider','pirate'].includes(faction);
      if(sample&&near&&moving){
        flags.ambient=true;
        if(navy){
          flags.faction=true;visibleFactions.add(faction);if(forward)flags.forwardFaction=true;
        }
        if(patrol)flags.patrol=true;
        if(forward){
          flags.forwardAmbient=true;if(patrol)flags.forwardPatrol=true;
          // Freighter describes the civilian hull, even if the owning fleet has a navy faction.
          if(ship.kind==='freighter'&&!['smuggling','piracy'].includes(wave?.contractId)&&
            !(ship.frontierEventId&&world.frontierEncounter?.type==='smuggling'))flags.forwardCivilian=true;
          if(navy && wave && ship.kind!=='freighter' && ship.aggressor!==pilot.id){
            // Require a moving, active cargo ship in the same formation within 2 km.
            const cargo=wave.members.find(peer=>{
              const before=previous.get(peer.id);
              if(peer===ship||peer.kind!=='freighter'||peer.disabled||peer.destroyed||peer.inTransit||!before||range(peer,ship)>2000)return false;
              const a=[ship.x-old.x,ship.y-old.y,ship.z-old.z],b=[peer.x-before.x,peer.y-before.y,peer.z-before.z];
              const lengths=Math.hypot(...a)*Math.hypot(...b);
              return Math.hypot(...b)>=1&&lengths>0&&(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/lengths>=.5;
            });
            const convoy=!!cargo&&!['smuggling','piracy'].includes(wave.contractId)&&!ship.npcTarget&&!ship.alertSeconds&&!ship.returningToRoute&&!wave.gatePhase&&wave.stance!=='engaged';
            const gate=['arrival','departure'].includes(wave.gatePhase);
            const order=patrolOrder(world,ship);
            const dispatch=!!order&&['repair','supply','defend','watch','escort','challenge'].includes(order.mode);
            const combat=!!ship.npcTarget&&!!roster.get(ship.npcTarget)&&!roster.get(ship.npcTarget).ship.disabled;
            if(convoy)flags.forwardConvoyEscort=true;
            if(gate)flags.forwardGateMovement=true;
            if(dispatch)flags.forwardDispatch=true;
            if(combat)flags.forwardFactionCombat=true;
            if(convoy||gate||dispatch||combat)flags.forwardPurposefulFaction=true;
          }
        }
      }
      if(near&&ship.aggressor===pilot.id){flags.playerTargeted=true;if(isPirate(ship,wave))flags.raid=true;}
    }
    if(sample)for(const {ship} of ships)previous.set(ship.id,{x:ship.x,y:ship.y,z:ship.z});
    observeCombat(world,pilot,roster,previousRoster,flags,fights);
    previousRoster=roster;
    observeOptional(world,pilot,flags);
    if(pilot.disabled||pilot.trainingRecoverySeconds){disabled=true;break;}
    if(step===duration*hz)reached=true;
  }
  return {...route,seed,warmupSeconds,warmClash,gate:from,portShoulder:to,duration,completed:reached,disabled,...flags,
    fights:[...fights.values()],factions:[...visibleFactions].sort(),counts,timings};
}

// Separate unmeasured run warms modules and JIT; each visit also has seeded simulation warmup.
visit(routes[0],seeds[0],false);
const rows=[];
for(const route of routes)for(const seed of seeds)rows.push(visit(route,seed));
const categories={ambient:'ambient',faction:'faction',patrol:'patrol',forwardAmbient:'forwardAmbient',forwardFaction:'forwardFaction',
  forwardPatrol:'forwardPatrol',forwardCivilian:'forwardCivilian',forwardPurposefulFaction:'forwardPurposefulFaction',
  forwardConvoyEscort:'forwardConvoyEscort',forwardGateMovement:'forwardGateMovement',forwardDispatch:'forwardDispatch',
  forwardFactionCombat:'forwardFactionCombat',optional:'optional',optionalNoncombat:'optionalNoncombat',customsWarrant:'customsWarrant',
  distressContact:'distressContact',npcConflict:'conflict',
  factionCombat:'factionCombat',piratesVsCivilian:'piratesVsCivilian',unattributedCombat:'unattributedCombat',playerRaid:'raid',playerTargeted:'playerTargeted'};
const summary=items=>{
  const n=items.length;
  const categoryCounts=Object.fromEntries(Object.entries(categories).map(([name,key])=>[name,items.filter(row=>row[key]).length]));
  const percentages=Object.fromEntries(Object.entries(categoryCounts).map(([name,count])=>[name+'Pct',round(100*count/n)]));
  const counts=items.flatMap(row=>row.counts),timings=items.flatMap(row=>row.timings);
  return {visits:n,completed:items.filter(row=>row.completed).length,disabled:items.filter(row=>row.disabled).length,
    categoryCounts,...percentages,
    activeShipsMedian:round(percentile(counts,.5)),activeShipsP95:round(percentile(counts,.95)),tickMsMedian:round(percentile(timings,.5)),tickMsP95:round(percentile(timings,.95))};
};
const years=[...new Set(routes.map(row=>row.year))].sort((a,b)=>a-b);
console.log(JSON.stringify({seeds,hz,suite:fronts?'fronts':'default',method:{
  route:`Fresh seeded region, ${fronts?'30–150':'30–90'} s docked warmup with normal clocks, scripted flight from ${fronts?'the first gate slot release pose':'the central gate exit'} to the orbital-port shoulder. The pilot ignores encounters and bypasses flight controls. Completion means reaching the shoulder. A closed control samples the approach without docking.`,
  movement:'Active NPC moved at least 1 m over a 0.5 s sample within 4 km. Forward sightings use 3 km and a 45° half-angle. Purposeful faction movement requires a convoy escort, gate movement, patrol dispatch or active NPC target.',
  combat:'An attributable live shot or current-tick impact and both NPC parties must be within 4 km of the pilot. Fleet sides use the participants’ operating factions. The factions, pirate-on-civilian attack and unidentified armed contact categories are subsets of all observed NPC combat. Abstract clashes and target locks alone do not qualify.',
  player:'Player targeted means an active ship selected the pilot within 4 km. Player raid requires an identified pirate or raider selected the pilot. The optional contact metric includes local distress broadcasts and customs warrants. The optional noncombat metric counts recovery broadcasts without attackers. Categories may overlap.',
  timings:'Tick durations cover the focused region and omit warmup and observation. This line-of-sight proxy does not simulate visibility, occlusion or client rendering.',
},overall:summary(rows),routes:routes.map(route=>({id:route.system,...route,...summary(rows.filter(row=>row.route===route.route))})),
years:years.map(year=>({year,...summary(rows.filter(row=>row.year===year))})),visits:rows.map(({counts,timings,...row})=>({
  ...row,ticks:timings.length,tickMsMedian:round(percentile(timings,.5)),tickMsP95:round(percentile(timings,.95)),
}))},null,2));
