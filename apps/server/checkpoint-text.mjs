// The stored text of a campaign checkpoint. Ended story runs keep their whole mission definition for the replay library: in a long campaign that is
// most of the payload, and none of it ever changes. Each of those definitions is written out once and its text is used again, so the cost of a
// checkpoint follows what is live. The text is character for character what JSON.stringify(payload) gives.
import {randomUUID} from 'node:crypto';

const texts=new WeakMap();// definition object -> its JSON. A changed definition is always a new object (save migrations replace it whole).
const mark='definition-text:'+randomUUID();// stands in for a definition; new for every process, so no saved text can hold it

export function checkpointText(payload){
  const graph=payload.missionGraph;
  if(!Array.isArray(graph?.runs))return JSON.stringify(payload);
  const kept=[];
  const runs=graph.runs.map(run=>{
    const definition=run?.definitionSnapshot;
    if(!definition||typeof definition!=='object'||run.stage==='active'||run.compacted)return run;
    let text=texts.get(definition);
    if(text===undefined)texts.set(definition,text=JSON.stringify(definition));
    kept.push(text);
    return {...run,definitionSnapshot:mark};
  });
  if(!kept.length)return JSON.stringify(payload);
  const parts=JSON.stringify({...payload,missionGraph:{...graph,runs}}).split('"'+mark+'"');
  if(parts.length!==kept.length+1)return JSON.stringify(payload);
  let text=parts[0];
  for(let i=0;i<kept.length;i++)text+=kept[i]+parts[i+1];
  return text;
}
