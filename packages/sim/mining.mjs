import {asteroidAssay,damageAsteroid,deepAssayRadius,miningDebrisView,rockBroken,rockReserve,tungstenId} from './asteroid-fracture.mjs';
export {asteroidAssay,deepAssayRadius,tungstenId};
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {nearbyAsteroids,firstBeltAsteroid} from './outer-asteroids.mjs';
export const miningDefinition=Object.freeze({range:115,cooldownTicks:90,sellPorts:['spur','harbor'],unitPrice:14});
const trackedProspects=new WeakMap();
function containsTungsten(rock) {
 return asteroidAssay(rock).oreType===tungstenId;
}
// Drillworks and the bonded exchange pay the industrial rate. Other markets buy bulk ore.
export function oreSalePrice(port) {
 if(!port?.services?.market)return 0;
 return miningDefinition.sellPorts.includes(port.id) ? miningDefinition.unitPrice : 9;
}
// Sells `count` ore at `price` each. Used by the single sellOre order and by the sellMarket batch.
export function sellOreUnits(account,price,count=1){
  account.ore-=count;account.credits+=price*count;
}
function approachDistance(p,rock) {
 const distance=Math.hypot(p.x-rock.x,p.y-rock.y,p.z-rock.z);
 return Math.max(0,distance-rock.radius);
}
function drift(p,rock) {
 return Math.hypot(p.vx-rock.vx,p.vy-rock.vy,p.vz-rock.vz);
}
function nearestRock(world,p,rocks) {
 // Exhausted rocks still stop shots, but a utility extractor selects reachable ore first.
 return rocks.sort((a,b)=>Number(rockReserve(world,b)>0)-Number(rockReserve(world,a)>0) ||
   approachDistance(p,a)-approachDistance(p,b) || a.id.localeCompare(b.id))[0];
}
// A pilot can brake or pass a nearer ordinary rock without losing a detected
// high-grade deposit. Only actual rocks currently inside sensor range qualify.
function prospectFor(world,pilot,rocks) {
 const available=rock=>containsTungsten(rock) && rockReserve(world,rock)>0;
 const previous=trackedProspects.get(pilot);
 const prospect=rocks.find(rock=>rock.id===previous && available(rock)) || rocks.find(available);
 if(prospect)trackedProspects.set(pilot,prospect.id);
 else trackedProspects.delete(pilot);
 return prospect;
}
function miningWaypoint(rock,name) {
 // Leave enough room for a second pilot and for the rock to drift before a cut.
 return {id:rock.id,kind:'asteroid',name,radius:rock.radius+miningDefinition.range*.6,x:rock.x,y:rock.y,z:rock.z};
}
export function mine(world,pilotId,hitRockId) {
 const p=world?.pilots.get(pilotId); if(!p) return;
 const fail=message=>{p.account.miningMessage=message;return false;};
 if(p.docked || p.jump || p.disabled || p.trainingRecoverySeconds) return fail('Launch and approach an ore asteroid to mine.');
 const rocks=nearbyAsteroids(world,p,miningDefinition.range).filter(rock=>!rockBroken(world,rock) && approachDistance(p,rock)<=miningDefinition.range);
 const selectedId=hitRockId || trackedProspects.get(p);
 const selected=rocks.find(candidate=>candidate.id===selectedId);
 const rock=hitRockId ? selected : selected && rockReserve(world,selected)>0 ? selected : nearestRock(world,p,rocks);
 if(!rock || rockBroken(world,rock))return fail('Fly within 115 m of an intact asteroid to use the cutter.');
 if(drift(p,rock)>30) return fail('Match the asteroid’s drift to within 30 m/s before extraction.');
 if(world.tick<(p.miningReadyTick || 0)) return fail('Extractor cooling down.');
 const tool=resolvePilotLoadout(p)?.miningYield || 1;
 damageAsteroid(world,rock,tool===2?68:38,p);
 p.miningReadyTick=world.tick+miningDefinition.cooldownTicks;
 return true;
}
export function miningView(world,pilot) {
 const common={...miningDebrisView(world,pilot),range:miningDefinition.range,cooldownSeconds:Math.ceil(Math.max(0,(pilot?.miningReadyTick || 0)-world.tick)/30)};
 const rocks=pilot && !pilot.docked ? nearbyAsteroids(world,pilot,1200).filter(rock=>!rockBroken(world,rock)) : [];
 const nearby=nearestRock(world,pilot,rocks);
 const prospect=nearby && prospectFor(world,pilot,rocks);
 if(pilot && !nearby)trackedProspects.delete(pilot);
 if(!pilot || pilot.docked)return null;
 const surveyed=firstBeltAsteroid(world),survey=rockBroken(world,surveyed)?null:surveyed;
 if(!survey && !nearby)return {...common,id:null,reserve:0,nearby:false};
 const conductingLocalCut=nearby && approachDistance(pilot,nearby)<=miningDefinition.range &&
   prospect && approachDistance(pilot,prospect)>miningDefinition.range;
 const rock=conductingLocalCut ? nearby : prospect || nearby || survey;
 const tungsten=containsTungsten(rock);
 const contact=nearby && rock.id!==survey?.id ? miningWaypoint(rock,tungsten?'Tungsten-bearing asteroid':'Local ore asteroid') : undefined;
 const alternate=conductingLocalCut && miningWaypoint(prospect,'Tungsten-bearing asteroid');
 return {...common,id:contact?.id ?? survey.id,tungsten,reserve:rockReserve(world,rock),
   distance:Math.round(approachDistance(pilot,rock)),relativeSpeed:Math.round(drift(pilot,rock)*10)/10,
   inRange:approachDistance(pilot,rock)<=miningDefinition.range,slowEnough:drift(pilot,rock)<=30,
   nearby:!!nearby,contact,prospect:alternate || undefined,waypoint:survey?miningWaypoint(survey,'Surveyed ore asteroid'):undefined};
}
