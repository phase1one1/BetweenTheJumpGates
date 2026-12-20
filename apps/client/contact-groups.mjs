import {standingOf,thresholds} from '../../packages/sim/faction-standing.mjs';

export function contactGroup(kind,entity,state,pilot){
  if(kind!=='traffic')return kind;
  if(entity.hireOwnerId!=null)return entity.hireOwnerId===pilot.id?'escorts':'traffic';
  if(entity.disabled||entity.withdrawal||entity.hull<=0)return 'traffic';
  if(entity.merchant)return 'trade';

  // Standing patrols advertise their loop in the flight snapshot. Armed visiting
  // ships, battle lines and scripted craft also use the escort kind.
  if(!entity.navyShip||!entity.armed||entity.phase!=='on-station'||
    !entity.flightPlan?.startsWith('Patrol loop · ')||entity.aggressor||entity.hostileNavy||
    entity.missionRole||entity.missionAction||entity.storyProtected||entity.bountyContract||entity.frontierRole||
    entity.status==='Earthforce capital on a station call')return 'traffic';
  if(state.systemStance?.[state.systemId]?.stance==='hostile')return 'traffic';

  const {account}=pilot,{faction}=entity;
  if(account?.missionSide?.faction!==faction&&
    ((account?.attackedFactions?.[faction]??0)>0||standingOf(account,faction)<=thresholds.hostile))return 'traffic';
  return 'patrol';
}
