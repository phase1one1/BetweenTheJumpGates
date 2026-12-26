// Centauri-Narn battles concentrate on the border: real galaxy, real belligerents rows, real worlds.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {battleCueFor} from './clash-aid.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {borderOf,borderSystems,clashPairs,opposingFactions,stampWorldWar,belligerentRows,warLevelOf} from './faction-war.mjs';
import {createRegion,plotCourse,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {hasPartsHull} from './capital-hulls.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';

const alive=craft=>!craft.destroyed && !craft.disabled && craft.hull>0;
const warWorld=(systemId,year,flags={})=>{const world=createWorld(systemId);stampWorldWar(world,year,flags,false);return world;};
const row=id=>belligerentRows.find(entry=>entry.id===id);
const war=()=>({...row('centauri-narn-war'),b:['narn']});

// Start on the arrival leg and follow any reported bearing through the real helm.
function secondsToLiveClash(systemId,year,limit=900){
  const region=seedSimRandom(createRegion(),1),world=region.get(systemId);
  region.missionGraph={year,flags:{},resolved:[],completed:[]};
  region.measureFocus=true;
  addPilot(world,'watcher','watcher');
  const pilot=world.pilots.get('watcher');
  // Kar Desh has an ambient outlaw fleet that shoots an idle watcher dead in seconds; a dead pilot is not watching, so the watcher is made sturdy.
  Object.assign(pilot,gatePoint(world.gate,0,170,-1850),{yaw:gateYaw(world.gate,Math.PI),docked:false,portId:undefined,
    hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  const dt=.1;
  let plotted;
  for(let step=1;step<=limit/dt;step++){
    tickRegion(region,dt);
    if(world.fleetWaves.some(wave=>wave.clashId!==undefined && wave.members.some(alive)))return {t:step*dt,world};
    const cue=world.clash?.phase==='abstract' && battleCueFor(world,pilot);
    if(cue && cue.id!==plotted){
      assert.ok(plotCourse(world,pilot.id,{destination:systemId,intercept:true}),'a reported clash can be plotted');
      plotted=cue.id;
    }
  }
  return {t:null,world};
}

test('the Centauri-Narn border: the closest systems of each side, with their jump distances',()=>{
  const border=borderSystems(war());
  assert.deepEqual(border.map(entry=>entry.id).sort(),['kar_desh_belt','selari_crossing']);
  assert.ok(border.every(entry=>entry.distance===2));
  assert.equal(borderOf('gthar_approach',war()).rank,1);
  assert.equal(borderOf('narn',war()).rank,2);
  assert.equal(borderOf('centauri_prime',war()).rank,1);
  assert.equal(borderOf('epsilon',war()),null,'a neutral system is on neither side');
  const factor=id=>borderOf(id,war()).factor;
  assert.ok(factor('kar_desh_belt')>factor('gthar_approach') && factor('gthar_approach')>factor('narn'),'border > interior > deep');
});

test('2259: a pilot in a border system sees a live Centauri-Narn clash within six minutes, with no envelope war level there',()=>{
  for(const system of ['kar_desh_belt','selari_crossing']){
    const {t,world}=secondsToLiveClash(system,2259,360);
    assert.ok(t!==null,system+' has a live clash within 6 minutes');
    assert.equal(warLevelOf(system,2259),0,system+' uses the canonical active war independently of envelope pressure');
    const factions=new Set(world.fleetWaves.filter(wave=>wave.clashId!==undefined).map(wave=>wave.faction));
    assert.deepEqual([...factions].sort(),['centauri','narn']);
  }
});

test('2258: a border skirmish stays small or is a short show of heavy ships, only on the border, and the navies pass elsewhere',()=>{
  const {t,world}=secondsToLiveClash('kar_desh_belt',2258,900);
  assert.ok(t!==null,'a skirmish starts at the border');
  const waves=world.fleetWaves.filter(wave=>wave.clashId!==undefined);
  assert.equal(waves.length,2);
  const heavy=waves.map(wave=>wave.members.filter(craft=>hasPartsHull(craft.hullId)).length);
  if(routeClashScale(world,world.clash)){
    assert.equal(routeClashScale(world,world.clash).size,'warships');
    assert.ok(heavy.every(count=>count>=1&&count<=2),'one or two heavy ships a side: '+heavy);
  }else for(const [i,wave] of waves.entries())assert.ok(wave.members.length<=2&&!heavy[i],'at most two light ships a side');
  // Ragesh is not on the border, but the skirmish row names it as a theater: the canon Ragesh 3 raid (Midnight on the Firing Line).
  assert.deepEqual(clashPairs(warWorld('ragesh',2258)).map(pair=>pair.id),['centauri-narn-skirmish'],'Ragesh is the canon raid theater');
  assert.deepEqual(clashPairs(warWorld('narn',2258)),[]);
  assert.equal(opposingFactions(warWorld('kar_desh_belt',2258),'centauri','narn'),true);
  assert.equal(opposingFactions(warWorld('gorash',2258),'centauri','narn'),false,'no shooting inland before the war');
});

test('Babylon 5 stays quiet in 2258 and 2259',()=>{
  for(const year of [2258,2259]){
    const world=warWorld('epsilon',year);
    addPilot(world,'w','w');
    Object.assign(world.pilots.get('w'),{x:0,y:0,z:1800,docked:false,portId:undefined});
    for(let i=0;i<800;i++){tick(world,.5);world.clash&&(world.clash.timer=0);}
    assert.ok(!world.fleetWaves.some(wave=>wave.clashId!==undefined),'no clash at Babylon 5 in '+year);
  }
});

test('clash frequency in 2259 is ordered border > interior > deep',()=>{
  // Count live-clash starts over the same simulated hour with a watching pilot in each system.
  const starts=system=>{
    const world=warWorld(system,2259);
    addPilot(world,'w','w');
    Object.assign(world.pilots.get('w'),{x:0,y:0,z:1800,docked:false,portId:undefined});
    let n=0,prev=0;
    for(let t=0;t<3600;t+=1){
      tick(world,1);
      const count=world.clash?.count ?? 0;
      if(count>prev){n+=count-prev;prev=count;}
    }
    return n;
  };
  const border=starts('kar_desh_belt'),interior=starts('gthar_approach'),deep=starts('gorash');
  assert.ok(border>interior,'border '+border+' vs interior '+interior);
  assert.ok(interior>=deep,'interior '+interior+' vs deep '+deep);
});
