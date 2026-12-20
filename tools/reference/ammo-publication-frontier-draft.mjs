// Draft finite reference model; assumes atomic durability and one shot/room/event.
// No real transactions, physics, authorization, delivery ordering or runtime use.
export function initial() {
  return {lot:1,shot:null,roomTick:0,mapping:null,publishedTick:0};
}
export function commitShot(state, actionId, tick) {
  if(state.shot){
    if(state.shot.actionId!==actionId || state.shot.tick!==tick) throw new Error('Conflicting shot');
    return state;
  }
  if(!actionId || !Number.isSafeInteger(tick) || tick!==state.roomTick+1 || state.lot!==1) throw new Error('Shot rejected');
  // Model assumption: lot, original shot and T1 journal share one atomic commit.
  return {...state,lot:0,shot:{actionId,tick},roomTick:tick};
}
export function commitEmptyTick(state, tick) {
  // Represents one durably committed intervening tick, not a skipped tick.
  if(!Number.isSafeInteger(tick)||tick!==state.roomTick+1) throw new Error('Noncontiguous tick');
  return {...state,roomTick:tick};
}
export function mapProjection(state, eventId, tick, order) {
  if(!state.shot || eventId!==state.shot.actionId) throw new Error('Unknown event');
  if(state.mapping){
    // Redelivery preserves the originally committed T2 tick and order.
    if(state.mapping.eventId!==eventId) throw new Error('Conflicting event');
    return state;
  }
  if(!Number.isSafeInteger(tick)||tick!==state.roomTick+1||!Number.isSafeInteger(order)||order<0) throw new Error('Invalid mapping');
  return {...state,roomTick:tick,mapping:{eventId,tick,order,projection:state.lot}};
}
export function publishThrough(state,tick) {
  if(!Number.isSafeInteger(tick)||tick<state.publishedTick||tick>state.roomTick) throw new Error('Invalid publication');
  // Conservative barrier: no T1 or later room publication until T2 is durable.
  if(state.shot && tick>=state.shot.tick && !state.mapping) throw new Error('Projection pending');
  return {...state,publishedTick:tick};
}
export function recover(durable) {
  // Test representation of a durable consistent snapshot, not a storage protocol.
  return structuredClone(durable);
}
