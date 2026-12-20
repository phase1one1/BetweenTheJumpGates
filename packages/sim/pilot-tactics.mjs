// Target choice and fight-or-run of the player model (pilot-model.mjs fight()). Pure decisions over what the pilot knows
// (pilot-attention.mjs): no world writes, no randomness of its own.
//
// Target choice scores each known hostile: firing on (or turned on) the pilot `wMe`, on the ward `wWard`, nearly dead `wWounded`
// (times the fraction gone), minus `wDistance` per km, plus `stickiness` for the current target. A target is held for at least `minDwell`
// seconds. With a ward, a hostile farther than the leash from it that is not on the pilot is left alone, except the current target, which a
// pilot chases beyond the leash for `fixateSeconds` (a novice fixates, a skilled pilot returns to the ward).
import {noseAngle,recentDefenseHit,DEFENSE_PRIORITY} from './pilot-attention.mjs';
import {shroudMasked} from './mission-shroud.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const health=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0),full=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0);
const RUN_SHIELD=.25,RECENT=3,HEADING_RANGE=3000,HEADING_CONE=15*Math.PI/180;
export const WARD_LEASH=600,TURN_ON_RANGE=1500,PATH_LEASH=600,FORGET=15;

/**
 * Is `ship` on `victim` now, as a player reads it: it fired on it in the last RECENT seconds (record from attention), or its nose has been on
 * it within HEADING_RANGE. No NPC internals (aggressor, npcTarget) are read.
 */
export function onTarget(ship,record,victim,t,wardSide=false){
  const fired=wardSide?record?.wardId===victim.id&&recentDefenseHit(t,record?.firedAtWard):t-record?.firedAtMe<RECENT;
  return !!fired||dist(ship,victim)<HEADING_RANGE&&noseAngle(ship,victim)<HEADING_CONE;
}
// Distance from `point` to the segment a-b.
function segmentDistance(point,a,b){
  const ab=[b.x-a.x,b.y-a.y,b.z-a.z],ap=[point.x-a.x,point.y-a.y,point.z-a.z],length=ab[0]**2+ab[1]**2+ab[2]**2||1;
  const s=Math.max(0,Math.min(1,(ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2])/length));
  return Math.hypot(ap[0]-ab[0]*s,ap[1]-ab[1]*s,ap[2]-ab[2]*s);
}

/**
 * createTargeting(params) -> {pick({pilot,known,wards,records,t,path}) -> ship|null, state, drop()}. The leash point is the lead ward or, on a run
 * for the gate, the path from the pilot to the gate (`path`). A new target must be within WARD_LEASH of the ward (or PATH_LEASH of the path) or
 * within TURN_ON_RANGE of the pilot. A pilot in formation can also return fire on a reachable attacker without leaving the ward.
 * The held target stays leashed while within TURN_ON_RANGE of the ward (or PATH_LEASH of the path); past that the
 * pilot chases it for fixateSeconds, then leaves it alone for FORGET seconds unless it comes back inside the leash. On a run for the gate every
 * duel is on the fixateSeconds clock and a target given up stays given up for the leg.
 */
export function createTargeting(params){
  const state={current:null,since:-99,cover:false,leftLeashAt:null,ignored:new Map(),blocked:new Map()};
  const attackedEscort=(record,wards,t)=>recentDefenseHit(t,record?.firedAtWard)&&wards.some(w=>w.id===record.wardId);
  function score(ship,{pilot,wards,record,t,objective,orders,world}){
    const me=onTarget(ship,record,pilot,t),ward=wards.some(w=>onTarget(ship,record,w,t,true));
    const wounded=shroudMasked(ship)?0:1-health(ship)/Math.max(1,full(ship)||health(ship));
    // A ward can also be a fleet asset. Count the strongest signal only once.
    const priority=Math.max(orders?.priority(ship,record,t,world)??0,attackedEscort(record,wards,t)?DEFENSE_PRIORITY:ward?1:0);
    const mark=orders?.mark(ship)?(params.wObjective??0)*2:0;
    return params.wMe*(me?1:0)+params.wWard*priority+params.wWounded*wounded-params.wDistance*dist(ship,pilot)/1000+(ship.id===state.current?params.stickiness:0)+(objective(ship)?params.wObjective??0:0)+mark;
  }
  // Within the leash of the ward or path (`wide`: the held target's looser leash). With no leash point everything is in.
  function leashed(ship,{pilot,wards,path},wide){
    if(wards[0])return dist(ship,wards[0])<(wide?TURN_ON_RANGE:WARD_LEASH);
    if(path)return segmentDistance(ship,pilot,path)<PATH_LEASH;
    return true;
  }
  return {
    state,
    drop(){state.current=null;state.cover=false;state.leftLeashAt=null;state.blocked.clear();},
    // A target whose line of fire a friend keeps blocking is passed over until `until` while another is in reach (2026-12-12: a Narn wing
    // dogfighting the escort the pilot had picked held its fire for 70 of 114 s while the courier it was sent for ran).
    avoid(id,until){state.blocked.set(id,until);if(state.current===id){state.current=null;state.leftLeashAt=null;}},
    pick({pilot,known,wards=[],records,t,path=null,objective=()=>false,orders,world,inReach}){
      const ctx=ship=>({pilot,wards,path,record:records(ship.id),t,objective,orders,world});
      for(const [id,until] of state.blocked)if(t>=until)state.blocked.delete(id);
      for(const [id,until] of state.ignored)if(t>=until||!known.some(ship=>ship.id===id))state.ignored.delete(id);
      const held=known.find(ship=>ship.id===state.current);
      // Return fire from formation, never turn that exception into a pursuit.
      // The lead anchors the pilot, but a hit on any convoy member qualifies.
      const inFormation=wards.length&&dist(pilot,wards[0])<WARD_LEASH;
      const cover=ship=>inFormation&&attackedEscort(records(ship.id),wards,t)&&inReach?.(ship);
      // Chasing the current target past the leash: allowed for fixateSeconds, then the pilot turns back to the ward (or the gate).
      // On a run for the gate every duel is on that clock, even with a hull that blocks the path: the gate is the objective.
      if(held&&(path||(!state.cover&&!leashed(held,ctx(held),true)&&!cover(held)))){
        state.leftLeashAt??=t;
        if(t-state.leftLeashAt<params.fixateSeconds)return held;
        // On a run for the gate a pursuer given up on stays given up (unless it blocks the path): the pilot runs, it does not duel.
        state.ignored.set(held.id,path?Infinity:t+FORGET);state.current=null;state.leftLeashAt=null;
      }else if(held)state.leftLeashAt=null;
      // A given-up target comes back only inside the leash or when attacking the convoy.
      const options=known.filter(ship=>{
        const near=leashed(ship,ctx(ship),false);
        if(state.ignored.has(ship.id))return !path&&(near||cover(ship));
        return near||dist(ship,pilot)<TURN_ON_RANGE||cover(ship);
      });
      const clear=options.filter(ship=>!state.blocked.has(ship.id));
      if(clear.length&&clear.length<options.length)options.splice(0,options.length,...clear);
      if(!options.length){state.current=null;state.cover=false;return null;}
      let best=held&&options.includes(held)&&(t-state.since<params.minDwell||orders?.locking(pilot,held))?held:null,bestScore=-Infinity;
      if(!best)for(const ship of options){const value=score(ship,ctx(ship));if(value>bestScore){best=ship;bestScore=value;}}
      state.cover=!!(wards.length&&!leashed(best,ctx(best),true)&&cover(best));
      if(best.id!==state.current){state.current=best.id;state.since=t;state.leftLeashAt=null;}
      return best;
    }
  };
}

/**
 * The exchange as the pilot judges it from its glances: over the last `window` seconds, did the pilot lose a bigger share of its health
 * than its target did? `sample(t, mine, theirs)` records glanced fractions; `losing(t)` reads the verdict. Bounded to the window.
 */
export function createExchange(window=6){
  const samples=[];
  return {
    sample(t,mine,theirs){if(samples.length&&t-samples.at(-1).t<.5)return;samples.push({t,mine,theirs});while(samples.length&&t-samples[0].t>window)samples.shift();},
    losing(){
      if(samples.length<2)return false;
      const first=samples[0],last=samples.at(-1);
      return first.mine-last.mine>.05&&first.mine-last.mine>first.theirs-last.theirs;
    },
    reset(){samples.length=0;}
  };
}

/**
 * Fight or run. Returns true when the pilot should break off now: its glanced hull is under breakHull with shields under RUN_SHIELD while under fire, or its shields are
 * gone (under breakShield) and it is losing the exchange. A pilot with breakHull 0 and breakShield 0 never runs.
 */
export function shouldRun(params,{glance,underFire,losing}){
  // The hull never recovers, so a low hull alone would restart a run on every hit: the shields must be low too.
  if(params.breakHull>0&&glance.hull<params.breakHull&&glance.shield<RUN_SHIELD&&underFire)return true;
  return params.breakShield>0&&glance.shield<=params.breakShield&&losing&&underFire;
}
/** Whether a run is over: shields back to returnShield (or the run has lasted runMaxSeconds). */
export const runOver=(params,{glance,since,t})=>glance.shield>=params.returnShield||t-since>=params.runMaxSeconds;
