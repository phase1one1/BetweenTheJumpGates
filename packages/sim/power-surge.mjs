// Power surge: turning the reactor toward one channel gives that channel a short burst. The room starts it from an accepted input;
// stepPilotMotion counts it down, so the client predicts the same drive. Plain numbers on the ship, never saved.
export const POWER_SURGE=Object.freeze({seconds:3,bonus:.25,cooldown:12});
export const surgeChannels=Object.freeze(['engines','defenses','weapons']);

/** Start a surge on a channel. A second one waits for the cooldown, so tapping keys can neither stack nor extend it. */
export function startPowerSurge(pilot,channel){
  if(!surgeChannels.includes(channel)||pilot.powerSurge?.cooldown>0)return false;
  pilot.powerSurge={channel,remaining:POWER_SURGE.seconds,cooldown:POWER_SURGE.cooldown};
  return true;
}
/** Always replaces the row: a predicted ship shares it with the snapshot it came from. */
export function stepPowerSurge(pilot,dt){
  const surge=pilot.powerSurge;
  if(!surge)return;
  const cooldown=surge.cooldown-dt;
  pilot.powerSurge=cooldown>0?{channel:surge.channel,remaining:Math.max(0,surge.remaining-dt),cooldown}:undefined;
}
/** What a channel's output is multiplied by right now. */
export const surgeFactor=(pilot,channel)=>pilot.powerSurge?.channel===channel&&pilot.powerSurge.remaining>0?1+POWER_SURGE.bonus:1;
