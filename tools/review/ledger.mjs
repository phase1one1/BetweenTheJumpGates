// How often each sort of finding was right, and what follows from it. ledger.json holds findings that somebody other than the builder of the
// rules has judged at the run, the mission's text and what a player sees:
//   {rule, kind, mission, version, step, saw, verdict: 'right'|'wrong'|'taste', by, why, date}
//   right: a player would be bothered, misled or stopped, and the mission should change. wrong: there is no fault, or not the one it names.
//   taste: true as it says, and whether it is a fault is the owner's to say. It counts for neither side.
//   gone:  the rule was mended for the reason given there and no longer says this. The row stays, and no longer counts.
// A sort of finding blocks a mission only when enough of them were judged and nearly all were right (limits.json, "ledger"). All others are notes.
import {RULES} from './rules.mjs';
import ledger from './ledger.json' with {type:'json'};

/** Says what happened in the flights and not whose fault it is: that nobody has looked, or that nobody got through. It is true whenever it is said, so
 * there is nothing to judge, and a mission of which that is true has not been shown to work. */
const FACTS=new Set(['budgets/not flown','beyond/nobody finished']);
export const keyOf=(rule,kind)=>rule+'/'+(kind??rule);
/** The record of every sort of finding: Map of rule/kind to {rule, kind, right, wrong, taste, judged, precision}. `judged` leaves taste out. */
export function recordsOf(findings=ledger.findings){
  const records=new Map();
  for(const row of findings){if(row.gone)continue;
    const key=keyOf(row.rule,row.kind),record=records.get(key)??records.set(key,{rule:row.rule,kind:row.kind??row.rule,right:0,wrong:0,taste:0}).get(key);
    if(!['right','wrong','taste'].includes(row.verdict))throw Error(`The ledger has a verdict “${row.verdict}” (${row.mission} ${row.step})`);
    record[row.verdict]++;
  }
  for(const record of records.values()){record.judged=record.right+record.wrong;record.precision=record.judged?record.right/record.judged:null;}
  return records;
}
/** Does this sort of finding block? */
export const trusts=(records,key,limits)=>{const record=records.get(key);return FACTS.has(key)||!!record&&record.judged>=limits.ledger.leastJudged&&record.precision>=limits.ledger.leastPrecision;};
const say=(records,rule,kind)=>{const key=keyOf(rule,kind),record=records.get(key);return FACTS.has(key)?`${kind}: a fact`:record?.judged?`${kind}: ${record.right} of ${record.judged} right`:`${kind}: none judged`;};
/** Takes the findings of one rule that have not earned it out of its blocks, and puts them among the notes. They stay in `doubted` as they were. */
export function weigh(rule,records,limits){
  const mine=[...records.values()].filter(row=>row.rule===rule.id),good=row=>trusts(records,keyOf(rule.id,row.kind),limits);
  const doubted=rule.blocks.filter(row=>!good(row)),kinds=[...new Set([...mine.map(row=>row.kind),...rule.blocks.map(row=>row.kind??rule.id)])];
  return {...rule,title:`${rule.title} [${kinds.map(kind=>say(records,rule.id,kind)+(trusts(records,keyOf(rule.id,kind),limits)?'':', only notes')).join('; ')||'none judged'}]`,
    blocks:rule.blocks.filter(good),doubted,notes:[...doubted.map(row=>`Not trusted yet (${say(records,rule.id,row.kind??rule.id)}): ${row.saw}`),...rule.notes]};
}
/** All rules on the flights of a mission, each with its record. This is what decides whether a mission is blocked. `given`: as the rules take it. */
export const applyRules=(given,findings)=>{const records=recordsOf(findings);return RULES.map(rule=>weigh(rule(given),records,given.limits));};
