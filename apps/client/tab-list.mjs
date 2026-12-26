// One strip of tabs: a single Tab stop, clicks, arrow keys, Home and End. Used by the Journal and Settings.
// The owner remembers which tab is shown and draws its page.
export function tabFromKey(key,index,count,vertical=false){
  if(key==='Home')return 0;
  if(key==='End')return count-1;
  const step=key===(vertical?'ArrowDown':'ArrowRight')?1:key===(vertical?'ArrowUp':'ArrowLeft')?-1:0;
  return step?(index+step+count)%count:undefined;
}
export function markTabs(tabs,current){
  for(const tab of tabs){
    tab.setAttribute('aria-selected',String(tab===current));
    tab.tabIndex=tab===current?0:-1;
  }
}
export function bindTabs(tabs,select,{vertical=false}={}){
  for(const tab of tabs){
    tab.onclick=()=>select(tab);
    tab.onkeydown=event=>{
      const shown=tabs.filter(entry=>!entry.hidden),next=tabFromKey(event.key,shown.indexOf(tab),shown.length,vertical);
      if(next===undefined)return;
      event.preventDefault();select(shown[next]);
    };
  }
}
