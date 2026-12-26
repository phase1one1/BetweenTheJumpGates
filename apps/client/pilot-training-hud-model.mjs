import {PILOT_TRAINING_ACTIVE_RULES} from '../../packages/sim/pilot-training.mjs';

export const TRAINING_SLOTS=Object.freeze([
  {id:'secondWind',skill:'active-1',name:'Second Wind'},
  {id:'dogfightAssist',skill:'active-2',name:'Dogfight Assist'},
  {id:'focusedMeditation',skill:'active-3',name:'Focused Meditation'},
  // Missiles are often fired at a pilot who wants out of the drift early, so a second press ends it.
  {id:'coldDrift',skill:'cold-1',name:'Cold Drift',cancel:true},
  {id:'shieldTransfer',skill:'transfer-1',name:'Shield Transfer'},
]);
export const DEFAULT_TRAINING_BINDINGS=Object.freeze(['Numpad7','Numpad8','Numpad9','Numpad4','Numpad5']);
// Replay locks rank edits but the pilot can still fly with their trained abilities.
export const techniqueBlocked=(pilot,flightBlocked)=>flightBlocked||!pilot||!!pilot.docked;
const reasons={duel:'Unavailable during a duel',control:'Flight controls unavailable',overdrive:'Not enough reactor charge for overdrive','wind-controls':'Release brake or reverse thrust to engage',target:'Select a hostile fighter within 2 km','target-range':'Fighter is beyond the 2 km activation range','target-class':'Target is not a fighter','target-protected':'Target is protected','target-friendly':'Target is not hostile',sight:'Fit a primary weapon with a usable sight',obstruction:'Flight path obstructed',manual:'Release steering, thrust and brake to engage','assist-disabled':'Aim assistance disabled by host',transfer:'Shields full or reactor charge too low',cooldown:'Cooling down',overlap:'Another technique is active',untrained:'Not trained'};
export function trainingHudRows(pilot){
  const training=pilot?.training;if(!training)return [];
  const current=training.technique??{};
  return TRAINING_SLOTS.map((slot,i)=>{
    const rank=training.ranks?.[slot.skill]??0;
    const cooldown=Math.max(0,Number.isFinite(training.cooldowns?.[slot.id])?training.cooldowns[slot.id]:0);
    const cooldownFraction=Math.min(1,cooldown/PILOT_TRAINING_ACTIVE_RULES[slot.id].cooldown);
    const active=current.slot===slot.id||current.slot===i+1;
    const remaining=Number.isFinite(current.remaining)?Math.max(0,current.remaining):null;
    const status=active?(remaining===null?'Active':`Active ${remaining.toFixed(1)} s`):!rank?'Not trained':pilot.docked?'Undock to use':pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds?'Flight controls unavailable':current.slot?'Another technique is active':cooldown>0?`Cooling ${Math.ceil(cooldown)} s`:'Ready';
    const timer=active&&remaining!==null?Math.ceil(remaining):!active&&cooldown>0?Math.ceil(cooldown):null;
    return {...slot,rank,cooldown,cooldownFraction,active,status,timer,enabled:status==='Ready'};
  });
}
export function trainingRejection(training){
  const rejection=training?.lastRejection;if(!rejection)return '';
  const slot=TRAINING_SLOTS.find((row,i)=>row.id===rejection.slot||i+1===rejection.slot);
  return slot?`${slot.name}: ${reasons[rejection.reason]??'Unavailable'}`:'';
}
export function validTrainingBindings(bindings,reserved=[]){
  return Array.isArray(bindings)&&bindings.length===TRAINING_SLOTS.length&&bindings.every(x=>typeof x==='string'&&x.length>0&&!reserved.includes(x))&&new Set(bindings).size===TRAINING_SLOTS.length;
}
export function trainingKeySlot(event,bindings,blocked=false){
  if(blocked||event.repeat||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||event.target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))return -1;
  const shifted=bindings.indexOf('Shift+'+event.code);
  if(event.shiftKey&&shifted>=0)return shifted;
  const slot=bindings.indexOf(event.code);
  return event.shiftKey&&slot!==0&&!event.code.startsWith('Numpad')?-1:slot;
}
