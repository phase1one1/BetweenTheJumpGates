// Story scene hold: ambient ships leave staged mission ships alone. A pilot has the same protection only during an in-flight
// decision. Normal flight, including combat and travel between scenes, remains open to ambient encounters.
//   - acquirePilotTarget (npc-engagement.mjs) skips held pilots, and
//   - applySceneHold clears any ambient aggressor/npcTarget that points at a held pilot or a held mission ship, once per tick, before NPC fire
//     (trainingResponse). That covers faction war, fleet ops, patrols, ambushes and bounty hunters without a hook in each.
// The one exception is the mission side's deliberate help (assistMissionSide): a navy ship whose npcTarget is its assistTarget keeps it.
// The held set is derived every tick by mission-scene-hold.mjs and kept off the save (a WeakMap per world). This module imports nothing.
// A story shot with a camera of its own holds the pilots of its mission as well, and nothing hurts them until it ends: `sheltered` (combat-strike.mjs applyHit).
const holds=new WeakMap();// world -> {pilots:Set<pilotId>, ships:Set<shipId>, sheltered:Set<pilotId>}
export const pilotSheltered=(world,pilot)=>Boolean(world && pilot?.account && holds.get(world)?.sheltered?.has(pilot.id));
export const setSceneHold=(world,hold)=>{if(hold)holds.set(world,hold);else holds.delete(world);};
export const sceneHold=world=>holds.get(world);
export const pilotHeld=(world,pilot)=>Boolean(pilot && holds.get(world)?.pilots.has(pilot.id));
const ambient=ship=>ship && !ship.missionEntity && !ship.account;
export function applySceneHold(world){
  const hold=holds.get(world);
  if(!hold)return;
  try{
    const seen=new Set();
    const visit=ship=>{
      if(!ambient(ship) || seen.has(ship))return;
      seen.add(ship);
      if(ship.aggressor && hold.pilots.has(ship.aggressor))ship.aggressor=null,ship.alertSeconds=0;
      if(ship.npcTarget && hold.ships.has(ship.npcTarget) && ship.assistTarget!==ship.npcTarget){
        ship.npcTarget=null;
        if(!ship.aggressor)ship.alertSeconds=0;
      }
    };
    for(const ship of world.traffic??[])visit(ship);
    for(const ship of world.ambientTraffic??[])visit(ship);
    for(const wave of world.fleetWaves??[])for(const ship of wave.members??[])visit(ship);
  }catch(error){console.error('Scene hold sweep failed:',error);}
}
