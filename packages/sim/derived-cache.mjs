// Answers that cannot change while what they were worked out from stays the same. A snapshot asks for them many times a second for each pilot.

const MAX_KEYS=256;// for each definition: contract levels, and the captains different pilots remember
const parts=['id','nodes','contract','rewards','requirements','brief'];
/**
 * `compute(definition,...args)`, worked out once for each definition and `key(...args)` (default: the first argument).
 * Definitions and the runs' copies of them are never edited in place: a change makes a new object, or puts a new part in this one, and both are
 * noticed. The answer is shared, so callers must not write to it.
 */
export function perDefinition(compute,key=value=>value){
  const known=new WeakMap();
  return (definition,...args)=>{
    if(!definition||typeof definition!=='object')return compute(definition,...args);
    let entry=known.get(definition);
    if(!entry||parts.some((part,i)=>entry.from[i]!==definition[part]))known.set(definition,entry={from:parts.map(part=>definition[part]),answers:new Map()});
    const at=key(...args);
    if(entry.answers.has(at))return entry.answers.get(at);
    const answer=compute(definition,...args);
    if(entry.answers.size>=MAX_KEYS)entry.answers.clear();
    entry.answers.set(at,answer);
    return answer;
  };
}
/** `compute(list)` for a list that only grows at its end, such as a pilot's mission receipts: worked out again when it is another list or has another end. */
export function perHistory(compute){
  const known=new WeakMap();
  return list=>{
    const entry=known.get(list);
    if(entry&&entry.length===list.length&&entry.last===list.at(-1))return entry.answer;
    const answer=compute(list);
    known.set(list,{length:list.length,last:list.at(-1),answer});
    return answer;
  };
}
