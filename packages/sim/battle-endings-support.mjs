// Real battles for battle-endings.test.mjs, and a measure of how the two sides behave once one of them is decided: how long ships of
// both navies stay near each other without firing and without drawing apart.
import {stampWorldWar} from './faction-war.mjs';
import {advanceClashes,requestRouteClash} from './fleet-ops.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const afloat=ship=>!ship.destroyed&&!ship.disabled&&!ship.departed&&ship.hull>0;
export const clashWaves=world=>world.fleetWaves.filter(wave=>world.clash.waveIds?.includes(wave.id));
export const nearReach=2500;

function scene(systemId,year,flags,seed){
  const world=seedSimRandom(createWorld(systemId),seed),region=new Map([[systemId,world]]);
  region.missionGraph={year,flags,resolved:[],completed:[]};
  worldRegions.set(world,region);
  stampWorldWar(world,year,flags,false);
  // The clock of the flight, not of the test machine.
  region.clock=world.clock=()=>world.tick*1000/30;
  addPilot(world,'watcher','Watcher');
  const tough=1e6;
  const pilot=Object.assign(world.pilots.get('watcher'),{docked:false,portId:undefined,
    hull:tough,maxHull:tough,armor:tough,maxArmor:tough,shield:tough,maxShield:tough});
  return {world,region,pilot};
}

// A resistance raid on the occupied Narn homeworld. `reinforced`: the Dag'Kar brings a G'Quan and two fighters.
export function raid(seed,reinforced=true){
  const battle=scene('narn',2259,{'canon.narnSurrender':true},seed),{world,pilot}=battle;
  Object.assign(pilot,{x:0,y:0,z:0});
  tick(world,.1);
  Object.assign(world.clash,{count:reinforced?1:2,timer:0});
  world.watchSeconds=100;
  for(let i=0;i<200&&world.clash.phase!=='live';i++)tick(world,.5);
  return battle;
}

// A route battle, met by a pilot who came out of the gate and flew to its edge. `previous`: the scene before it in the theatre's rotation.
export function routeBattle(seed,{systemId='ragesh',year=2259,previous='convoy-interception'}={}){
  const battle=scene(systemId,year,{},seed),{world,pilot}=battle;
  Object.assign(pilot,gatePoint(world.gate,0,170,-1850),{yaw:gateYaw(world.gate,Math.PI)});
  world.frontierClock=-500;
  advanceClashes(world,0,{});
  world.clash.row=previous;
  if(!requestRouteClash(world,localRouteLanes(world)[0],pilot))return;
  for(let i=0;i<8&&world.clash.phase==='abstract';i++){
    const {center}=world.clash,angle=i*Math.PI/4;
    Object.assign(pilot,{x:center.x+3900*Math.cos(angle),y:center.y,z:center.z+3900*Math.sin(angle)});
    advanceClashes(world,1,{});
  }
  return world.clash.phase==='live'?battle:undefined;
}

// The pilot hangs above the fight, close enough to be a witness.
function witness({world,pilot}){
  const ships=clashWaves(world).flatMap(wave=>wave.members).filter(afloat);
  if(!ships.length)return;
  const middle=axis=>ships.reduce((sum,ship)=>sum+ship[axis],0)/ships.length;
  Object.assign(pilot,{x:middle('x'),y:middle('y')+2200,z:middle('z'),vx:0,vy:0,vz:0,speed:0});
}

const givingWay=wave=>wave.members.some(afloat)&&wave.members.filter(afloat).every(ship=>ship.retreating||ship.withdrawal||ship.missionVortex?.kind==='depart');

/** Fly until one side leaves or the battle is decided. Returns the simulated seconds it took, or undefined. */
export function flyToEnd(battle,{dt=.1,limit=420,each}={}){
  const {world}=battle;
  for(let t=0;t<limit;t+=dt){
    witness(battle);
    tick(world,dt);
    each?.(world,t);
    if(world.clash.phase!=='live')return;
    if(world.clash.endedAt!=null||clashWaves(world).some(givingWay))return t;
  }
}

const navyShips=(world,sides)=>[...world.fleetWaves.flatMap(wave=>wave.members.map(ship=>({ship,side:wave.faction}))),
  ...(world.traffic??[]).map(ship=>({ship,side:ship.fleetFaction??ship.faction}))]
  .filter(({ship,side})=>sides.includes(side)&&afloat(ship)&&!ship.inTransit&&fleetFits[ship.hullId]?.weapon);

/**
 * Watch `seconds` after the end. An idle pair: warships of the two sides within 2.5 km of each other, neither has fired for 8 s and
 * they are not drawing apart. `idle`: seconds with such a pair; `shipSeconds`: summed over ships; `still`: the longest a ship lay
 * below 5 m/s in reach of an enemy; `together`: seconds with ships of both sides leaving near one another.
 */
export function watchEnding(battle,{seconds=180,dt=.1,each}={}){
  const {world}=battle,{sides}=world.clash,ended=sides.slice(),clash=world.clash,count=clash.count;
  const fired=new Map(),last=new Map(),stillFor=new Map(),result={idle:0,shipSeconds:0,still:0,together:0,cleared:undefined};
  const step=.5;
  let due=0;
  for(let t=0;t<seconds;t+=dt){
    witness(battle);
    tick(world,dt);
    each?.(world,t);
    for(const shot of world.shots)fired.set(shot.ownerId,t);
    for(const impact of world.impacts)if(impact.tick===world.tick)fired.set(impact.ownerId,t);
    if(result.cleared===undefined&&clash.count!==count)result.cleared=t;
    if((due-=dt)>0)continue;
    due=step;
    const ships=navyShips(world,ended),idle=new Set(),near=new Set();
    let pairs=false,leavers=false;
    for(const a of ships)if(a.side===ended[0])for(const b of ships)if(b.side===ended[1]){
      const key=a.ship.id+'|'+b.ship.id,gap=range(a.ship,b.ship),before=last.get(key);
      last.set(key,gap);
      if(gap>nearReach)continue;
      near.add(a.ship).add(b.ship);
      const leaving=[a,b].every(({ship})=>ship.retreating||ship.withdrawal||ship.missionVortex?.kind==='depart');
      if(leaving)leavers=true;
      const quiet=[a,b].every(({ship})=>t-(fired.get(ship.id)??-Infinity)>8);
      if(!quiet||before===undefined||(gap-before)/step>5)continue;
      pairs=true;idle.add(a.ship).add(b.ship);
    }
    for(const {ship} of ships){
      const held=near.has(ship)&&Math.hypot(ship.vx??0,ship.vy??0,ship.vz??0)<5?(stillFor.get(ship)??0)+step:0;
      stillFor.set(ship,held);
      result.still=Math.max(result.still,held);
    }
    if(pairs)result.idle+=step;
    if(leavers)result.together+=step;
    result.shipSeconds+=idle.size*step;
  }
  return result;
}
