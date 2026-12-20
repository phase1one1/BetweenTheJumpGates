// Pure rows for the Trading post "Pilots in this system" panel. No DOM here; trade-request-ui.js draws them.
// state.pilots lists every captain in the system. view is state.tradeRequest from the server (may be undefined).

export const inFlightReason='In flight · can trade when docked at the same station';
export const declinedReason='Declined · you can ask again after your next landing';

// Rows for the panel, sorted by name. Each row: {id,name,status,action,label,note,disabled}.
// status: available | waiting | declined | in-flight | other-station | one-at-a-time | closed
// action: 'request' or 'cancel' (the button's order).
export const inTradeReason='Finish or cancel your current trade first.';

// The open player trade this captain can resume from the Trading post, or null. A closed trade window leaves the trade open on the
// server (it expires after a while), and docked captains have no other button to bring it back.
export function activeTrade(state,pilot) {
  const trade=state?.exchange;
  if(!trade || trade.kind!=='player' || trade.merchant || !pilot)return null;
  return {partner:trade.from===pilot.id?trade.recipient:trade.sender};
}

export function tradeRequestRows(state,pilot,view,portName=id=>id) {
  if(!pilot?.docked || !Array.isArray(state?.pilots))return [];
  const waitingFor=view?.outgoing?.to;
  const busy=!!state.exchange;
  const declined=new Set(view?.blocked ?? []);
  const rows=[];
  for(const other of state.pilots) {
    if(!other || other.id===pilot.id || other.hp===0)continue;
    const row={id:other.id,name:other.name,action:'request',label:'Request trade',disabled:true,status:'',note:''};
    if(other.id===waitingFor) {
      Object.assign(row,{status:'waiting',action:'cancel',label:'Cancel request',disabled:false,note:'Waiting for '+other.name+'…'});
    } else if(declined.has(other.id)) {
      Object.assign(row,{status:'declined',note:declinedReason});
    } else if(busy) {
      Object.assign(row,{status:'in-trade',note:inTradeReason});
    } else if(state.tradeRestricted) {
      Object.assign(row,{status:'closed',note:'Trading is closed here.'});
    } else if(!other.docked || other.jump) {
      Object.assign(row,{status:'in-flight',note:inFlightReason});
    } else if(other.portId!==pilot.portId) {
      Object.assign(row,{status:'other-station',note:'Docked at '+portName(other.portId)+' · can trade when docked at the same station'});
    } else if(waitingFor) {
      Object.assign(row,{status:'one-at-a-time',note:'One request at a time · cancel your pending request first.'});
    } else {
      Object.assign(row,{status:'available',disabled:false});
    }
    rows.push(row);
  }
  return rows.sort((a,b)=>a.name.localeCompare(b.name));
}

// The popup shows only while the captain is docked. It never shows in flight, so it cannot take focus from the helm.
export function incomingPopup(view,pilot,portName=id=>id) {
  const request=view?.incoming;
  if(!request || !pilot?.docked)return null;
  return {
    id:request.id,
    title:'Trade request',
    body:request.name+' asks to trade with you at '+(portName(request.portId ?? pilot.portId))+'.',
  };
}

export function panelSummary(rows) {
  if(!rows.length)return 'No other captains are in this system.';
  const ready=rows.filter(row=>row.status==='available').length;
  return rows.length+(rows.length===1?' other captain':' other captains')+' in this system · '+ready+' can trade now.';
}
