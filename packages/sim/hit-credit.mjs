// Who hurt a ship. applyHit calls creditHit for every pilot hit on a non-pilot ship; contract-score.mjs reads and clears the record
// each mission tick. Plain fields on the ship (damageBy: attackerId -> points removed from shield, armour and hull; finisherId: the
// attacker whose hit disabled or destroyed it), so nothing here needs saving: the run collects the points as they happen.
export const DISABLE_FRACTION=.20;// mirrors DISABLE_HULL_FRACTION in boarding.mjs

export function creditHit(target,attackerId,removed,oldHull){
  if(!(removed>0)||attackerId===undefined||attackerId===null)return;
  const by=target.damageBy??={};
  by[attackerId]=(by[attackerId]??0)+removed;
  const limit=(target.maxHull??0)*DISABLE_FRACTION+1e-8;
  // A kill beats a disable: the pilot who finishes the ship gets the bonus when it is destroyed.
  if(oldHull>0&&target.hull<=0)target.finisherId=attackerId;
  else if(!target.finisherId&&target.maxHull>0&&oldHull>limit&&target.hull<=limit)target.finisherId=attackerId;
}
