// Small advisory sample for the opening combat/escort path in Chapters 1–3.
// Usage: node tools/reports/mission-skill-sample.mjs [1|2|3] [novice|average|skilled]
import {missionDefinitions} from '../../content/missions/index.mjs';
import {playFlown,STARTER_LOADOUT} from '../../packages/sim/mission-combat-flight.mjs';
import {createExperienceTracker} from '../../packages/sim/mission-experience.mjs';
import {skillNames} from '../../packages/sim/pilot-model.mjs';

const missions=['ch1-firing-line','ch2-coming-of-shadows','ch3-severed-dreams'];
const [chapter,skill='novice']=process.argv.slice(2);
if((chapter&&!['1','2','3'].includes(chapter))||!skillNames.includes(skill)){
  console.error('Usage: node tools/reports/mission-skill-sample.mjs [1|2|3] [novice|average|skilled]');
  process.exit(2);
}

for(const id of (chapter?[missions[Number(chapter)-1]]:missions))for(const seed of [1,7]){
  const definition=missionDefinitions.find(mission=>mission.id===id);
  const tracker=createExperienceTracker({definitions:missionDefinitions});
  const result=playFlown(definition,{definitions:missionDefinitions,loadout:STARTER_LOADOUT,pilot:{skill,seed},path:{tracker}});
  const run=result.run?.();
  if(result.error||!run) process.exitCode=1;
  console.log(JSON.stringify({id,version:definition.version,seed,skill,loadout:STARTER_LOADOUT,
    setup:'Story choices, travel and system changes may be staged. Escort flight starts from the preceding berth or approach.',
    outcome:run?.stage??null,stop:run?.node??null,error:result.error??null,
    flights:result.flights.map(({nodeId,seconds,won,lost,left,jumps})=>({nodeId,seconds:Math.round(seconds),won,lost:lost??null,healthRemaining:left,stagedSystemChanges:jumps??0})),
    experience:tracker.report().map(({nodes,warnings})=>({nodes,warnings})),
  }));
}
