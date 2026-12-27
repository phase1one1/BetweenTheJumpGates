// Withdraw threshold (chapter 5 engine item C2, plan docs/plans/chapters/ch5-season5.md): a hostile mission ship that breaks off, never dies.
// A mission spawn ship entry may carry `withdrawAt:<fraction>` (above 0, below 1, on a hostile mortal ship). When the ship's hull+armour+shield
// share falls to or below it:
//   * applyHit (combat-strike.mjs) clamps the pool at the threshold: one overkill hit from full to zero leaves it AT the threshold, never destroyed,
//     and every later hit does nothing (`withdrawClamp`). Players and NPCs share that one branch;
//   * the ship is marked `missionWithdrawing`: it stops firing (aggressor and target cleared, `missionHoldFire`) and the mission step opens its own
//     jump point at its position (jump-fx.mjs beginJumpOut, the `jumpOut` effect's departure and FX);
//   * when the jump point has taken it, it is recorded as departed (`markMissionDeparted`): the group's `departed` trigger and `groupDeparted`
//     predicate read that, it is never a kill and gives no credit.
// The marker is state on the ship (a boolean and a number), so a save made mid-withdrawal resumes it. A leaf module.
export const withdrawProblem=value=>value===undefined||Number.isFinite(value)&&value>0&&value<1?null:'withdrawAt must be above 0 and below 1';

const pool=ship=>(ship.shield||0)+(ship.armor||0)+(ship.hull||0);
const maxPool=ship=>(ship.maxShield||0)+(ship.maxArmor||0)+(ship.maxHull||0);

// An AI escape order for a mortal ship. It keeps its actual damage layers and
// can be disabled or destroyed at any point before it crosses the jump point.
export const shouldJumpOut=ship=>ship.jumpOutAt>0&&pool(ship)<=ship.jumpOutAt*maxPool(ship);

function refill(ship,floor){
  let deficit=floor-pool(ship);
  for(const [field,cap] of [['hull','maxHull'],['armor','maxArmor'],['shield','maxShield']]){
    if(!(deficit>0))break;
    const give=Math.min(deficit,Math.max(0,(ship[cap]||0)-(ship[field]||0)));
    ship[field]=(ship[field]||0)+give;deficit-=give;
  }
}
// A `jumpOutAt` ship that waits for the pilot's part (mission-defense.mjs heldForWing): what other ships do to it stops at its jump-out share.
// `before` is its pool before this hit, so what a pilot has already taken off it stays off.
export const holdClamp=(ship,before)=>refill(ship,Math.min(before,ship.jumpOutAt*maxPool(ship)));

// Called from applyHit after the damage layers ran. Puts back what would take the pool below the threshold (hull first, then armour, then
// shield) and marks the ship as withdrawing once it is at or under it. Returns true when the ship is withdrawing.
export function withdrawClamp(ship){
  if(!(ship.withdrawAt>0)||ship.missionDeparted)return false;
  const full=maxPool(ship);
  if(!(full>0))return false;
  const floor=ship.withdrawAt*full;
  refill(ship,floor);
  if(pool(ship)<=floor+1e-6){
    if(!ship.missionWithdrawing){ship.missionWithdrawing=true;ship.missionHoldFire=true;ship.aggressor=null;ship.npcTarget=null;}
    return true;
  }
  return false;
}
// A ship already withdrawing takes no further damage.
export const withdrawing=ship=>ship.missionWithdrawing===true;
