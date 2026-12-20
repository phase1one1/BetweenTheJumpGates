// Only an acknowledged advance may release a menu opened for a story choice.
// Presence updates, rejected choices and later unrelated runs cannot launch it.
const flightObjectives=new Set(['travel','dock','destroy','disable','escort','deliver','smuggle','scan','wait','all','any']);
export function choiceFlightHandoff(pending,model,{open,docked}){
  if(!pending)return 'none';
  if(!open || !model?.active || model.active.runId!==pending.runId)return 'clear';
  const current=pending.runRevision!==undefined?model.active.revision:model.revision;
  const prior=pending.runRevision!==undefined?pending.runRevision:pending.revision;
  if(!Number.isFinite(current)||current<=prior)return 'wait';
  if(model.active.status!=='active'||!flightObjectives.has(model.active.objectiveType))return 'clear';
  return docked?'port':'flight';
}
