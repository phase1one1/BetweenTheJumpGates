// Shared equipment browser: a responsive tile grid plus one fixed-size inspector.
// Used by the port Outfitter for the Dealer, Ship locker and Bonded Storage tabs.
//
// Contract
// - Selection happens only on click (or Enter/Space on a focused tile, which a
//   native <button> turns into a click). Hover and focus never touch the inspector.
// - The inspector always exists and has a CSS-fixed height. With nothing
//   selected it shows a placeholder of the same size.
// - `view` is a plain object owned by the caller ({selectedId,scrollTop}) so the
//   selection and scroll position survive the port desk rebuilding its DOM.
const make=(parent,tag,text,className)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  if(className)element.className=className;
  parent?.append(element);
  return element;
};

// A stat row whose value is a sentence (response, Ship fire ...) gets the full width under its label,
// so the label keeps its own line instead of being squeezed beside the text.
export const LONG_ROW_CHARS=26;
export function markLongRows(root) {
  for(const row of root?.querySelectorAll?.('.loot-card-stats>div')??[]) {
    const label=row.querySelector('dt')?.textContent??'',value=row.querySelector('dd')?.textContent??'';
    row.classList.toggle('is-long',value.length>LONG_ROW_CHARS||label.length+value.length>LONG_ROW_CHARS+14);
  }
}

export function findSelectedItem(items,selectedId) {
  return selectedId===undefined?undefined:items.find(item=>item.id===selectedId);
}

// One tile of the grid. Shared with the boarding loot screen (boarding-loot.js).
// item: {id,name,detail?,figure?:{label,num,skillNum},value?,badge?,ribbon?,rarity?,installed?,art?:()=>Node}; options.tag 'div' makes a listbox option
// (role=option, no tab stop of its own) for callers that handle keys themselves; the default is a native button.
// A Unique tile carries a small diamond in the corner of its art; item.ribbon is a short label across the art's corner.
export function equipmentTile(parent,item,{controls,tag='button'}={}) {
  const tile=make(parent,tag,undefined,'eq-tile');
  if(tag==='button')tile.type='button';
  else {tile.setAttribute('role','option');tile.tabIndex=-1;}
  tile.dataset.itemId=item.id;
  tile.dataset.action='select';
  if(item.rarity)tile.dataset.rarity=String(item.rarity).toLowerCase();
  if(controls)tile.setAttribute('aria-controls',controls);
  const frame=make(tile,'span',undefined,'eq-tile-art');
  const image=item.art?.();
  if(image) {
    if(image.tagName==='IMG')image.loading='lazy';
    frame.append(image);
  }
  if(tile.dataset.rarity==='unique'||tile.dataset.rarity==='elite')make(frame,'span','◆','eq-tile-mark').setAttribute('aria-hidden','true');
  if(item.ribbon)make(frame,'span',item.ribbon,'eq-tile-ribbon');
  make(tile,'strong',item.name,'eq-tile-name').title=item.name;
  if(item.installed)tile.dataset.installed='true';
  if(item.detail)make(tile,'small',item.detail,'eq-tile-detail');
  if(item.figure){
    const figure=make(tile,'span',undefined,'eq-tile-figure');
    make(figure,'span',item.figure.label);
    make(figure,'b',item.figure.num,'oc-fitted-value');
    make(figure,'b',item.figure.skillNum,'oc-skilled-value');
  }
  make(tile,'span',item.value??'','eq-tile-value');
  if(item.badge)make(tile,'small',item.badge,'eq-tile-badge');
  return tile;
}

// One row of a slot list: the same button as a tile, laid out as a line. The figure is a number with its change against the fitted part.
// item: {id,name,detail?,figure?:{label,num,skillNum,change?,skillChange?},price?,own?,fitted?,warn?,dim?,rarity?,art?:()=>Node}
export function equipmentRow(parent,item,{controls}={}) {
  const row=make(parent,'button',undefined,'eq-tile eq-row');
  row.type='button';row.dataset.itemId=item.id;row.dataset.action='select';
  if(item.rarity)row.dataset.rarity=String(item.rarity).toLowerCase();
  if(item.fitted)row.dataset.installed='true';
  if(item.dim)row.dataset.dim='true';
  if(controls)row.setAttribute('aria-controls',controls);
  const frame=make(row,'span',undefined,'eq-tile-art'),image=item.art?.();
  if(image)frame.append(image);
  const text=make(row,'span',undefined,'eq-row-text');
  make(text,'span',item.name,'eq-tile-name').title=item.name;
  const detail=make(text,'span',item.detail??'','eq-tile-detail');
  if(item.warn)detail.dataset.warn='true';
  const figure=make(row,'span',undefined,'eq-row-figure');
  for(const [view,num,change] of item.figure?[['oc-fitted-value',item.figure.num,item.figure.change],['oc-skilled-value',item.figure.skillNum,item.figure.skillChange]]:[]) {
    const value=make(figure,'span',undefined,view);
    value.title=item.figure.label;
    make(value,'b',num);
    const delta=item.fitted?make(value,'span','fitted','eq-row-change'):change&&make(value,'span',change.text,'eq-row-change');
    if(change)delta.dataset.dir=change.direction;
  }
  const price=make(row,'span',item.own?'Yours':item.price??'','eq-row-price');
  if(item.own)price.dataset.own='true';
  return row;
}

// items: [{id,name,detail?,value?,badge?,rarity?,art?:()=>Node}]
// groups: instead of items, rows under headings: [{id,title,note?,items,empty?,action?:{label,onClick}}]. A row's own item.inspect draws its card.
// In a list with groups, Up, Down, Home and End move through the rows and select them; Tab goes from the selected row to its card.
// inspect(item,parts): fills parts.body / parts.actions (and may overwrite
// parts.kicker, parts.title, parts.subtitle text). Call parts.redraw() to
// refill the same inspector (for example after changing a mount choice).
// emptyAction: [{label,onClick}] buttons shown under the empty text, pointing to where matching items are.
// card: true gives the inspector no art and head of its own and no fixed height; the caller's inspect() draws the stat card.
export function equipmentBrowser(parent,{source,label,items,view={},emptyText='Nothing to show.',emptyAction=[],placeholder='Select an item to see its details and actions.',inspect,card=false,groups,onSelect}) {
  if(groups)items=groups.flatMap(group=>group.items);
  const root=make(parent,'div',undefined,'eq-browser');
  root.dataset.source=source;
  const layout=make(root,'div',undefined,'eq-layout');
  const grid=make(layout,'div',undefined,'eq-grid');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label',label);
  const inspector=make(layout,'aside',undefined,'eq-inspector');
  if(card)inspector.classList.add('is-card');
  inspector.id='eq-inspector-'+source;
  inspector.setAttribute('aria-label',label+' details');
  const tiles=new Map();
  let parts;

  if(groups)grid.className='eq-grid eq-rows';
  for(const group of groups??[]) {
    if(group.title) {
      const heading=make(grid,'div',undefined,'eq-group');
      heading.dataset.group=group.id;
      make(heading,'span',group.title);
      make(heading,'span',group.note??'','eq-group-note');
    }
    if(!group.items.length&&group.empty)make(grid,'p',group.empty,'eq-group-empty');
    if(group.action) {
      const button=make(grid,'button',group.action.label,'eq-empty-action');
      button.type='button';
      button.onclick=group.action.onClick;
    }
    for(const item of group.items) {
      const row=equipmentRow(grid,item,{controls:inspector.id});
      row.onclick=()=>select(item.id,true);
      tiles.set(item.id,row);
    }
  }
  if(!items.length&&!groups) {
    const empty=make(grid,'div',undefined,'eq-empty');
    make(empty,'p',emptyText,'eq-empty-text');
    for(const action of emptyAction) {
      const button=make(empty,'button',action.label,'eq-empty-action');
      button.type='button';
      button.dataset.action='empty-hint';
      button.onclick=action.onClick;
    }
  }
  for(const item of groups?[]:items) {
    const tile=equipmentTile(grid,item,{controls:inspector.id});
    tile.onclick=()=>select(item.id,true);
    tiles.set(item.id,tile);
  }

  function draw() {
    const item=findSelectedItem(items,view.selectedId);
    for(const [id,tile] of tiles){
      tile.setAttribute('aria-pressed',String(id===item?.id));
      if(groups)tile.tabIndex=item?id===item.id?0:-1:0;
    }
    if(!item) {
      parts=undefined;
      inspector.replaceChildren();
      delete inspector.dataset.itemId;
      delete inspector.dataset.rarity;
      inspector.classList.add('is-empty');
      make(inspector,'p',placeholder,'eq-placeholder');
      return;
    }
    if(!parts || inspector.dataset.itemId!==item.id) {
      inspector.replaceChildren();
      inspector.classList.remove('is-empty');
      inspector.dataset.itemId=item.id;
      if(item.rarity)inspector.dataset.rarity=String(item.rarity).toLowerCase();
      else delete inspector.dataset.rarity;
      const art=make(inspector,'div',undefined,'eq-art');
      const image=card?undefined:item.art?.();
      if(image)art.append(image);
      const head=make(inspector,'div',undefined,'eq-head');
      parts={
        root:inspector,
        kicker:make(head,'p',undefined,'eq-kicker'),
        title:make(head,'h4',undefined,'eq-title'),
        subtitle:make(head,'small',undefined,'eq-subtitle'),
        body:make(inspector,'div',undefined,'eq-body'),
        actions:make(inspector,'div',undefined,'eq-actions'),
        redraw:draw,
      };
      parts.actions.setAttribute('role','group');
      parts.actions.setAttribute('aria-label','Actions for '+item.name);
    }
    parts.kicker.textContent=item.detail??'';
    parts.title.textContent=item.name;
    parts.subtitle.textContent='';
    parts.body.replaceChildren();
    parts.actions.replaceChildren();
    (item.inspect??inspect)?.(item,parts);
    markLongRows(parts.body);
    parts.kicker.hidden=!parts.kicker.textContent;
    parts.subtitle.hidden=!parts.subtitle.textContent;
    parts.actions.hidden=!parts.actions.childElementCount;
  }

  function isSingleColumn() {
    if(typeof getComputedStyle!=='function')return false;
    try {return getComputedStyle(layout).gridTemplateColumns.split(' ').length===1;}
    catch {return false;}
  }

  function select(id,fromUser=false) {
    view.selectedId=id;
    onSelect?.(id);
    draw();
    if(fromUser && isSingleColumn())inspector.scrollIntoView?.({block:'nearest'});
  }

  if(groups)grid.addEventListener('keydown',event=>{
    const ids=items.map(item=>item.id),at=ids.indexOf(event.target.closest?.('.eq-row')?.dataset.itemId);
    const to={ArrowDown:at+1,ArrowUp:at-1,Home:0,End:ids.length-1}[event.key];
    if(at<0||to===undefined||event.altKey||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    const id=ids[Math.max(0,Math.min(ids.length-1,to))];
    select(id);tiles.get(id).focus({preventScroll:true});tiles.get(id).scrollIntoView?.({block:'nearest'});
  });
  grid.addEventListener('scroll',()=>{view.scrollTop=grid.scrollTop;},{passive:true});
  draw();
  if(view.scrollTop && typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{grid.scrollTop=view.scrollTop;});
  return {root,grid,inspector,select:id=>select(id),redraw:draw};
}
