const storageKey='epsilon.dismissed-flight-notices.v1';
const text=value=>typeof value==='string'&&value.length>0&&value.length<500;

// Presentation history only. Server duel/rescue records and payments are untouched.
export function createNoticeMemory(storage){
  if(storage===undefined)try{storage=globalThis.localStorage;}catch{}
  let scope=null,entries=[];
  try{
    const saved=JSON.parse(storage?.getItem(storageKey)??'null');
    if(saved?.version===1&&Array.isArray(saved.entries))entries=saved.entries.filter(row=>
      row&&text(row.scope)&&text(row.id)&&Number.isFinite(row.until)&&row.until>=0).slice(-256);
  }catch{}
  const find=id=>entries.find(row=>row.scope===scope&&row.id===id);
  function put(id,until){
    entries=entries.filter(row=>row.scope!==scope||row.id!==id);
    entries.push({scope,id,until});entries=entries.slice(-256);
    try{storage?.setItem(storageKey,JSON.stringify({version:1,entries:entries.filter(row=>row.scope!==null)}));}catch{}
    return until;
  }
  return {
    setIdentity({worldId,pilotId}={}){scope=text(worldId)&&text(pilotId)?JSON.stringify([worldId,pilotId]):null;},
    dismissed:id=>find(id)?.until===0,
    dismiss(id){put(id,0);},
    deadline(id,duration,now){return find(id)?.until??put(id,now+duration);},
  };
}
