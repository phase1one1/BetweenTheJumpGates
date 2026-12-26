import {routeFleetHeadroom,routeFleetTarget} from './route-battle-fleet.mjs';
import {routeMusterActive,routePatrolTargets} from './route-battle-state.mjs';
import {routeScene} from './route-clashes.mjs';
import {inProtectedSpace} from './navy-carriers.mjs';
import {neutralSystems,opposingFactions} from './faction-war.mjs';
import {chaseRange,SENSOR_RANGE_MIN,SENSOR_RANGE_MAX} from './npc-engagement.mjs';
import {planPatrolResponse,commitPatrolOrder} from './patrol-response.mjs';
import {fleetFits,effectiveTime} from './fleet-roster.mjs';
import {fightingRetreat} from './fleet-withdraw.mjs';

const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const NON_NAVY_FACTIONS=new Set(['civilian','outlaw','pirate','smuggler']);
/** A warship of a navy faction (patrol or escort hull), whatever its crew role: the HUD calls it a navy ship, not a protected civilian. */
export function navyWarship(craft){
  const faction=craft.fleetFaction ?? craft.faction;
  return Boolean(faction) && !NON_NAVY_FACTIONS.has(faction) && !craft.account && craft.legalRole==='civilian' &&
    craft.kind!=='freighter' && Boolean(fleetFits[craft.hullId]?.weapon);
}
/** An armed warship of a navy faction that sits in world.traffic (not a mission ship, pilot, bounty hunter or pirate). */
export function navyTrafficShip(craft,faction=craft.fleetFaction ?? craft.faction){
  return Boolean(faction) && !NON_NAVY_FACTIONS.has(faction) && !craft.account && !craft.missionEntity && !craft.bountyContract &&
    !craft.frontierRole && craft.legalRole!=='pirate' && craft.legalRole!=='smuggler' && craft.kind!=='raider' && craft.kind!=='freighter' &&
    !craft.destroyed && !craft.disabled && Boolean(fleetFits[craft.hullId]?.weapon);
}
export function acquireRivals(world,departureQueue) {
  const orders=planPatrolResponse(world);
  const ships=[];
  const mustering=routeMusterActive(world);
  const localScene=world.clash?.phase==='live'&&!world.clash.authored&&!neutralSystems.has(world.systemId)?
    routeScene(world.clash.row):undefined;
  const reportRange=chaseRange(0);
  // An actual loss calls in the side's patrols on the report bearing.
  // Until then, an ordinary navy ship can engage only under campaign war rules.
  const distressedSides=new Set();
  if(localScene)for(const wave of world.fleetWaves)if(wave.clashId===world.clash.count&&
    wave.members.some(ship=>!ship.departed&&(ship.destroyed||ship.disabled)))distressedSides.add(wave.faction);
  const majorId=world.clash?.phase==='live'&&world.clash.endedAt===null&&world.clash.elapsed>30&&routeFleetHeadroom(world)>0?
    world.clash.count:undefined;
  function enlist(craft,faction,ready,scene,lead=false,major=false,respond=true){
    // The transport is a target only inside its own engagement.
    const armed=Boolean(fleetFits[craft.hullId]?.weapon);
    if(ready && !craft.inTransit && !craft.disabled && !craft.destroyed && (armed||scene)){
      const responder=!!localScene && !scene && respond && (faction===localScene.a||faction===localScene.b) &&
        !craft.retreating && !craft.withdrawal && !craft.missionHold && !craft.missionHoldFire && navyTrafficShip(craft,faction);
      ships.push({craft,faction,scene,lead,major,armed,responder,leaving:fightingRetreat(craft)});
    }
    else craft.npcTarget=null;
  }
  for(const wave of world.fleetWaves){
    wave.members.forEach((craft,i)=>{
      if(wave.standing)enlist(craft,wave.faction,!craft.retreating && !craft.withdrawal || fightingRetreat(craft),
        wave.clashRow&&routeScene(wave.clashRow),i===0,majorId!==undefined&&wave.clashId===majorId,
        wave.clashId===undefined&&!wave.retired&&!wave.shadowAmbush);
      else enlist(craft,wave.faction,effectiveTime(wave,i)>=5 && effectiveTime(wave,i)<departureQueue,undefined,false,false,!wave.gatePhase);
    });
  }
  for(const craft of world.ambientTraffic ?? [])enlist(craft,craft.faction,true);
  // Armed navy hulls in the ordinary traffic list (prize champions, held-over warships) fight an opposing navy like fleet ships do.
  // Mission ships, civilians, pirates, bounty hunters and anything breaking off or in transit keep their own rules.
  for(const craft of world.traffic ?? []){
    const faction=craft.fleetFaction ?? craft.faction;
    if(!navyTrafficShip(craft))continue;
    enlist(craft,faction,!craft.retreating && !craft.withdrawal && !craft.inTransit && !craft.brokeOff);
  }
  // Nothing moves inside this pass, so each ship's protection (a scan of the port and gate sites) is worked out once.
  const ambushed=new Set(),protectedShips=new Map();
  for(const wave of world.fleetWaves)if(wave.shadowAmbush)for(const member of wave.members)ambushed.add(member);
  const sheltered=craft=>{let value=protectedShips.get(craft);if(value===undefined){value=inProtectedSpace(world,craft);protectedShips.set(craft,value);}return value;};
  for(const {craft,faction,scene,lead,major,armed,responder,leaving} of ships){
    if(ambushed.has(craft)||leaving)continue;
    if(scene&&!armed){craft.npcTarget=null;continue;}
    const acquireRange=major?3800:1700;
    let closest=Infinity,target=null,answeringReport=false,ownFight=false;
    // Neither side fights inside port or gate protection.
    if(!craft.aggressor && !sheltered(craft)){
      // The attacking lead pursues the transport. Wingmen engage nearby
      // escorts so the convoy does not take the whole wing's opening fire.
      if(scene?.cargo&&lead&&faction===scene.a){
        target=ships.find(enemy=>enemy.scene===scene&&enemy.faction!==faction&&enemy.craft.kind==='freighter'&&
          separation(craft,enemy.craft)<2100&&!sheltered(enemy.craft))?.craft;
      }
      const flagship=lead&&routeFleetTarget(world,faction);
      if(flagship&&ships.some(enemy=>enemy.craft===flagship&&enemy.scene===scene)&&
        separation(craft,flagship)<2100&&!sheltered(flagship))target=flagship;
      if(!target)for(const enemy of ships){
        let joining=false;
        if(scene||enemy.scene){
          if(faction===enemy.faction)continue;
          if(scene!==enemy.scene){
            if(mustering)continue;// the opening exchange is between the two formations
            const canJoin=scene ? scene===localScene&&enemy.responder :
              responder&&enemy.scene===localScene&&enemy.armed&&!enemy.craft.cloaked;
            if(!canJoin)continue;
            joining=distressedSides.has(scene?enemy.faction:faction);
            if(!joining&&!opposingFactions(world,faction,enemy.faction))continue;
          }
        }else if(!opposingFactions(world,faction,enemy.faction))continue;
        if(sheltered(enemy.craft))continue;
        const range=separation(craft,enemy.craft);
        // Keep contact beyond the initial acquisition radius so a ship at
        // its stand-off distance does not keep losing and reacquiring the target.
        const responding=responder&&joining;
        const keepRange=responding?reportRange:major?4800:joining?SENSOR_RANGE_MAX:3000;
        // Fight the declared opposing formation before trading fire with
        // patrols outside it. The reported battle stays near its approach.
        const sameFight=!!scene&&scene===enemy.scene;
        if(ownFight&&!sameFight)continue;
        const keeping=enemy.craft.id===craft.npcTarget;
        const reach=keeping?keepRange:responding?reportRange:Math.max(acquireRange,joining?SENSOR_RANGE_MIN:0);
        // A ship that is running away comes after every enemy that still fights.
        const score=enemy.leaving?reportRange+range:keeping?-1:range;
        if(range<reach&&(!ownFight&&sameFight||score<closest)){
          target=enemy.craft;closest=score;answeringReport=responding;ownFight=sameFight;
        }
      }
    }
    const order=!target && !craft.assistTarget && orders?.get(craft);
    if(order)commitPatrolOrder(world,craft,order);
    const chosen=target?.id ?? craft.assistTarget ?? order?.foe?.id;// mission side and faction war orders take priority over patrol help
    if(answeringReport)routePatrolTargets.set(craft,target.id);
    else routePatrolTargets.delete(craft);
    if(craft.npcTarget!==chosen)craft.responseDelay=craft.flightCrew?.reaction ?? .9;
    craft.npcTarget=chosen;
  }
  // A ship on its way out picks no fight. It answers the nearest enemy that has it as a target.
  for(const {craft,armed,leaving} of ships)if(leaving){
    let foe=null,nearest=3000;
    if(armed&&!sheltered(craft))for(const other of ships){
      const range=other.craft.npcTarget===craft.id&&!sheltered(other.craft)?separation(craft,other.craft):Infinity;
      if(range<nearest){foe=other.craft;nearest=range;}
    }
    craft.npcTarget=foe?.id??null;
  }
}
