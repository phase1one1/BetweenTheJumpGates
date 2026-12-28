// Word of mouth, conflicting word: a pilot holding BOTH halves of a pair who keeps near the gate of the proof system for a few seconds
// reads its recorder; both halves settle and the answer arrives as an ordinary hail. One guarded step per world per tick; it costs a
// glance at each pilot's held list unless a pair is open. The timer lives on the pilot, never in the save, so leaving, docking, jumping
// or disconnecting midway simply loses the few seconds.
import {readWreckLog} from './hyperspace-logs.mjs';
import {simNow} from './sim-random.mjs';
import {wordOf,leaveDock} from './word-state.mjs';
import {catalogueOf,pieceOf} from './venue-word-core.mjs';

export const SETTLE_RANGE=1500;
export const SETTLE_SECONDS=5;
const HAIL_MS=20000;

// The first open pair this pilot could read here: [pieceA, pieceB] (both held, both unsettled, proof in this system), or undefined.
function openPair(account,cat,systemId){
  const held=account.word?.held;
  if(!held)return undefined;
  for(const [id,entry] of Object.entries(held)){
    if(entry?.settled!==false)continue;
    const piece=pieceOf(cat,id),partner=piece?.conflict&&pieceOf(cat,piece.conflict);
    if(partner&&piece.settle?.systemId===systemId&&held[partner.id]?.settled===false)return [piece,partner];
  }
}
export function settlePair(region,pilot,pair,systemId){
  const account=pilot.account,truth=pair.find(piece=>piece.settle?.truth===true)??pair[0],word=wordOf(account);
  for(const piece of pair)if(word.held[piece.id])word.held[piece.id].settled=true;
  if(word.held[truth.id])word.held[truth.id].truth=true;
  wordOf(account);
  pilot.wordHail={id:'word:'+truth.id,speaker:truth.settle.speaker??'Gate recorder',text:truth.settle.hail,systemId,expiresAt:simNow(region)+HAIL_MS};
}
export function wordTick(region,dt,{commit,onError}={}){
  const cat=catalogueOf(region);
  for(const world of region.values()){
    for(const pilot of world.pilots.values()){
      try{
        const account=pilot.account;
        if(!pilot.docked)leaveDock(account);
        if(pilot.hyper?.wreckToRead && readWreckLog(region,pilot,region.missionGraph))commit?.();
        if(!account?.word?.held||!world.gate||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds){delete pilot.wordSettle;continue;}
        const pair=openPair(account,cat,world.systemId);
        if(!pair||Math.hypot(pilot.x-world.gate.x,pilot.y-world.gate.y,pilot.z-world.gate.z)>SETTLE_RANGE){delete pilot.wordSettle;continue;}
        const key=pair[0].id+'|'+pair[1].id;
        if(pilot.wordSettle?.key!==key)pilot.wordSettle={key,t:0};
        pilot.wordSettle.t+=dt;
        if(pilot.wordSettle.t<SETTLE_SECONDS)continue;
        delete pilot.wordSettle;
        settlePair(region,pilot,pair,world.systemId);
        commit?.();
      }catch(error){
        delete pilot.wordSettle;
        try{onError?.(error,{wordSettle:pilot.id});}catch{}
      }
    }
  }
}
