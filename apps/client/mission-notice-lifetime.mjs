// A mission notice goes away when what it is about is over. 'held' says a result waits for the dock; 'choice' says what an answer set in
// motion, so it ends when the run moves on to another stage or ends, or when the pilot docks.
export function runStage(model,runId){
  const row=[...(model?.activeRuns??[]),model?.active].find(entry=>entry && entry.runId===runId);
  return row?JSON.stringify([row.nodeTitle,row.status]):'gone';
}
export function noticeOver(notice,{model,docked}){
  if(!notice)return false;
  if(notice.kind==='held')return !!docked;
  if(notice.kind==='prize')return false;// it belongs to no stage: only its own time ends it
  return (!!docked && !notice.docked) || runStage(model,notice.runId)!==notice.stage;
}
