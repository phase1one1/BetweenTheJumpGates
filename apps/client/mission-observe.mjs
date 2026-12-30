const meters=value=>Math.abs(value)<1000?Math.round(value)+' m':(value/1000).toFixed(1).replace(/\.0$/,'')+' km';
const STOPPED={range:'too far away',speed:'too fast',view:'keep it in front of you',left:'you left the contact'};
const DONE_SHOWN_MS=4000,DONE_AT_SECONDS=1.6,PRIORITY={scanning:0,stopped:1,near:2,complete:3};
// `task`: a hold beside a contact for work other than a scan (mission-scan.mjs).
const doneWord=row=>row.kind==='hold'?'Position held':row.task?'Done':'Scan complete';

// The words and the bar for one `scans` row of the mission view (packages/sim/mission-scan.mjs scanRow, mission-objective-progress.mjs
// holdRow). The same readout box as the customs scanner (mission-roles.mjs scanReadout), with its own states: obs-near, obs-scanning,
// obs-stopped and obs-done.
export function observeReadout(row){
  if(!row)return null;
  const hold=row.kind==='hold',left=Math.max(0,Math.ceil(row.duration-row.elapsed-1e-6)),progress=row.duration>0?Math.min(1,row.elapsed/row.duration):0;
  if(row.state==='complete')return {state:'obs-done',text:doneWord(row),progress:1};
  if(row.state==='scanning')return {state:'obs-scanning',progress,text:(hold?'Holding position':row.task??(row.mine===false?'Wingmate scanning ':'Scanning ')+row.subject)+' · '+left+' s left'+(hold&&Number.isFinite(row.inside)?' · '+meters(row.inside)+' to the edge':'')};
  if(row.state==='stopped')return {state:'obs-stopped',progress:0,text:(row.task?'Stopped: ':'Scan stopped: ')+(STOPPED[row.reason]??'out of position')};
  const need=[];
  if(row.blocked==='range'||row.distance>row.radius)need.push('move within '+meters(row.radius));
  if(row.view&&(need.length||row.blocked==='view'))need.push(need.length?'keep it in front of you':'turn to face it');
  if(row.blocked==='speed'||row.speed>row.maxSpeed)need.push('slow to '+row.maxSpeed+' m/s');
  const live=(hold||row.view)&&row.maxSpeed===undefined?meters(row.distance)+' away':meters(row.distance)+' away · '+row.speed+' m/s';
  if(need.length)return {state:'obs-near',progress:0,text:(hold?'Hold position: ':row.task?row.task+': ':(row.optional?'Optional · to':'To')+' scan '+row.subject+': ')+need.join(' and ')+' · '+live};
  if(row.optionalFirst)return {state:'obs-near',progress:0,text:'In range. Press 0 to scan now, or finish first: '+row.optionalFirst};
  return {state:'obs-near',progress:0,text:row.task?'In range · '+row.task:'In range · scan starting'};
}

// Picks the row to show and remembers when a scan has just finished: the mission moves on at once when the scan was its last objective,
// so the row vanishes while the last frame was a scan about to finish. Call once per frame with the active run id and a millisecond clock.
export function createObserveTracker(){
  let last=null,doneUntil=0,done='';
  return (runId,rows,now)=>{
    const row=[...(rows??[])].sort((a,b)=>(PRIORITY[a.state]??9)-(PRIORITY[b.state]??9))[0]??null;
    if(last&&(last.runId===runId||!runId)&&last.state==='scanning'&&last.left<=DONE_AT_SECONDS&&(!row||row.state==='near'||row.id!==last.id)){doneUntil=now+DONE_SHOWN_MS;done=doneWord(last);}
    last=row&&{runId,id:row.id,state:row.state,left:row.duration-row.elapsed,kind:row.kind,task:row.task};
    if(row&&row.state!=='near'||now>=doneUntil)return observeReadout(row);
    return {state:'obs-done',text:done,progress:1};
  };
}

// Show only one contextual observation on the flight HUD; the Journal retains all actions.
export function flightObservation(row,pilot){
  if(!row?.joined||!pilot||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds||row.status!=='active')return null;
  const actions=(row.actions??[]).filter(action=>action.action==='interact'&&action.flightObserve);
  return actions.find(action=>action.observing)||actions.find(action=>action.enabled)||null;
}
