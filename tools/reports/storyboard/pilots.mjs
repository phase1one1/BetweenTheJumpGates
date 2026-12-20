// Mission storyboard: the ship the bots fly and the second pilot (docs/plans/mission-storyboard.md, section 3c). The solo bot tracks at
// the ship's own turn limits, an upper bound on human aim; the human model (aim-assist-eval.mjs createHumanPilot, through the combat
// autoplay's own measureDifficulty) has perception lag, a wandering hand and the sticky reticle. A fight the first wins and the second
// almost never does (or the reverse) is "bots disagree". No second pilot is written here: this only calls the harness.
import {measureDifficulty,chapterShips,combatLeaves,STARTER_LOADOUT,HUMAN_AIMER} from '../../../packages/sim/mission-combat-flight.mjs';

export const DISAGREE_LOW=.3,DISAGREE_HIGH=.7;
// Chapters 4 and 5 (owner 2026-12-05): a top-tier hull at combat rank 3. Chapters 1 to 3: the chapter's first realistic ship (mission
// design plan 9a, chapterShips). A mission with no chapter flies the starter Meridian.
const LATE_FIT={loadout:'white-star-ranger',rank:3};
/** {loadout, rank} the bots fly for a chapter (loadout null: the starter Meridian). */
export function chapterFit(chapter){
  if(chapter===4||chapter===5)return {...LATE_FIT};
  const ship=chapterShips[chapter]?.[0];
  return {loadout:ship&&ship!==STARTER_LOADOUT?ship:null,rank:0};
}

/**
 * The human model over every combat node of the mission, `seeds` runs from the staging point and `seeds` from the gate, in `loadout`.
 * Returns {loadout, rank, seeds, aimer, nodes:{nodeId:{staging, gate}}, errors, wallMs}; each start row is measureDifficulty's
 * {runs, win, left, ttk, fought}. playFlown takes one route through the choices (the first that still has a fight), so a node the
 * solo paths met on another branch may be missing.
 */
export function measureHumanPilot(definition,{definitions,loadout=null,rank=0,seeds=2,log=()=>{}}={}){
  if(!(seeds>0))return null;
  const ship=loadout??STARTER_LOADOUT,started=Date.now(),nodes={},errors=[];
  for(const [start,fromGate] of [['staging',false],['gate',true]]){
    const t0=Date.now();
    try{for(const row of measureDifficulty(definition,{loadout:ship,seeds,fromGate,definitions,rank}))(nodes[row.nodeId]??={})[start]=row;}
    catch(error){errors.push(start+': '+String(error?.message??error));}
    log(definition.id+' human model from the '+start+' ('+seeds+' seeds, '+ship+'): '+(Date.now()-t0)+' ms');
  }
  return {loadout:ship,rank,seeds,aimer:HUMAN_AIMER,nodes,errors,wallMs:Date.now()-started};
}

const pct=value=>value===null||value===undefined?'n/a':Math.round(value*100)+'%';
const startText=(name,row)=>pct(row.win)+' from the '+name+' ('+Math.round(row.win*row.runs)+' of '+row.runs+')';
/**
 * One row per combat node the solo paths flew: {nodeId, soloWon, soloRuns, staging, gate, flag, gap}. `flag` is the "bots disagree"
 * text: the solo bot wins every run but the human model wins under DISAGREE_LOW from a start, or the solo bot fails while the human
 * model wins DISAGREE_HIGH or more from a start. `gap` is the card's knownGap reason for that node (the flag is then a note).
 */
export function pilotRows(definition,measures,human,{knownGaps={}}={}){
  if(!human)return [];
  const rows=[];
  for(const [nodeId,got] of Object.entries(measures)){
    const node=definition.nodes?.[nodeId];
    if(!node||!combatLeaves(node).length||!got.solo.length)continue;
    const soloWon=got.solo.every(m=>m.outcome==='success'),h=human.nodes[nodeId]??{};
    const starts=[['staging',h.staging],['gate',h.gate]].filter(([,row])=>row&&row.runs>0&&row.fought!==false);
    const low=starts.filter(([,row])=>row.win<DISAGREE_LOW),high=starts.filter(([,row])=>row.win>=DISAGREE_HIGH);
    let flag=null;
    if(soloWon&&low.length)flag='bots disagree at '+nodeId+': the solo bot won '+got.solo.length+' of '+got.solo.length+' runs, the human model won '+low.map(([name,row])=>startText(name,row)).join(' and ');
    else if(!soloWon&&high.length)flag='bots disagree at '+nodeId+': the solo bot failed '+got.solo.filter(m=>m.outcome!=='success').length+' of '+got.solo.length+' runs, the human model won '+high.map(([name,row])=>startText(name,row)).join(' and ');
    const gap=typeof knownGaps[nodeId]==='string'&&knownGaps[nodeId]?knownGaps[nodeId]:null;
    rows.push({nodeId,soloWon,soloRuns:got.solo.length,staging:h.staging??null,gate:h.gate??null,flag,gap,reached:!!(h.staging||h.gate)});
  }
  return rows;
}
/** knownGap reasons from a card's experience block: {nodeId: reason}. */
export const knownGapsOf=block=>Object.fromEntries(Object.entries(block?.nodes??{}).filter(([,node])=>typeof node?.knownGap==='string'&&node.knownGap).map(([id,node])=>[id,node.knownGap]));
export {pct as pilotPct};
