// Weapons HUD: the fixed-size "Weapons & wing" panel and the two weapon labels at the reticle (owner 2026-11-29).
// Pure model (weaponsHudModel) plus a small DOM writer (renderRow) that rebuilds a row only when its content key changes.
// A weapon Unique's live trait state (pilot.traitStatus, entries carry the owning mountId) is a small mark right after that weapon's name:
// a lit/dim dot for ready/active traits, pips for traits that build up; passive traits (max 0, for example Hardened) show nothing in flight.
import {secondaryReadout} from './secondary-readout.mjs';
import {activeSecondaryWeapons} from '../../packages/sim/secondary-select.mjs';

/** Short HUD name: "White Star fusion pulse" -> "Fusion pulse", "Anvil Nuclear Missiles" -> "Anvil Nuclear", "Railgun rounds" -> "Railgun". */
export const hudName=name=>String(name??'').replace(/^White Star /,'').replace(/ launcher$/i,'').replace(/ (missiles|rounds)$/i,'').replace(/^./,c=>c.toUpperCase());

/** The mark for one traitStatus entry, or null for a passive trait (no pips, nothing to track). */
export function traitMark(entry){
  const max=Math.max(0,entry?.max??0);
  if(!max)return null;
  const filled=Math.min(max,entry.pips??0);
  const text=max>1?'●'.repeat(filled)+'○'.repeat(max-filled):'●';
  const state=max>1?filled+'/'+max:entry.active?'ready':'recharging';
  return {text,lit:!!entry.active,cue:!!entry.cue,cueTick:entry.cueTick,trait:entry.trait,title:(entry.name??entry.trait)+' · '+state};
}

const markSeg=mark=>({text:' '+mark.text,cls:'wp-mark'+(mark.lit?' lit':'')+(mark.cue?' cue':'')});

// A row is {segs:[{text,cls}],title}. `weapons` are the fitted weapons the name stands for (their mounts own the trait marks).
function weaponRow(name,weapons,marksByMount,{prefix,tail,count,nameCls}={}){
  const marks=[],seen=new Set();
  for(const weapon of weapons){
    const mark=marksByMount.get(weapon.mountId);
    if(mark&&!seen.has(mark.trait)){seen.add(mark.trait);marks.push(mark);}
  }
  const segs=[];
  if(prefix)segs.push({text:prefix+' ',cls:'wp-prefix'});
  segs.push({text:name+(count!==undefined?' ×'+count:''),cls:nameCls??'wp-name'});
  for(const mark of marks)segs.push(markSeg(mark));
  if(tail)segs.push({text:tail,cls:'wp-tail'});
  return {segs,title:[name,...marks.map(mark=>mark.title)].join('\n')};
}

const joinRows=(rows,sep=' / ')=>{
  const segs=[];
  rows.forEach((row,index)=>{if(index)segs.push({text:sep,cls:'wp-tail'});segs.push(...row.segs);});
  return {segs,title:rows.map(row=>row.title).join('\n')};
};
const emptyRow=(text='—',prefix)=>({segs:[...(prefix?[{text:prefix+' ',cls:'wp-prefix'}]:[]),{text,cls:'wp-tail'}],title:''});

/**
 * Everything the panel and the reticle labels show for the current fit and pilot.
 * `hint` is the lock/charge line ('' when none), always its own row. Returns rows for the panel (secondary first) and the two labels.
 */
export function weaponsHudModel(pilot,fit,{hint='',wing=''}={}){
  const view=secondaryReadout(pilot,fit);
  const marksByMount=new Map();
  for(const entry of pilot?.traitStatus??[]){
    const mark=traitMark(entry);
    if(mark&&entry.mountId)marksByMount.set(entry.mountId,mark);
  }
  const all=fit?.weaponGroups?.secondary??[];
  const activeWeapons=activeSecondaryWeapons(pilot,fit);
  const manualRows=(view.rows??[]).filter(row=>!row.pointDefense),autoRows=(view.rows??[]).filter(row=>row.pointDefense);
  // Secondary: the active type (same-type mounts fire together, so one row per ammunition group with the summed count).
  const labelRows=manualRows.map(row=>weaponRow(hudName(row.label),activeWeapons.filter(weapon=>row.ids?.has(weapon.id)),marksByMount,{count:row.count,nameCls:'wp-name sec'}));
  const secondaryRows=manualRows.map(row=>weaponRow((row.racks>1?row.racks+'× ':'')+hudName(row.label),activeWeapons.filter(weapon=>row.ids?.has(weapon.id)),marksByMount,{count:row.count,nameCls:'wp-name sec'}));
  const secondary=secondaryRows.length?joinRows(secondaryRows):emptyRow('No secondary');
  secondary.title=[view.title,...secondaryRows.map(row=>row.title.split('\n').slice(1).join('\n')).filter(Boolean)].join('\n'); // mount details first, then trait lines
  // Primaries: same-name guns collapse to "Name ×2".
  const groups=new Map();
  for(const weapon of fit?.weaponGroups?.primary??[]){
    if(weapon.pointDefense)continue;
    const group=groups.get(weapon.name)??{weapons:[]};
    group.weapons.push(weapon);groups.set(weapon.name,group);
  }
  const primaryRows=[...groups].map(([name,{weapons}])=>weaponRow(hudName(name),weapons,marksByMount,{count:weapons.length>1?weapons.length:undefined,nameCls:'wp-name pri'}));
  const primary=primaryRows.length?joinRows(primaryRows):emptyRow('No primary');
  // Automatic weapons: point defence.
  const autoWeapons=all.filter(weapon=>weapon.pointDefense);
  const autoParts=autoRows.map(row=>weaponRow(hudName(row.label),autoWeapons.filter(weapon=>secondaryManualMatch(weapon,row)),marksByMount,{count:row.count}));
  const auto=autoParts.length?joinRows(autoParts):emptyRow('none');
  const cycle=view.cycle?{index:view.cycle.active+'/'+view.cycle.types,next:hudName(view.cycle.next),title:'Next secondary: '+view.cycle.next+' (press .)'}:{index:'',next:'',title:''};
  const withPrefix=(row,prefix)=>({...row,segs:[{text:prefix+' ',cls:'wp-prefix'},...row.segs]});
  return {
    secondary:withPrefix(secondary,'Sec'),cycle,hint,
    primary:withPrefix(primary,'Pri'),auto:withPrefix(auto,'Auto'),wing,
    labels:{primary:primaryRows.length?joinRows(primaryRows):{segs:[],title:''},secondary:labelRows.length?joinRows(labelRows):{segs:[],title:''}},
  };
}
// A point-defence row stands for the point-defence weapons with its weapon ids.
const secondaryManualMatch=(weapon,row)=>row.ids?.has(weapon.id);

/** Writes a row into an element; rebuilds only when the content changed. */
export function renderRow(element,row){
  if(!element)return;
  const key=row.segs.map(seg=>seg.cls+'|'+seg.text).join('¦')+'#'+row.title;
  if(element.dataset.key===key)return;
  element.dataset.key=key;
  element.title=row.title||'';
  element.replaceChildren(...row.segs.map(seg=>{
    const span=document.createElement('span');
    span.className=seg.cls;span.textContent=seg.text;
    return span;
  }));
}
