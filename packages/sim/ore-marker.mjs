// Where a supply order for goods that are cut from rock sends a pilot who does not have them yet: to the nearest rock that still holds them.
// A supply objective asks for it with `mined`, for goods that ports sell too; bulk ore, which nobody sells, always works this way.
// Only in the order's own system: elsewhere the marker leads back there. Once enough is aboard it leads to the berth again.
import {asteroidAssay,deepAssayRadius,rockBroken,rockReserve,tungstenId} from './asteroid-fracture.mjs';
import {nearbyAsteroids} from './outer-asteroids.mjs';
import {miningDefinition} from './mining.mjs';

const REFRESH_TICKS=90,REACH=[3000,6000];
// Metres short of the surface, on the side of the system's centre. It stands clear of the rock, so nobody flies into it, and well inside the cutter's
// reach, so a pilot who stops at the marker, or a little short of it, can cut.
const CLEAR=miningDefinition.range*.4;
const found=new WeakMap();// pilot -> {commodityId, world, tick, rock}
export const minedGoods=id=>id==='ore'||id===tungstenId;
const holds=(world,rock,id)=>!rock.giant&&asteroidAssay(rock).oreType===id&&!rockBroken(world,rock)&&rockReserve(world,rock)>0;
// A broken rock whose minerals still float about is still the place to be.
const loose=(world,rock)=>!!world.mining?.looseOre?.[rock.id]?.chunks?.length;
const away=(pilot,rock)=>Math.hypot(pilot.x-rock.x,pilot.y-rock.y,pilot.z-rock.z)-rock.radius;

function nearestRock(world,pilot,id){
  const radial=Math.hypot(pilot.x,pilot.y,pilot.z),out=deepAssayRadius+1500;
  // Tungsten lies far out: from nearer in, the search is straight outward from where the pilot is.
  const from=id!==tungstenId||radial>=out?pilot:radial<1?{x:out,y:0,z:0}:{x:pilot.x*out/radial,y:pilot.y*out/radial,z:pilot.z*out/radial};
  for(const range of REACH){
    const rocks=nearbyAsteroids(world,from,range).filter(rock=>holds(world,rock,id));
    if(rocks.length)return rocks.reduce((best,rock)=>away(pilot,rock)<away(pilot,best)?rock:best);
  }
}
/** {name, position} of the rock to cut, or undefined. The same rock until it is spent. */
export function oreMarker(world,pilot,id){
  if(!minedGoods(id)||!world?.systemId)return;
  let row=found.get(pilot);
  if(!row||row.world!==world||row.id!==id||world.tick<row.tick||world.tick-row.tick>=REFRESH_TICKS){
    const old=row?.world===world&&row.id===id&&row.rock;
    const same=old&&(loose(world,old)?old:nearbyAsteroids(world,placed(old,world.tick-row.tick),200).find(rock=>rock.id===old.id&&holds(world,rock,id)));
    row={world,id,tick:world.tick,rock:same||nearestRock(world,pilot,id)};found.set(pilot,row);
  }
  if(!row.rock)return;
  const at=placed(row.rock,world.tick-row.tick),r=Math.hypot(at.x,at.y,at.z)||1,share=1-(row.rock.radius+CLEAR)/r;
  return {name:id===tungstenId?'Tungsten-bearing asteroid':'Ore asteroid',position:[at.x*share,at.y*share,at.z*share]};
}
const placed=(rock,ticks)=>({x:rock.x+(rock.vx??0)*ticks/30,y:rock.y+(rock.vy??0)*ticks/30,z:rock.z+(rock.vz??0)*ticks/30});
