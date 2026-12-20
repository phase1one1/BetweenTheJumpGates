// Combat systems of a loadout and the dock-side refit, with ammunition carried across (split from flight-combat.mjs, code moved unchanged).
import {eligibleSale} from './faction-duty.mjs';
import {describePilotFit,trainingHull,resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {occupiedHold} from './cargo.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {clampCapacitor,trainingCapacitorMax,trainingShieldMax} from './pilot-training-power.mjs';
export function combatSystems(fit,account) {
  const additional=fit.weaponGroups.secondary.filter(w=>w.ammo && w.mountId!==fit.secondary?.mountId);
  const maxCapacitor=trainingCapacitorMax(account,fit);
  return {loadoutId:fit.id,hullId:fit.hullId,cockpitId:fit.cockpitId,
    shield:trainingShieldMax(fit,account),maxShield:trainingShieldMax(fit,account),armor:fit.armor,maxArmor:fit.armor,
    capacitor:maxCapacitor,maxCapacitor,capacitorRechargeScale:fit.drive.capacitorRechargeScale??1,
    hull:fit.hull.hull,maxHull:fit.hull.hull,ammo:fit.secondary?.rounds??0,maxAmmo:fit.secondary?.rounds??0,
    mountAmmo:Object.fromEntries(additional.map(w=>[w.mountId,w.rounds])),weaponControls:{},pointDefenseStatus:[],
    cargoCapacity:account?trainingHull(fit.hull,account.training?.ranks).cargoCrates:fit.hull.cargoCrates,
    trainingRecoverySeconds:0,shieldDelay:0,lockTarget:null,lockProgress:0,chargeProgress:0,chargeTripped:false};
}
function retainedRounds(pilot,previous,next){
  if(!next)return 0;
  const rack=previous?.weaponGroups.secondary.find(w=>w.mountId===next.mountId);
  return rack?.ammo && rack.ammo===next.ammo ? Math.min(mountMagazine(pilot,previous,rack),next.rounds) : 0;
}
export function carryAmmo(pilot,fit) {
  return retainedRounds(pilot,resolvePilotLoadout(pilot),fit.secondary);
}
export function carryMountAmmo(pilot,fit){
  const previous=resolvePilotLoadout(pilot);
  return Object.fromEntries(fit.weaponGroups.secondary.filter(w=>w.ammo && w.mountId!==fit.secondary?.mountId)
    .map(w=>[w.mountId,retainedRounds(pilot,previous,w)]));
}
export function createDrone(id,name,x,y,z,hp,radius) {
  return {id,name,x,y,z,radius,hp,maxHp:hp,shield:12,maxShield:12,
    armor:14,maxArmor:14,hull:hp,maxHull:hp,aggressor:null,responseDelay:0};
}

export function refitPilot(pilot,desiredId) {
  if (typeof desiredId!=='string') return false;
  const fit=describePilotFit(pilot,desiredId);
  if (!pilot.docked || !fit || !eligibleSale(pilot,fit) || fit.hullId!==pilot.hullId || desiredId===pilot.loadoutId) return false;
  const next=combatSystems(fit,pilot.account);
  if(pilot.account && next.cargoCapacity<pilot.cargoCapacity && occupiedHold(pilot.account)>next.cargoCapacity)return false;
  pilot.cargoCapacity=next.cargoCapacity;
  for (const [field,max] of [['shield','maxShield'],['armor','maxArmor'],['hull','maxHull']]) {
    const fraction=pilot[max]>0 ? pilot[field]/pilot[max] : 0;
    pilot[field]=next[max]*fraction;
    pilot[max]=next[max];
  }
  const keptAmmo=carryMountAmmo(pilot,fit);
  pilot.ammo=carryAmmo(pilot,fit);
  pilot.mountAmmo=keptAmmo;pilot.weaponControls={};pilot.pointDefenseStatus=[];pilot.burstLeft=0;pilot.beamSpent=false;
  pilot.loadoutId=desiredId;
  pilot.maxAmmo=next.maxAmmo;
  pilot.maxCapacitor=next.maxCapacitor;pilot.capacitorRechargeScale=next.capacitorRechargeScale;
  pilot.capacitor=clampCapacitor(pilot.capacitor,next.maxCapacitor);
  pilot.lockTarget=null;
  pilot.lockProgress=0;
  pilot.chargeProgress=0;
  pilot.chargeTripped=false;
  return true;
}
