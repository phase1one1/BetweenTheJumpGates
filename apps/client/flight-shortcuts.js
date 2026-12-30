// The course panel has direct keys. Opening the full command list temporarily
// replaces those badges with the list's own numbered controls.
export function createFlightShortcuts({airborne,steering,resume}){
  const hud=document.getElementById('hud');
  const dialogs=['flightActivities','flightComms'].map(id=>document.getElementById(id));
  const trigger=document.getElementById('flightKeys');
  const strip=document.createElement('div');
  strip.className='flight-key-guide';strip.hidden=true;
  const help=document.createElement('span');
  const previous=document.createElement('button'),next=document.createElement('button'),done=document.createElement('button');
  for(const button of [previous,next,done])button.type='button';
  previous.textContent='[ Previous';next.textContent='Next ]';
  strip.append(help,previous,next,done);hud.append(strip);
  let scope=null,slots=[],page=0,returnToFlight=false,timer;
  const marked=new Map();
  const visible=el=>el.isConnected && el.checkVisibility(); // needs styles only; asking for rectangles would lay the page out
  const modal=()=>document.activeElement?.closest('dialog:modal') ?? document.querySelector('dialog:modal');
  const radio=document.getElementById('flightComms');
  function currentScope(){
    const blocking=modal();
    if(blocking)return dialogs.includes(blocking)?blocking:null;
    return airborne()?(radio.open?radio:hud):null;
  }
  const directKeys=['0','9','8','7'];
  let direct=[];
  function clearDirect(){
    for(const el of direct){
      delete (el.closest('label')??el).dataset.flightSlot;
      el.removeAttribute('aria-keyshortcuts');
    }
    direct=[];
  }
  function updateDirect(){
    // A distress reply or trade invitation can open the radio without using H.
    if(scope!==radio && radio.open && currentScope()===radio){enter(radio);return;}
    const editing=document.activeElement?.matches('select,textarea,input:not([type=checkbox]),[contenteditable=true]');
    const next=airborne() && !hud.inert && !modal() && !editing
      ? [...document.querySelectorAll('#flightRadio :is(#replyHunter,#plotRescue,#respondRescue,#plotRescueAttacker)'),
        ...document.querySelectorAll('#flightOrders button:not(#dock,#followFriend), #flightOrders summary, #flightOrders input[type=checkbox]')]
        .filter(el=>!el.closest('#flightComms, #pilotTrainingHud') && !el.disabled && visible(el)).slice(0,4)
      : [];
    if(next.length===direct.length && next.every((el,i)=>el===direct[i]))return;
    clearDirect();
    direct=next;
    direct.forEach((el,i)=>{
      // Live mission changes can promote a palette action into a course slot.
      marked.delete(el);
      (el.closest('label')??el).dataset.flightSlot=directKeys[i];
      el.setAttribute('aria-keyshortcuts',directKeys[i]);
    });
  }
  // A visible badge must describe a key that is currently handled, including
  // when a nonmodal radio dropdown has focus.
  for(const event of ['focusin','focusout'])document.addEventListener(event,()=>queueMicrotask(updateDirect));
  function resumeAfter(dialog){
    dialog.addEventListener('close',()=>{
      if(modal())resumeAfter(modal());
      else if(airborne())resume();
    },{once:true});
  }
  function unmark(){
    for(const [el,{anchor,old}] of marked){
      delete anchor.dataset.flightSlot;
      if(old===null)el.removeAttribute('aria-keyshortcuts');else el.setAttribute('aria-keyshortcuts',old);
    }
    marked.clear();
  }
  function leave(restore=false){
    clearInterval(timer);unmark();scope=null;slots=[];strip.hidden=true;hud.append(strip);
    trigger.setAttribute('aria-pressed','false');
    if(restore && returnToFlight && airborne() && !modal() && !steering())resume();
    returnToFlight=false;
    updateDirect();
  }
  function refresh(){
    if(!scope)return;
    if(currentScope()!==scope){leave();return;}
    const roots=scope===hud?[hud,document.getElementById('flightRadio'),document.querySelector('body > header')]:[scope];
    const controls=roots.filter(Boolean).flatMap(root=>[...root.querySelectorAll('button,summary,select,input[type=checkbox]')])
      .filter(el=>el!==trigger && !strip.contains(el) && !el.closest('form[method=dialog],#contactGroups') && visible(el) &&
        (marked.has(el) || !el.hasAttribute('aria-keyshortcuts')));
    // Stable semantic keys survive controls that are rebuilt by a snapshot.
    const seen=new Map(),live=new Map();
    for(const el of controls){
      const container=el.closest('fieldset, [data-quest], details');
      const group=container?.querySelector(':scope > legend,:scope > summary')?.textContent??'';
      const name=el.id || group+'|'+el.tagName+'|'+el.textContent.trim();
      const occurrence=seen.get(name)??0;seen.set(name,occurrence+1);
      const key=name+'|'+occurrence;live.set(key,el);
      if(!slots.includes(key))slots.push(key);
    }
    const digits=scope===radio && !modal() ? [1,2,4,5,6] : [1,2,3,4,5,6];
    const pageSize=digits.length;
    const pages=Math.max(1,Math.ceil(slots.length/pageSize));page=Math.min(page,pages-1);
    previous.hidden=next.hidden=pages===1;previous.disabled=!page;next.disabled=page+1===pages;
    help.textContent=pages>1?'Command keys · '+(page+1)+' / '+pages:'Command keys';
    const assigned=new Map(slots.slice(page*pageSize,(page+1)*pageSize).map((key,i)=>[live.get(key),'Shift+'+digits[i]]));
    for(const [el,entry] of marked){
      if(assigned.get(el)===entry.anchor.dataset.flightSlot)continue;
      delete entry.anchor.dataset.flightSlot;
      if(entry.old===null)el.removeAttribute('aria-keyshortcuts');else el.setAttribute('aria-keyshortcuts',entry.old);
      marked.delete(el);
    }
    for(const [el,digit] of assigned){
      if(!el || marked.has(el))continue;
      const anchor=el.matches('select,input')?(el.closest('label') || el.labels?.[0] || el):el;
      marked.set(el,{anchor,old:el.getAttribute('aria-keyshortcuts')});anchor.dataset.flightSlot=digit;
      el.setAttribute('aria-keyshortcuts',digit);
    }
  }
  function enter(newScope){
    if(!newScope)return;
    if(scope!==newScope){unmark();slots=[];page=0;scope=newScope;}
    done.textContent=newScope===hud?'Shift+0 · Done':newScope===radio && !modal()?'H · Close':'0 · Close';
    newScope.append(strip);strip.hidden=false;trigger.setAttribute('aria-pressed','true');
    refresh();clearInterval(timer);timer=setInterval(refresh,220);
  }
  function toggle(){
    if(scope?.matches('dialog[open]')){scope.close();leave(true);return;}
    if(scope){leave(true);return;}
    returnToFlight=steering();enter(currentScope());
  }
  trigger.onclick=toggle;previous.onclick=()=>{page=Math.max(0,page-1);refresh();};
  next.onclick=()=>{page++;refresh();};done.onclick=toggle;
  for(const dialog of dialogs){
    dialog.addEventListener('close',()=>{
      if(scope===dialog)leave(true);
    });
  }
  function openDialog(action){
    const wasFlying=steering()||returnToFlight;
    action();
    const opened=currentScope();
    if(dialogs.includes(opened)){returnToFlight=wasFlying;enter(opened);}
    else if(wasFlying && modal())resumeAfter(modal());
  }
  function handle(event){
    if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing||hud.inert)return false;
    if(event.target.matches('textarea,input:not([type=checkbox]),[contenteditable=true]'))return false;
    const navigate=document.getElementById('navigateHail');
    if(navigate && event.shiftKey && event.code==='Digit3' && currentScope()===radio && visible(navigate) && !navigate.disabled){
      event.preventDefault();
      if(!event.repeat)navigate.click();
      return true;
    }
    const selecting=event.target.matches('select');
    if(event.code==='Digit0' && !selecting && currentScope() && (event.shiftKey || scope && modal())){
      event.preventDefault();
      if(!event.repeat){
        if(event.shiftKey && scope===radio && !modal()){radio.close();enter(hud);}
        else toggle();
      }
      return true;
    }
    const slot=directKeys.indexOf(event.code.slice(5));
    if(!event.shiftKey && !modal() && !selecting && event.code.startsWith('Digit') && slot>=0 && airborne()){
      event.preventDefault();
      if(!event.repeat){
        updateDirect();
        const control=direct[slot];
        if(control && !control.disabled)openDialog(()=>control.click());
      }
      return true;
    }
    if(!scope || scope!==currentScope() || selecting)return false;
    const commandKey=event.shiftKey && /^Digit[1-6]$/.test(event.code)?'Shift+'+event.code.slice(-1):null;
    if(!commandKey && (event.shiftKey || !['BracketLeft','BracketRight'].includes(event.code)))return false;
    event.preventDefault();if(event.repeat)return true;
    if(event.code==='BracketLeft'){previous.click();return true;}
    if(event.code==='BracketRight'){next.click();return true;}
    const choice=[...marked].find(([,m])=>m.anchor.dataset.flightSlot===commandKey)?.[0];
    if(!choice || !visible(choice) || choice.disabled){refresh();return true;}
    if(choice.matches('select')){
      if(choice.id==='commsContact' && !modal()){
        if(choice.options.length){
          choice.selectedIndex=(choice.selectedIndex+1)%choice.options.length;
          choice.dispatchEvent(new Event('change',{bubbles:true}));
          refresh();
        }
        return true;
      }
      choice.focus();
      const picked=()=>{if(scope===hud && returnToFlight)resume();};
      choice.addEventListener('change',picked,{once:true});return true;
    }
    if(choice.matches('summary')){choice.click();unmark();slots=[];page=0;refresh();return true;}
    const wasFlying=returnToFlight,oldScope=scope;
    choice.click();
    const opened=currentScope();
    if(dialogs.includes(opened)){returnToFlight=wasFlying;enter(opened);}
    else if(oldScope===hud){
      if(wasFlying && modal())resumeAfter(modal());
      leave(true);
    }
    return true;
  }
  return {handle,openDialog,updateDirect,reset:()=>leave()};
}
