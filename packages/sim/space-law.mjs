import {isGoodNews} from './law-notice.mjs';
import {duelPermission,endDuelOnDefeat} from './pilot-duels.mjs';
export {boardPirate} from './boarding.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {pilotDefeatTiming} from './pilot-defeat.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function safeSpace(world,p) {
  return p.docked || p.jump || p.trainingRecoverySeconds>0 || world.sites.some(s=>
    (s.kind==='port' || s.kind==='gate') && distance(s,p)<=s.radius+70);
}
export function legalOrder(world,p,order) {
  if(p && world?.pilots.has(order?.target) && ['declare','withdraw'].includes(order.action))
    p.account.lawNotice='Hail a pilot to request a duel.';
}
export function admittedTargets(world,p) {
  const licenses={};
  if(safeSpace(world,p))return licenses;
  for(const t of world.pilots.values()) {
    const duelId=duelPermission(p,t);
    if(duelId && !safeSpace(world,t))licenses[t.id]={mode:'duel',duelId,ownerId:p.id,generation:t.account.shipGeneration || 0};
  }
  return licenses;
}
export function legalCandidates(world,licenses) {
  const valid=[];
  for(const [id,record] of Object.entries(licenses || {})) {
    const p=world.pilots.get(id),owner=world.pilots.get(record.ownerId);
    if(p && owner && record.duelId && duelPermission(owner,p)===record.duelId && (p.account.shipGeneration || 0)===record.generation && !safeSpace(world,p))valid.push(p);
  }
  return valid;
}
export function recordPlayerHit(world,attacker,victim) {
  if(victim.hull>0 || victim.trainingRecoverySeconds)return;
  victim.account.shipGeneration=(victim.account.shipGeneration || 0)+1;
  destroyShip(world,victim,attacker.id);
  victim.damageChain=[];victim.trainingRecoverySeconds=pilotDefeatTiming.recovery;
  victim.vx=victim.vy=victim.vz=victim.speed=0;
  settleRecovery(victim);
}
export function settleRecovery(pilot) {
  const account=pilot.account;
  // A sanctioned duel already transfers the agreed stake to its winner.
  account.recoveryDeductible=0;
  if(endDuelOnDefeat(pilot))return;
  const deductible=Math.min(Math.floor(account.credits/10),Math.max(0,account.credits-24));
  account.credits-=deductible;
  account.recoveryDeductible=deductible;
}
export function legalView(world,p) {
  return {safe:!!safeSpace(world,p),stake:0,nextStake:0,
    notice:p.account.lawNotice || '',...(isGoodNews(p.account.lawNotice)&&{good:true}),heat:p.account.localHeat?.[world.systemId] || 0,
    relationships:[...world.pilots.values()].filter(t=>t!==p).map(t=>({id:t.id,name:t.name,
      outgoing:false,incoming:false,withdrawing:false,mode:duelPermission(p,t)?'duel':'safe'}))};
}
