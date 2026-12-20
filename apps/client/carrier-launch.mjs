// A sortie gets a fresh contact ID. Ignore the initial snapshot on join or
// system change, and never retrigger when a contact moves between HUD lists.
export function carrierLaunchTracker(){
  const heard=new Set();
  return (state,continuous)=>{
    if(!continuous)heard.clear();
    const cues=[];
    for(const rows of [state?.traffic,state?.targets])for(const craft of rows??[]){
      if(!(craft.launchSeconds>0)||!craft.id||heard.has(craft.id))continue;
      if(heard.size>=128)heard.delete(heard.values().next().value);
      heard.add(craft.id);
      if(continuous&&craft.launchSeconds>=1.45)cues.push(craft);
    }
    return cues;
  };
}
