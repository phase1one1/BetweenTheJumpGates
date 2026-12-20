// Difficulty table for the story fights of every definition that declares `chapter` (mission design plan 9a): each fight flown by the
// human model with aim assist on, over N seeds, in the chapter's expected ships and in the starter Meridian, from the staging point and
// from the gate. Usage: node tools/reports/mission-difficulty.mjs [--seeds 10] [--chapter 1] [--aimer four]
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {combatLeaves,chapterShips,difficultyBands,measureDifficulty,bandProblems,meridianFloorProblems,STARTER_LOADOUT,HUMAN_AIMER,pct} from '../../packages/sim/mission-combat-flight.mjs';
const arg=(name,fallback)=>{const at=process.argv.indexOf('--'+name);return at>0?process.argv[at+1]:fallback;};
const seeds=Number(arg('seeds',10)),chapter=arg('chapter'),aimer=arg('aimer',HUMAN_AIMER);
const only=arg('mission');
const story=definitions.filter(d=>d.chapter!==undefined&&(!chapter||String(d.chapter)===chapter)&&(!only||d.id===only)&&Object.values(d.nodes).some(node=>combatLeaves(node).length));
console.log('| Mission | Fight | Ship | Start | Win | Hull left (median) | Time to kill (median) | Band check |');
console.log('|---|---|---|---|---|---|---|---|');
for(const definition of story){
  const band=difficultyBands[definition.chapter],ships=[...new Set([...chapterShips[definition.chapter],STARTER_LOADOUT])];
  for(const loadout of ships)for(const fromGate of [false,true]){
    for(const row of measureDifficulty(definition,{loadout,seeds,fromGate,aimer})){
      const problems=[...(chapterShips[definition.chapter].includes(loadout)?bandProblems(row,band):[]),...(loadout===STARTER_LOADOUT?meridianFloorProblems(row):[])];
      console.log('| '+definition.id+' | '+row.nodeId+' | '+loadout+' | '+(fromGate?'gate':'staging')+' | '+pct(row.win)+' | '+pct(row.left)+' | '+(row.ttk===null?'n/a':row.ttk.toFixed(0)+' s')+' | '+(problems.join('; ')||'in band')+' |');
    }
  }
}
