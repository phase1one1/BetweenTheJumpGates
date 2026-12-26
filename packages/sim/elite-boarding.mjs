import {eliteUtilityMount} from './elite-utility-traits.mjs';
import {eliteReady,startEliteCooldown} from './elite-state.mjs';
import {shipBlastProfile} from './ship-blast.mjs';

const approaches=new WeakMap();
const soft='plunder-chance_e', salvage='portMarines_e', assault='regimeMarines_e';
const surveyed=target=>target.hatchBearings?.length>0;
const heavy=target=>['heavy','capital'].includes(shipBlastProfile(target).blastClass);

export function sapperSalvage(pilot,target){
  return !!eliteUtilityMount(pilot,assault)&&heavy(target);
}

export function startEliteBoarding(world,pilot,target,range,standardDuration,now) {
  let duration=standardDuration;
  if (eliteUtilityMount(pilot,salvage)&&surveyed(target)) duration=Math.min(duration,3000);
  const assaultMount=eliteUtilityMount(pilot,assault);
  if (assaultMount) {
    duration=Math.min(duration,3000);
    if (heavy(target)&&surveyed(target)&&range<=100&&startEliteCooldown(world,pilot,assault,assaultMount))duration=1500;
  }
  if (eliteUtilityMount(pilot,soft)) {
    duration=Math.min(duration,3000);
    if (eliteReady(world,pilot,soft,'auxiliary'))
      approaches.set(target,{pilot,world,phase:'ready',until:now});
  }
  return duration;
}

export function eliteBoardingExcursion(world,pilot,target,now,standardSpeed) {
  const approach=approaches.get(target);
  if (approach?.pilot!==pilot || approach.world!==world || !eliteUtilityMount(pilot,soft)) return false;
  if (pilot.speed>20) return false;
  if (pilot.speed<=standardSpeed) {
    if (approach.phase==='drifting') approach.phase='spent';
    return true;
  }
  if (approach.phase==='ready' && startEliteCooldown(world,pilot,soft,'auxiliary')) {
    approach.phase='drifting';
    approach.until=now+2000;
  }
  return approach.phase==='drifting' && now<=approach.until;
}

export function finishEliteBoarding(target) {
  approaches.delete(target);
}

// `open`: the ship can still be boarded (the first failure); boarding.mjs sets the ship's state.
export function eliteBoardingRescue(world,pilot,target,open=false) {
  const mount=eliteUtilityMount(pilot,salvage);
  if (!mount || !(target.hull>0) || !surveyed(target)) return false;
  if (!startEliteCooldown(world,pilot,salvage,mount)) return false;
  pilot.account.lawNotice=pilot.account.receipt='Boarding failed. The rescue team returned and isolated the wreck’s reactor.'+
    (open?' Nothing is lost: send another team.':'');
  return true;
}
