// Listeners that a redrawn view puts on window/document. They close over the view's DOM, so one left behind keeps the whole
// detached view alive (soak 2026-11-28: every Outfitter redraw leaked its tiles, images and listeners; heap +270 MB in minutes).
// Each entry says when its owner is gone; sweepGlobalListeners() removes the dead ones. Call it whenever a new view is built.
const live=new Set();
function drop(entry){live.delete(entry);try{entry.target.removeEventListener(entry.type,entry.handler,entry.options);}catch{}}
export function addGlobalListener(target,type,handler,options,alive){
  const entry={target,type,handler,options,alive};
  live.add(entry);target.addEventListener(type,handler,options);
  return ()=>drop(entry);
}
/** Removes every listener whose owner is gone. Returns how many are still registered. */
export function sweepGlobalListeners(){
  for(const entry of [...live]){let ok=false;try{ok=!!entry.alive();}catch{}if(!ok)drop(entry);}
  return live.size;
}
