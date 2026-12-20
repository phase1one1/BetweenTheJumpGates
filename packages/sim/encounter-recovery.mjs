import {encounterPositionClear} from './encounter-locations.mjs';
import {limitSalvageCaches} from './salvage-caches.mjs';
import {shipBlastProfile} from './ship-blast.mjs';

// Canisters and pods share the same cap per system, separate from pilot drops.
export const recoveryPool='battle-recovery';

export function recoveryWitness(world,ship){
  return [...world.pilots.values()].some(pilot=>pilot.hull>0&&!pilot.destroyed&&!pilot.disabled&&
    !pilot.departed&&!pilot.docked&&!pilot.jump&&!pilot.replayBaseline&&!pilot.trainingRecoverySeconds&&
    Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=5000);
}

export function addEncounterRecovery(world,positionSource,id,makeContact){
  if(world.traffic.some(ship=>ship.id===id))return;
  const {x,y,z}=positionSource,offset=shipBlastProfile(positionSource).blastRadius+35;
  const position=[{x,y:y+offset,z},{x:x+offset,y,z},{x:x-offset,y,z}]
    .find(point=>encounterPositionClear(world,point,40));
  if(!position)return;
  const contact=makeContact(position);
  limitSalvageCaches(world,recoveryPool);
  world.traffic.push(contact);
  return contact;
}
