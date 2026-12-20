import {gatePoint} from './gate-frame.mjs';
// The Epsilon gate reader. Mission contraband (missionCargo.contraband) is scanned here when a carrier arrives from another system.
const gateStation={id:'customs-reader',name:'Epsilon customs checkpoint',kind:'signal',radius:140};

export function attachCustomsCheckpoint(region) {
  const world=region.get('epsilon');
  const site={...gateStation,...gatePoint(world.gate,84,18,0)};
  const existing=world.sites.find(entry=>entry.id===gateStation.id);
  if(existing)Object.assign(existing,site);
  else world.sites.push(site);
}

export function customsArrival(from,world,pilot) {
  if (world.systemId!=='epsilon') return;
  const missionCargo=pilot.account.missionCargo;
  if(missionCargo?.contraband&&missionCargo.inspection!=='patrol'&&!missionCargo.registered&&!missionCargo.detected){
    const checkpoint=world.sites.find(site=>site.id===gateStation.id);
    const observed=checkpoint&&Math.hypot(pilot.x-checkpoint.x,pilot.y-checkpoint.y,pilot.z-checkpoint.z)<=checkpoint.radius;
    if(observed&&!world.customsBusySeconds){
      missionCargo.detected=true;
      const heat=pilot.account.localHeat??={};heat.epsilon=(heat.epsilon??0)+1;
      pilot.account.lawNotice='Customs detected the undeclared '+missionCargo.name+'.';
    }
  }
}

export function tickCustomsCheckpoint(world,dt) {
  if (!world.customsBusySeconds) return;
  world.customsBusySeconds=Math.max(0,world.customsBusySeconds-dt);
}
