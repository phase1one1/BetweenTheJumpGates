// A refused Bonded Storage order: the server replies ok:false with the reason in `receipt`, echoing the order's requestSeq.
// Returns {itemIds,text} for the pending order that was refused, otherwise undefined (success, view replies, other orders).
export function refusalFrom(reply,pending){
 if(!reply||!pending||reply.ok!==false||reply.requestSeq!==pending.seq)return undefined;
 const text=String(reply.receipt??reply.reason??'').trim();
 return{itemIds:pending.itemIds??[],text:text||'The order was refused.'};
}
