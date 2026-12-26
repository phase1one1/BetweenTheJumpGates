// Public battle reports distinguish observed fighting from older reports and forecasts.
const labels={active:'Fighting now',reported:'Contact reported',recent:'Recent report',risk:'Possible fighting'};
const priority={active:0,reported:1,recent:2,risk:3};
const tiers={front:'War front',border:'Border',frontier:'Frontier',trade:'Trade route',core:'Core'};
const sizes={patrol:'Patrol',tactical:'Tactical engagement',warships:'Warships engaged',fleet:'Fleet engagement',major:'Major operation'};
const objectives={convoy:'Convoy escort',flagship:'Flagship defense'};
export function battleIntelText(report) {
  if(!report || !labels[report.state] || typeof report.title!=='string' || !report.title.trim())return '';
  return [report.reserved?'Intercept plotted':labels[report.state],sizes[report.size],objectives[report.objective],
    report.state==='risk'?tiers[report.tier]:null,report.title].filter(Boolean).join(' · ');
}
export function battleIntelRows(intel,names) {
  return Object.entries(intel ?? {}).filter(([id,report])=>names[id] && battleIntelText(report))
    .sort(([a,x],[b,y])=>priority[x.state]-priority[y.state] || names[a].localeCompare(names[b]))
    .map(([id,report])=>({id,name:names[id],text:battleIntelText(report)}));
}

// Keep the radio as the authority for public contacts. Private replies and
// completed transfers must never become intercepts on the chart.
export function situationRows(state,names){
  const rows=battleIntelRows(state.battleIntel,names).map(row=>{
    const report=state.battleIntel[row.id];
    return {...row,intercept:report.canIntercept===true && !report.reserved};
  });
  const civilian=[];
  const add=(call,local)=>{
    if(!call || call.paid || !call.freighterId || !['safe','under-fire',undefined].includes(call.stage))return;
    const id=local?state.systemId:call.systemId;
    if(!names[id])return;
    civilian.push({id,name:names[id],text:[call.title||'Mayday',call.name].filter(Boolean).join(' · '),
      target:call.freighterId,source:call});
  };
  if(!state.hyper && !state.jump){
    add(state.distress,true);
    const contact=state.frontierContact;
    if(contact?.targetId) civilian.push({id:state.systemId,name:names[state.systemId],
      text:contact.heading,target:contact.targetId});
    for(const relay of state.nearbyDistress??[])add(relay,false);
  }
  return [...civilian,...rows];
}
