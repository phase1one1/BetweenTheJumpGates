import {shipBlastProfile} from './ship-blast.mjs';
export function salvageRole(ship){
  if(ship.hullId==='bulk-freighter')return 'freighter';
  if(ship.frontierRole==='smuggler' || ship.legalRole==='smuggler')return 'runner';
  if(ship.kind==='freighter' || ship.kind==='tender' || ship.hullId==='cargo')return 'freighter';
  if(ship.kind==='survey' || ship.flightPlan?.toLowerCase().includes('survey'))return 'survey';
  return ['heavy','capital'].includes(shipBlastProfile(ship).blastClass)?'heavy':'fighter';
}
