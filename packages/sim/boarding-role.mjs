import {shipBlastProfile} from './ship-blast.mjs';
// What a prize gives beside its credits, the same for every roll on it and for the card: `salvageOdds` in place of its captain's odds,
// `salvageFaction` in place of its flag, `salvageOwnUniques` when every Unique aboard is of its own make.
export const salvageFaction=ship=>ship.salvageFaction ?? ship.fleetFaction ?? ship.faction;
export const salvageDraw=ship=>({family:'boarding',captainTier:ship.captainTier,salvageRole:salvageRole(ship),faction:salvageFaction(ship),
  ...(ship.salvageOdds && {odds:ship.salvageOdds}),...(ship.salvageOwnUniques && {ownUniques:true})});
export function salvageRole(ship){
  if(ship.hullId==='bulk-freighter')return 'freighter';
  if(ship.frontierRole==='smuggler' || ship.legalRole==='smuggler')return 'runner';
  if(ship.kind==='freighter' || ship.kind==='tender' || ship.hullId==='cargo')return 'freighter';
  if(ship.kind==='survey' || ship.flightPlan?.toLowerCase().includes('survey'))return 'survey';
  return ['heavy','capital'].includes(shipBlastProfile(ship).blastClass)?'heavy':'fighter';
}
