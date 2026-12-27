// Dry-fire feedback: tells the pilot why a squeezed secondary trigger did nothing.
// Pure decision logic (no Babylon, no WebAudio) so it can be tested under node.
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {activeSecondaryWeapons} from '../../packages/sim/secondary-select.mjs';
import {heldByShieldTransfer} from '../../packages/sim/pilot-training-power.mjs';

export const clickRepeatSeconds=.6;    // held trigger: at most one click per this
export const clickDebounceSeconds=.12; // fresh presses are allowed sooner, but not machine-gunned
export const messageSeconds=2.5;       // how long the HUD line stays after a click
export const messageAgainSeconds=30;   // the same line is not shown again within this; the click still sounds

// Why each manually fired secondary cannot fire right now. Point-defense
// turrets fire on their own and are ignored. Returns null when something is
// ready (or only automatic point defense is fitted), otherwise {empty:[names],lowCapacitor:[names]}.
// A group with no weapon at all (every hardpoint of it was unfitted) gives {none:true,group}.
// While Shield Transfer flows, a group of nothing but energy guns gives {holding:true}.
// The primary group has no ammunition or capacitor feedback; it only reports that and "none fitted".
export function dryFireReasons(pilot,fit,group='secondary'){
  if(!pilot || !fit?.weaponGroups)return null;
  const fitted=fit.weaponGroups[group]??[];
  if(!fitted.length)return {none:true,group,empty:[],lowCapacitor:[]};
  if(pilot.training?.technique?.slot==='shieldTransfer'){
    const guns=group==='secondary'?activeSecondaryWeapons(pilot,fit):fitted.filter(weapon=>!weapon.pointDefense);
    if(guns.length&&guns.every(heldByShieldTransfer))return {holding:true,empty:[],lowCapacitor:[]};
  }
  if(group!=='secondary')return null;
  // With mixed types fitted only the active type fires, so only it can be dry.
  const mounts=activeSecondaryWeapons(pilot,fit);
  if(!mounts.length)return null;
  const empty=[],lowCapacitor=[];
  for(const weapon of mounts){
    if(weapon.ammo && mountMagazine(pilot,fit,weapon)<1)empty.push(weapon.name);
    else if((pilot.capacitor??0)<(weapon.energyCost??0))lowCapacitor.push(weapon.name);
    else return null;
  }
  return {empty:[...new Set(empty)],lowCapacitor:[...new Set(lowCapacitor)]};
}

export function dryFireMessage(reasons){
  if(reasons.none)return 'No '+reasons.group+' weapon fitted · fit one at an outfitter';
  if(reasons.holding)return 'Energy guns hold fire · Shield Transfer';
  const parts=[];
  if(reasons.empty.length)parts.push(reasons.empty.join(', ')+' empty · buy rounds at an outfitter');
  if(reasons.lowCapacitor.length)parts.push('Low capacitor');
  return parts.join(' / ');
}

// trigger: {down, wasDown, now, lastClickAt}; now/lastClickAt in seconds.
// Returns {click:true,message} when feedback should fire this tick, else null.
export function dryFireDecision(pilot,fit,trigger,group='secondary'){
  if(!trigger.down || !pilot || pilot.docked)return null;
  const since=trigger.now-(trigger.lastClickAt??-Infinity);
  const rising=!trigger.wasDown;
  if(since<(rising?clickDebounceSeconds:clickRepeatSeconds))return null;
  const reasons=dryFireReasons(pilot,fit,group);
  if(!reasons)return null;
  return {click:true,message:dryFireMessage(reasons)};
}

// Holds the edge and throttle state. update() may be called as often as the
// caller likes (input events and snapshots alike). A line the pilot has just read comes back without its message.
export function createDryFire(){
  let wasDown=false,lastClickAt=-Infinity,said='',saidAt=-Infinity;
  return {
    update(pilot,fit,down,now,group='secondary'){
      const result=dryFireDecision(pilot,fit,{down,wasDown,now,lastClickAt},group);
      wasDown=!!down;
      if(!result)return result;
      lastClickAt=now;
      if(result.message===said&&now-saidAt<messageAgainSeconds)return {click:true};
      said=result.message;saidAt=now;
      return result;
    },
  };
}
