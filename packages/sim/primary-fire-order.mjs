// Each active fit has a turn per bank of identical forward weapons.
// A refit replaces the control table and discards its old turns and cadence.
const banksByPilot=new WeakMap();
const ready=1e-9;

function banksFor(pilot,fit){
  let state=banksByPilot.get(pilot);
  if(state?.fitId===fit.id&&state?.controls===pilot.weaponControls)return state.banks;
  const byWeapon=new Map();
  for(const weapon of fit.weaponGroups.primary){
    if(weapon.pointDefense||weapon.heldBeam)continue;
    const row=byWeapon.get(weapon.id);
    if(row)row.mounts.push(weapon);
    else byWeapon.set(weapon.id,{mounts:[weapon],turn:0,wait:0});
  }
  const banks=new Map([...byWeapon].filter(([,row])=>row.mounts.length>1));
  banksByPilot.set(pilot,{fitId:fit.id,controls:pilot.weaponControls,banks});
  return banks;
}

export function advancePrimaryCadence(pilot,dt){
  const state=banksByPilot.get(pilot);
  if(state?.controls!==pilot.weaponControls)return;
  for(const bank of state?.banks.values()??[])bank.wait=Math.max(0,bank.wait-dt);
}

export function fireForwardWeapons(pilot,fit,fire){
  const banks=banksFor(pilot,fit);
  // Keep unlike weapons in their original slots in the firing order.
  // Rotate equivalent guns within their slots after an incomplete volley.
  for(const weapon of fit.weaponGroups.primary){
    if(weapon.pointDefense)continue;
    const bank=banks.get(weapon.id);
    if(!bank){fire(weapon);continue;}
    const first=weapon.mountId===bank.mounts[0].mountId;
    if(first){
      bank.visited=0;bank.fired=0;bank.last=-1;
    }
    if(weapon.alternateCadence){
      if(!first||bank.wait>ready)continue;
      if(fire(bank.mounts[bank.turn])){
        bank.turn=(bank.turn+1)%bank.mounts.length;
        bank.wait=weapon.alternateCadence;
      }
      continue;
    }
    const index=(bank.turn+bank.visited)%bank.mounts.length;
    if(fire(bank.mounts[index])){bank.last=index;bank.fired++;}
    if(++bank.visited===bank.mounts.length && bank.fired>0 && bank.fired<bank.mounts.length)
      bank.turn=(bank.last+1)%bank.mounts.length;
  }
}
