import {afterDuel,serviceCounters} from './pilot-record.mjs';
import {simNow} from './sim-random.mjs';

// Duels belong to live seats. Their final verdict and both credit balances belong to
// the persistent accounts and are checkpointed together before releasing either seat.
const regions=new WeakMap(), byPilot=new WeakMap();

function ledger(region){
  if(!regions.has(region))regions.set(region,{pairs:new Set(),requests:new WeakMap()});
  return regions.get(region);
}
export function configureDuels(region,commit){ledger(region).commit=commit;}
const available=p=>Number.isSafeInteger(p.account.credits)?Math.max(0,p.account.credits):0;
const standard=p=>Math.floor(available(p)/10);
const other=(pair,p)=>pair.challenger===p?pair.challenged:pair.challenger;
const alive=p=>!p.docked && !p.jump && !p.trainingRecoverySeconds && p.hull>0;
const fit=p=>alive(p) && !p.disabled;
function worldOf(region,p){for(const world of region.values())if(world.pilots.get(p.id)===p)return world;}
function forfeitReason(pair,p){
  if(p.trainingRecoverySeconds || p.hull<=0)return 'defeat';
  if(p.jump)return 'jump';
  if(p.docked)return 'landing';
  if(pair.world.pilots.get(p.id)!==p)return 'departure';
}

function release(pair){
  byPilot.delete(pair.challenger);byPilot.delete(pair.challenged);pair.ledger.pairs.delete(pair);
  return true;
}
function settle(pair,loser,reason,extra=0){
  if(!pair || pair.status!=='active')return false;
  const winner=other(pair,loser),base=standard(loser),total=base+extra;
  if(!Number.isSafeInteger(total) || total>available(loser) || !Number.isSafeInteger(available(winner)+total))return false;
  const previous=[winner,loser].map(p=>({credits:p.account.credits,verdict:p.account.lastDuel,
    record:p.account.combatRecord && {...p.account.combatRecord}}));
  for(const p of [winner,loser]){
    p.account.credits+=p===winner?total:-total;
    Object.assign(serviceCounters(p.account),afterDuel(p.account,p===winner));
    p.account.lastDuel={id:pair.id,opponentName:other(pair,p).name,won:p===winner,reason,credits:total,standard:base,extra};
  }
  try{pair.ledger.commit?.();}
  catch(error){
    for(const [i,p] of [winner,loser].entries()){
      p.account.credits=previous[i].credits;
      if(previous[i].record){
        for(const key of Object.keys(p.account.combatRecord))
          if(!Object.hasOwn(previous[i].record,key))delete p.account.combatRecord[key];
        Object.assign(p.account.combatRecord,previous[i].record);
      }
      else delete p.account.combatRecord;
      if(previous[i].verdict)p.account.lastDuel=previous[i].verdict;
      else delete p.account.lastDuel;
    }
    throw error;
  }
  return release(pair);
}
export function duelPermission(a,b){
  const pair=byPilot.get(a);
  return pair?.status==='active' && other(pair,a)===b && alive(a) && alive(b) ? pair.id : undefined;
}
export function endDuelOnDefeat(pilot){
  return settle(byPilot.get(pilot),pilot,'defeat');
}
// The pilot this one is dueling or has a pending duel offer with (hostile to it), or undefined.
export const duelOpponent=p=>{const pair=byPilot.get(p);return pair?other(pair,p):undefined;};
export function duelView(region,p){
  const pair=byPilot.get(p);if(!pair || pair.ledger!==regions.get(region))return null;
  const opponent=other(pair,p),offer=pair.surrender;
  return {id:pair.id,revision:pair.revision,status:pair.status,role:p===pair.challenger?'challenger':'challenged',
    opponentId:opponent.id,opponentName:opponent.name,standardLoss:standard(p),opponentStandardLoss:standard(opponent),
    surrenderOffer:offer?{bySelf:offer.pilot===p,credits:offer.credits}:undefined};
}
export function requestDuel(region,p,request){
  if(!p || !request || !alive(p))return false;
  const world=worldOf(region,p);
  if(!world)return false;
  const state=ledger(region),{action}=request;
  let pair=byPilot.get(p);
  if(action==='challenge'){
    const target=world.pilots.get(request.targetId);
    const token=request.requestId;
    if(!target || target===p || pair || byPilot.has(target) || !fit(p) || !fit(target) ||
       typeof token!=='string' || !token.length || token.length>80)return false;
    const seen=state.requests.get(p) ?? new Set();
    if(seen.has(token))return false;
    seen.add(token);state.requests.set(p,seen);
    pair={id:'duel-'+globalThis.crypto.randomUUID(),ledger:state,world,challenger:p,challenged:target,status:'offered',revision:1,expires:simNow(world)+60000};
    byPilot.set(p,pair);byPilot.set(target,pair);state.pairs.add(pair);return true;
  }
  if(!pair || pair.ledger!==state || pair.id!==request.duelId || pair.revision!==request.revision)return false;
  const opponent=other(pair,p);
  if(pair.status==='offered'){
    if(action==='cancel' && pair.challenger===p || action==='decline' && pair.challenged===p)return release(pair);
    if(action!=='accept' || p!==pair.challenged || simNow(world)>=pair.expires || !fit(p) || !fit(opponent) ||
       world!==pair.world || world.pilots.get(opponent.id)!==opponent)return false;
    pair.status='active';pair.revision++;return true;
  }
  for(const participant of [p,opponent]){
    const forfeit=forfeitReason(pair,participant);
    if(forfeit){
      settle(pair,participant,forfeit);
      return false;
    }
  }
  if(action==='surrender')return settle(pair,p,'surrender');
  if(action==='offer-surrender'){
    if(!Number.isSafeInteger(request.credits) || request.credits<1 || request.credits>available(p)-standard(p))return false;
    pair.surrender={pilot:p,credits:request.credits};pair.revision++;return true;
  }
  if(action==='reject-surrender' && pair.surrender?.pilot===opponent){delete pair.surrender;pair.revision++;return true;}
  return action==='accept-surrender' && pair.surrender?.pilot===opponent ? settle(pair,opponent,'negotiated surrender',pair.surrender.credits):false;
}
export function disconnectDuel(region,p){
  const pair=byPilot.get(p);
  if(!pair || pair.ledger!==regions.get(region))return false;
  return pair.status==='offered'?release(pair):settle(pair,p,'disconnect');
}
export function tickDuels(region){
  const state=regions.get(region);if(!state?.pairs.size)return false;
  let changed=false;
  for(const pair of state.pairs){
    for(const p of [pair.challenger,pair.challenged]){
      const reason=forfeitReason(pair,p);
      if(pair.status==='offered'){
        if(reason || p.disabled || simNow(pair.world)>=pair.expires){release(pair);changed=true;break;}
      }else if(reason){changed=settle(pair,p,reason)||changed;break;}
    }
  }
  return changed;
}
