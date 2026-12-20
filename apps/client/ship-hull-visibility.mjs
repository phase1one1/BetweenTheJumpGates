// A destroyed hull stays visible during the reactor warning, then disappears at detonation.
// Disabled and boardable ships with hull remaining are still physical ships.
export function shipHullVisible(ship,{critical=false,detonated=false}={}){
  if(detonated)return false;
  if(critical)return true;
  if(ship.destroyed || ship.hull===0 || (ship.hull===undefined && ship.hp===0))return false;
  return true;
}
