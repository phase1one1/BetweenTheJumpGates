// The slot list on screen: one element per Outfitter visit. The port desk takes it off the page and puts it back when it rebuilds.
// draw() is the only code that fills it. The dealer and the storage screens hand over rows and never touch the element, so whichever
// of their updates arrives first, the list is drawn once per change and keeps its place, its selection and the focus.
import {equipmentBrowser} from './equipment-browser.js';
import {slotGroups,slotSelection,slotSorts,slotTitle} from './outfitter-slot-list.mjs';
import {slotListParts} from './port-key.mjs';
import {stateKey} from './state-key.js';
import {pressHeld} from './press-hold.mjs';
import {noteRedraw} from './redraw-watch.js';

const make=(parent,tag,text,className)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  if(className)element.className=className;
  parent?.append(element);
  return element;
};

// onLeave(): the pilot pressed "All equipment".
export function createSlotPanel(onLeave){
  const root=make(null,'section',undefined,'outfitter-slot-panel');root.setAttribute('aria-label','What fits the selected slot');
  const head=make(root,'div',undefined,'slot-head'),title=make(head,'h3',undefined,'slot-title');
  const sortLabel=make(head,'label','Sort'),sort=make(sortLabel,'select');
  const leave=make(head,'button','✕ All equipment');leave.type='button';leave.dataset.action='all-equipment';leave.onclick=()=>onLeave();
  // One line that always keeps its place: the storage status, or the port's answer to a button of this list.
  root.dataset.resultAnchor='slot-list';
  const answer=make(root,'div',undefined,'slot-line'),status=make(answer,'span',undefined,'slot-status');status.setAttribute('role','status');
  const result=make(answer,'span',undefined,'slot-result');result.dataset.resultSlot='slot-list';result.dataset.resultFirst='';
  root.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();source?.toSlot();}});
  const host=make(root,'div',undefined,'slot-host');
  // Pictures are kept between redraws, so an update never makes them blink.
  let source,key,view={},art=new Map(),grid,chosenSort;
  sort.onchange=()=>{chosenSort=sort.value;draw(true);};

  function focusOf(){
    const active=document.activeElement;
    if(!active||!host.contains(active))return;
    return {itemId:active.closest('[data-item-id]')?.dataset.itemId,action:active.dataset.action};
  }
  function restoreFocus(was,fresh){
    if(!was||document.querySelector('dialog:modal'))return;
    const find=(id,rest)=>id&&host.querySelector('[data-item-id="'+CSS.escape(id)+'"]'+rest);
    const target=!fresh&&was.action&&was.action!=='select'&&find(was.itemId,' [data-action="'+CSS.escape(was.action)+'"]:not(:disabled)');
    (target||find(view.selectedId,'.eq-tile')||leave).focus({preventScroll:true});
  }
  /** Fills the list when what it shows has changed. `force` also draws while the mouse button is down (the pilot's own click). */
  function draw(force=false){
    if(!source||!force&&pressHeld())return;
    const asked=source.key(),next=stateKey(slotListParts({...asked,sort:chosenSort}));
    if(next===key)return;
    key=next;
    const data=source.build(),{fit,slotId,fittedKey,rows}=data,weapon=[...rows.fitted,...rows.locker,...rows.bonded,...rows.dealer].some(row=>row.weapon);
    const sorts=slotSorts(weapon);
    if(!sorts.some(([value])=>value===chosenSort))chosenSort=undefined;
    sort.replaceChildren();
    for(const [value,label] of sorts)sort.add(new Option(label,value));
    sort.value=chosenSort??sorts[0][0];
    title.replaceChildren(slotTitle(fit,slotId)+' ');make(title,'span',rows.fitted.length?'what fits here':'empty · what fits here','slot-sub');
    status.textContent=status.title=asked.status??'';
    const groups=slotGroups(rows,{credits:data.credits,sort:sort.value,trained:asked.trained,sameInLocker:data.sameInLocker});
    if(view.slot!==slotId)art=new Map();
    const focused=focusOf(),was=view.selectedId;
    view=slotSelection(groups,view,slotId,fittedKey);
    const order=groups.flatMap(group=>group.items.map(row=>row.id));
    host.replaceChildren();
    const browser=equipmentBrowser(host,{source:'slot',label:'Parts that fit',card:true,view,placeholder:'Select a part to see its details.',
      onSelect:id=>{view.index=order.indexOf(id);},
      groups:groups.map(group=>({...group,action:group.guide?{label:'Where to find parts',onClick:data.openGuide}:undefined,
        items:group.items.map(row=>({...row,art:()=>picture(row)}))}))});
    grid=browser.grid;source.drawn?.(host);
    restoreFocus(focused,view.fresh&&was!==view.selectedId);
    noteRedraw('outfitter-slot-list',slotId);
  }
  function picture(row){
    if(!art.has(row.id))art.set(row.id,row.art());
    return art.get(row.id);
  }
  return {
    root,draw,
    /** The keyboard goes to the selected row. */
    focus(){(host.querySelector('.eq-row[aria-pressed="true"]')??leave).focus({preventScroll:true});},
    /** Puts the panel back on the page after the desk rebuilt it. `next` is {key(),build(),drawn(root),toSlot()}: what the list shows now. */
    mount(parent,next){
      source=next;
      root.querySelectorAll('.port-action-result').forEach(result=>result.remove()); // the desk's result line belongs to the previous build
      parent.append(root);draw(true);
      // Taking an element off the page forgets how far it was scrolled. The desk still moves its columns after this call.
      queueMicrotask(()=>{if(grid&&view.scrollTop!==undefined)grid.scrollTop=view.scrollTop;});
    },
    close(){source=undefined;key=undefined;view={};art=new Map();grid=undefined;host.replaceChildren();root.remove();},
  };
}
