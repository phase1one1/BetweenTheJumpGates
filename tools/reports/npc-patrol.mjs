// Seeded, stationary-observer microbenchmark. Never import into the game.
// Linux Node: node tools/reports/npc-patrol.mjs [seed ...]
import {bareMission} from '../../packages/sim/bare-mission.mjs';
import {rig5,fallDefinition,real} from '../../packages/sim/chapter5-fixture.mjs';
import {fallOrbit} from '../../content/missions/chapter5.mjs';

function battle(seed,chapter){
  if(chapter===5){
    const [x,y,z]=fallOrbit.points.marker;
    return rig5(seed,fallDefinition(),{systemId:'centauri_prime',at:[x,y,z-600]});
  }
  const def=structuredClone(real('ch4-darkness-light'));
  const at=def.nodes.leg.objective.position;
  def.requirements={};def.start='line';bareMission(def);
  delete def.nodes.taken;delete def.nodes.muster;delete def.nodes.leg;
  return rig5(seed,def,{systemId:'sol',at});
}

function measure(seed,chapter){
  const {driver,p,world,run,region}=battle(seed,chapter);
  // Isolate active systems when profiling NPC cost. Omit --focus for full ticks.
  region.measureFocus=process.argv.includes('--focus');
  const times=[],last=new Map(),groups=new Map();
  for(let tick=0;tick<600;tick++){
    const start=performance.now();
    driver.step([[p,{}]]);
    if(tick>=60)times.push(performance.now()-start);
    for(const s of world.traffic){
      if(s.missionRun!==run.id||s.destroyed||s.hull<=0||s.disabled||s.missionDeparted||
         s.missionHold||s.missionCeased||s.inTransit||s.retreating||s.withdrawal)continue;
      const id=s.missionGroup;
      if(!groups.has(id))groups.set(id,{samples:0,stationary:0,untasked:0,switches:0,firstTarget:null});
      const g=groups.get(id),target=s.npcTarget||s.aggressor;
      g.samples++;
      if(!s.missionAnchored&&Math.hypot(s.vx,s.vy,s.vz)<1)g.stationary++;
      if(!target){g.untasked++;continue;}
      g.firstTarget??=(tick+1)/30;
      if(last.has(s.id)&&last.get(s.id)!==target)g.switches++;
      last.set(s.id,target);
    }
  }
  if(!groups.size)throw Error('No active ships for chapter '+chapter);
  times.sort((a,b)=>a-b);
  const ms=q=>+times[Math.floor(q*times.length)].toFixed(3);
  return {seed,chapter,p50ms:ms(.5),p95ms:ms(.95),p99ms:ms(.99),groups:Object.fromEntries(groups)};
}
const seeds=process.argv.slice(2).filter(x=>x!=='--focus').map(Number);
if(!seeds.every(Number.isSafeInteger))throw Error('Expected integer seeds');
for(const chapter of [4,5])for(const seed of seeds.length?seeds:[1,2,3]){
  console.log(JSON.stringify(measure(seed,chapter)));
}
