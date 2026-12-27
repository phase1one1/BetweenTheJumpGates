// The start of a mission run: a pilot who has done what the mission asks for, docked where its contact is. This is the only time the
// harness sets anything up. From the first look on, the pilot moves by the player's hands alone.
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addFittedPilot,loadoutName} from '../../packages/sim/benchmark-loadouts.mjs';
import {benchmarkFit} from '../../packages/sim/mission-combat-flight.mjs';
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {locate} from '../../packages/sim/regional.mjs';

/** The contract kinds: one name for each template, twist and relationship. */
export const kindOf=definition=>{const row=definition.contract;return row.relationship?'relationship-'+row.relationship:row.variant+(row.scene&&row.twist?'-'+row.twist:'');};
/** Everything to evaluate: each authored mission, and each contract kind as the first one a board posts. */
export const missions=(()=>{
  const kinds=new Map();
  for(let epoch=0;epoch<60;epoch++)for(const row of generateMissionContracts('playtest',2260,epoch,{flags:{}})){const kind=kindOf(row);if(!kinds.has(kind))kinds.set(kind,{...row,id:'contract-'+kind,kind:'contract',chapter:3});}
  return [...missionDefinitions,...[...kinds].sort(([a],[b])=>a<b?-1:1).map(([,row])=>row)];
})();
export const missionById=id=>{const found=missions.find(row=>row.id===id);if(!found)throw Error('unknown mission '+id);return found;};
export const chapterOf=definition=>definition.chapter??Math.min(5,Math.max(1,(definition.requirements?.minYear??2258)-2257));

/** The ship and rank of the mission's chapter, as the benchmark flies it (packages/sim/mission-combat-flight.mjs). */
export const shipFor=definition=>benchmarkFit(chapterOf(definition));
/** A free session in a chapter: the same ship and rank, in that chapter's year. */
export const boardChapter=chapter=>(region,id,name)=>{const {loadout,rank}=benchmarkFit(chapter);addFittedPilot(region.get('epsilon'),id,name,loadout,rank?{combat:rank}:undefined);};
export function openChapter(chapter,{region}){advanceMissionSystem(region,0,missionDefinitions);region.missionGraph.year=Math.max(region.missionGraph.year,2257+chapter);}
/** The `board` option of openSeat: puts the fitted pilot in the first world before its client joins. */
export const board=definition=>boardChapter(chapterOf(definition));
export {loadoutName};

// The room posts its own contracts. Turns the board on, a week at a time, until it holds one of this kind.
function posted(region,kind){
  const graph=region.missionGraph,seed=region.get('epsilon').incidentSeed||'epsilon';
  for(let epoch=0;epoch<60;epoch++){
    const row=generateMissionContracts(seed,graph.year,epoch,{flags:graph.flags,graph}).find(row=>kindOf(row)===kind);
    if(row){graph.contractEpoch=epoch;return row;}
  }
  throw Error('no board posts the contract kind '+kind);
}
/** Meets the mission's conditions and berths the pilot at its contact. Returns what was set, for the evidence page, and the definition as posted. */
export function readyFor(wanted,{region,pilotId},given=[]){
  const pilot=locate(region,pilotId).pilots.get(pilotId);let definition=wanted;
  if(wanted.contract){prepare(region,{...wanted,requirements:{minYear:2260}},pilot);definition=posted(region,kindOf(wanted));}
  // `given`: what an earlier mission would have left behind, for an answer that needs it.
  const needs=definition.requirements,when=given.length?{all:[...(needs?.when?[needs.when]:[]),...given]}:needs?.when;
  const graph=prepare(region,{...definition,requirements:{...needs,...(when&&{when})}},pilot),{systemId,portId}=definition.offer??definition.contact;
  // A flight that stands apart opens in the Journal once the mission before it is over. Its own room says that it is apart.
  if(definition.apart){delete graph.apart;for(const list of [graph.resolved,graph.completed])if(!list.includes(definition.apart.after))list.push(definition.apart.after);}
  // Enough credits for the errand, as a player has by then: 500 for each chapter.
  pilot.account.credits=Math.max(pilot.account.credits,500*chapterOf(definition));
  place(region,pilot,systemId,{portId});
  return {definition,set:{year:graph.year,systemId,portId,resolved:[...graph.resolved],credits:pilot.account.credits,...(given.length&&{given})}};
}
