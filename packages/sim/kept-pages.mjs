// A page of writing that a mission shows once and the Journal keeps (node field `page`): {id, title, header?, entries:[{id, text, when?}]}.
// When the step begins, every member gets the entries that are true for them, in the listed order, as text on their account
// (`account.keptPages`), so the page reads the same for good, whatever later happens to the mission. An account without the field, or an
// older save, has none. The pages reach only their owner, when they change (mission-engine.mjs), never with every snapshot.
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import {pageSize} from './scenery-rules.mjs';

export const KEEP_PAGES=4,KEEP_CHARS=16000;
const valid=page=>page&&typeof page==='object'&&typeof page.id==='string'&&typeof page.title==='string'&&Array.isArray(page.entries)&&page.entries.every(entry=>typeof entry==='string');
export const keptPagesOf=account=>Array.isArray(account?.keptPages)?account.keptPages.filter(valid):[];
/** Gives each of these pilots the step's page, once a run. The same page from a later run replaces the old one. */
export function keepPage(state,run,node,pilots){
  const page=node?.page;if(!page)return;
  for(const {account} of pilots){
    const kept=keptPagesOf(account);
    if(kept.some(row=>row.id===page.id&&row.runId===run.id))continue;
    const actor={...run,standing:account.missionStanding??{},personal:personalWithPull(account)};
    const entries=page.entries.filter(entry=>!entry.when||testMissionPredicate(entry.when,state,actor)).map(entry=>entry.text);
    const next=[...kept.filter(row=>row.id!==page.id),{id:page.id,runId:run.id,title:page.title,...(page.header&&{header:page.header}),entries}].slice(-KEEP_PAGES);
    while(next.length>1&&next.reduce((sum,row)=>sum+pageSize(row),0)>KEEP_CHARS)next.shift();
    account.keptPages=next;
  }
}
/** For the owner's client: the pages without the run they came from. */
export const keptPagesView=account=>keptPagesOf(account).map(({id,title,header,entries})=>({id,title,...(header&&{header}),entries}));
