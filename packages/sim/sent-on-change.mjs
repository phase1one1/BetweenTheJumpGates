// Large parts of a pilot's state that seldom change travel only when they change; the client keeps the last one it got. The host drops what it has
// already sent (withoutSent) and the client puts it back (withKept), both with the same lists. The host forgets what it sent whenever a seat drops,
// reconnects or comes back from a replay, so the next snapshot is whole.
/** Parts of `missionSystem`. The offer list alone is about 67 KB. */
export const missionParts=Object.freeze(['offers','contracts','history','claims']);
/** Parts of the pilot's own account. */
export const accountParts=Object.freeze(['missionReceipts','missionResults','items','consequences']);
/** Parts of the state itself. */
export const stateParts=Object.freeze(['wingGifts']);

/** Host: removes from `object` each part this seat already has. `sent` (a Map) remembers what it has. A part that is not there travels once, as null. */
export function withoutSent(object,parts,sent){
  for(const part of parts){
    const key=object[part]===undefined?undefined:JSON.stringify(object[part]);
    if(sent.has(part)&&sent.get(part)===key)delete object[part];
    else{sent.set(part,key);if(key===undefined)object[part]=null;}
  }
  return object;
}
/** Client: puts back into `object` each part the message left out. `kept` is a Map for the life of one connection. */
export function withKept(object,parts,kept){
  for(const part of parts){
    if(object[part]===null)kept.delete(part);
    else if(object[part]!==undefined)kept.set(part,object[part]);
    if(kept.has(part))object[part]=kept.get(part);else delete object[part];
  }
  return object;
}
