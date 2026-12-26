// A screen that rebuilds its DOM on a state message must not do it between press and release: the browser then sends the click to
// the common parent of the old and the new button, and the button never hears it. A screen asks pressHeld() first and leaves the
// redraw to a later message. Covers the mouse, touch and pen, the Space key (a button acts on its release; Enter acts at once) and
// a drag, which ends when its element leaves the page.
const CONTROLS='button,a,input,select,textarea,summary,label,[role="button"],[role="tab"],[draggable="true"]';
export const PRESS_HOLD_MS=5000;// a release the page never hears about must not freeze the screen
export function createPressHold(root,{target=globalThis.window,now=()=>performance.now(),defer=fn=>setTimeout(fn,0)}={}){
  let since=null,dragging=false;
  const press=event=>{dragging=false;if(event.target?.closest?.(CONTROLS))since=now();};
  // The click follows the release in the same task, so the hold ends just after it. A new press in between keeps its own hold.
  const release=()=>{const ended=since;if(!dragging&&ended!==null)defer(()=>{if(!dragging&&since===ended)since=null;});};
  root.addEventListener('pointerdown',press,true);
  root.addEventListener('keydown',event=>{if(event.code==='Space'&&!event.repeat)press(event);},true);
  // The browser cancels the pointer when a drag starts. 'drag' keeps coming while it lasts, so a long drag stays held.
  for(const type of ['dragstart','drag'])root.addEventListener(type,()=>{dragging=true;since=now();},true);
  root.addEventListener('dragend',()=>{dragging=false;release();},true);
  for(const type of ['pointerup','pointercancel','blur'])target.addEventListener(type,release,true);
  target.addEventListener('keyup',event=>{if(event.code==='Space')release();},true);
  return {held:()=>since!==null&&now()-since<PRESS_HOLD_MS};
}
// One hold for the whole page, shared by every screen that redraws on state messages.
const page=globalThis.window?.addEventListener&&globalThis.document?.addEventListener?createPressHold(document):undefined;
export const pressHeld=()=>!!page?.held();
