const stationLetters='ABCDEFGJKLOPQRSTUVWYZ'.split('');
const menuKeys=[...'123456789',...stationLetters,...stationLetters.map(letter=>'Shift+'+letter)];
// These chords are independent of course, radio, steering and power controls.
// The full command list also reaches controls that exceed these HUD shortcuts.
// Boarding keys are fixed, not handed out by position: a control that carries data-fixed-key always gets that chord
// in flight, and no other control is ever given it. Shift+B sends the boarding team; Shift+G plots the approach.
export const BOARDING_SEND_KEY='Shift+B',BOARDING_PLOT_KEY='Shift+G';
export const reservedHudKeys=Object.freeze([BOARDING_SEND_KEY,BOARDING_PLOT_KEY]);
const hudKeys=['Shift+P','Shift+U','Shift+Y','Shift+L','Shift+T','Shift+J','Shift+K'];
// Flight key assignment: fixed-key controls first (first one wins a chord), then the rest in DOM order from `keys`.
export function assignHudKeys(controls,keys=hudKeys,fixedKeyOf=el=>el.dataset?.fixedKey){
  const result=new Map(),taken=new Set(reservedHudKeys),rest=[];
  for(const el of controls){
    const fixed=fixedKeyOf(el);
    if(fixed && reservedHudKeys.includes(fixed)){if(![...result.values()].includes(fixed))result.set(el,fixed);}
    else rest.push(el);
  }
  const free=keys.filter(key=>!taken.has(key));
  rest.slice(0,free.length).forEach((el,i)=>result.set(el,free[i]));
  return result;
}

// Menu keys go out in page order. Controls marked data-key-first come before the rest, so the keys of a menu's tabs and
// of its footer stay the same whichever page is shown.
export const menuKeyOrder=controls=>[...controls].sort((a,b)=>Number(b.dataset.keyFirst!==undefined)-Number(a.dataset.keyFirst!==undefined));

export function installInterfaceShortcuts({activateFlight}){
  const hud=document.getElementById('hud'),port=document.getElementById('port'),brief=document.getElementById('brief');
  const selector='button, summary, a[href], [role="button"]';
  const descriptions=new WeakMap();
  const pages=document.createElement('div');
  pages.className='shortcut-pages';pages.hidden=true;
  const back=document.createElement('button'),next=document.createElement('button'),count=document.createElement('span');
  back.type=next.type='button';
  back.textContent='[ Previous shortcuts';next.textContent='Next shortcuts ]';
  pages.append(back,count,next);
  const visible=el=>el.isConnected && !el.closest('[inert]') && el.checkVisibility(); // needs styles only; asking for rectangles would lay the page out
  const usable=el=>visible(el) && !el.matches(':disabled,[aria-disabled="true"]');
  const screen=()=>document.activeElement?.closest('dialog:modal') || [...document.querySelectorAll('dialog:modal')].at(-1) ||
    (!port.hidden?port:!brief.hidden?brief:hud);
  let owner,choices=new Map(),page=0,pending;
  function refresh(){
    const root=screen(),modal=root.tagName==='DIALOG';
    if(owner!==root){owner=root;page=0;}
    // Story hails live outside the HUD. Give their choices the first available
    // flight chords so every answer stays reachable even with a busy HUD.
    const roots=modal?[root]:[document.querySelector('.mission-hail'),root,document.querySelector('body > header'),document.querySelector('.trade-invitation'),document.getElementById('duelNotice')];
    const portScreen=!port.hidden||!brief.hidden,flight=!portScreen && (root===hud || ['flightComms','flightActivities'].includes(root.id));
    const keys=flight?hudKeys:menuKeys,active=new Map(),controls=new Set();
    // A port screen without a modal hands out no shortcuts, so there is nothing to scan. The scan asks every button for its
    // rectangles, which forces a layout of the whole Outfitter each time (20 a second while the HUD rewrites its text).
    // Pilot Information uses native dialog and focus navigation only.
    for(const area of root.id==='pilotInformation' || (portScreen && !modal)?[]:roots.filter(Boolean)){
      for(const el of area.querySelectorAll(selector)){
        if(el.hasAttribute('aria-keyshortcuts') || el.hasAttribute('data-flight-slot') || el.closest('.flight-key-guide,.shortcut-pages,#contactGroups') || !usable(el))continue;
        if(modal && el.closest('form[method=dialog]')){
          if(!el.querySelector('kbd'))active.set(el,'Esc');
        }else if(!portScreen)controls.add(el);
      }
    }
    const pageCount=Math.max(1,Math.ceil(controls.size/keys.length));
    page=flight?0:Math.min(page,pageCount-1);
    const start=page*keys.length;
    if(flight)for(const [el,key] of assignHudKeys(controls,keys))active.set(el,key);
    else menuKeyOrder(controls).slice(start,start+keys.length).forEach((el,i)=>active.set(el,keys[i]));
    pages.hidden=flight || pageCount===1;
    if(!pages.hidden){
      if(pages.parentNode!==root)root.append(pages);
      back.disabled=page===0;next.disabled=page===pageCount-1;
      count.textContent='Shortcuts '+(page+1)+' / '+pageCount;
    }
    for(const [el,key] of active){
      if(el.dataset.uiKey===key)continue;
      el.dataset.uiKey=key;
      if(!descriptions.has(el))descriptions.set(el,el.getAttribute('aria-description'));
      el.setAttribute('aria-description',[descriptions.get(el),'Shortcut: '+key].filter(Boolean).join(' '));
    }
    for(const el of choices.keys())if(!active.has(el)){
      delete el.dataset.uiKey;
      const original=descriptions.get(el);
      if(original==null)el.removeAttribute('aria-description');else el.setAttribute('aria-description',original);
      descriptions.delete(el);
    }
    choices=active;
  }
  back.onclick=()=>{page--;refresh();};next.onclick=()=>{page++;refresh();};
  window.addEventListener('keydown',event=>{
    if(event.isComposing || event.ctrlKey || event.metaKey || event.altKey)return;
    if(event.target.closest('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]'))return;
    // A scene can arrive just before its mutation observer's scheduled refresh.
    // Refresh on a candidate flight chord so the label and action agree at once.
    if(screen()!==owner || (event.shiftKey && hudKeys.includes('Shift+'+event.code.replace(/^(Digit|Key)/,''))))refresh();
    const pageKey=!pages.hidden && !event.shiftKey && ({BracketLeft:back,BracketRight:next})[event.code];
    const key=(event.shiftKey?'Shift+':'')+event.code.replace(/^(Digit|Key)/,'');
    const choice=pageKey || [...choices].find(([,k])=>k===key)?.[0];
    if(!choice || choice.hasAttribute('aria-keyshortcuts') || choice.hasAttribute('data-flight-slot') || !usable(choice))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(owner===hud)activateFlight(()=>choice.click());else choice.click();
  },true);
  new MutationObserver(changes=>{
    if(pending || (owner===port && !port.hidden && !document.querySelector('dialog:modal')))return;
    if(!changes.some(c=>!pages.contains(c.target) && (c.type==='attributes' || [...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1))))return;
    pending=setTimeout(()=>{pending=null;refresh();},50);
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','inert','disabled','data-flight-slot','aria-disabled','aria-expanded']});
  window.addEventListener('resize',refresh);
  refresh();
}
