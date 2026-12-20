import {ammunition} from '../../packages/sim/flight-content.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {activeSecondaryId,secondaryType,secondaryTypes} from '../../packages/sim/secondary-select.mjs';

const ammoLabels={sparrow:'Sparrow missiles',lightMissile:'Needle missiles',
  mediumMissile:'Pike missiles',heavyMissile:'Anvil Nuclear Missiles',pointDefenseRounds:'Cordon bursts'};
// The key that cycles the active secondary type (main.js sends {cycleSecondary:true}); documented in Settings.
// Letters, the digits (1-3 and 5-6 power, 4 and 7-0 dialogs, Shift+digits commands), Tab and Backquote are all taken in flight.
export const CYCLE_SECONDARY_KEY='Period';
export const CYCLE_SECONDARY_LABEL='.';

const rowText=row=>(row.count===undefined?row.label+' · '+row.status:row.count+' '+row.label)+(row.pointDefense?' · auto defense / primary fire at selected ship':'');

// One short line per weapon group for the HUD ("Fusion pulse · energy", "24 Cordon bursts · auto defense").
// The hull name prefix is dropped (the hull label already says it) and the long point-defense phrase becomes "auto defense".
const lineText=row=>(row.count===undefined?String(row.label).replace(/^White Star /,'').replace(/^./,c=>c.toUpperCase())+(row.pointDefense?'':' · '+row.status):row.count+' '+row.label)+(row.pointDefense?' · auto defense':'');

// Secondaries of one weapon type fire together; with several types fitted only the active one fires (the . key cycles).
// `types` is how many manual types are fitted, `active` the 1-based position of the live one, `next` the name of
// the type the key would pick, so the HUD can show a key hint only when there is something to cycle.
export function secondaryReadout(pilot,fit){
  const groups=new Map(),details=[];
  const types=secondaryTypes(fit),active=activeSecondaryId(pilot,fit);
  for(const weapon of fit.weaponGroups.secondary){
    if(weapon.ammo){
      const count=mountMagazine(pilot,fit,weapon);
      const family=/coilgun/i.test(weapon.name)?'Coilgun':/railgun/i.test(weapon.name)?'Railgun':weapon.name;
      const label=weapon.ammo==='sabot'?family+' rounds':ammoLabels[weapon.ammo]??ammunition[weapon.ammo]?.name??weapon.name;
      const key='ammo:'+weapon.ammo+':'+secondaryType(weapon)+':'+!!weapon.pointDefense,prior=groups.get(key);
      groups.set(key,{label,count:count+(prior?.count??0),racks:(prior?.racks??0)+1,pointDefense:weapon.pointDefense,ids:new Set([...(prior?.ids??[]),weapon.id]),kinds:new Set([...(prior?.kinds??[]),secondaryType(weapon)])});
      details.push(weapon.mountId+' · '+weapon.name+' · '+count+' '+(ammunition[weapon.ammo]?.name??weapon.ammo)+(weapon.pointDefense?' · automatic missile tracking, missiles take priority; hold primary with a ship selected to fire at it':'')+(secondaryType(weapon)===active&&types.length>1?' · ACTIVE':''));
    }else{
      const key='weapon:'+weapon.id,prior=groups.get(key);
      groups.set(key,{label:weapon.name,status:weapon.chargeSeconds?'charge / release':'energy',pointDefense:weapon.pointDefense,ids:new Set([...(prior?.ids??[]),weapon.id]),kinds:new Set([...(prior?.kinds??[]),secondaryType(weapon)])});
      details.push(weapon.mountId+' · '+weapon.name+' · capacitor powered'+(weapon.pointDefense?' · automatic missile tracking, missiles take priority; hold primary with a ship selected to fire at it':'')+(secondaryType(weapon)===active&&types.length>1?' · ACTIVE':''));
    }
  }
  let rows=[...groups.values()];
  // Different launchers may share ammunition but are selected independently.
  const duplicateLabels=new Set(rows.filter(row=>!row.pointDefense && rows.some(other=>other!==row && !other.pointDefense && other.label===row.label)).map(row=>row.label));
  for(const row of rows){
    if(!row.pointDefense && duplicateLabels.has(row.label)){
      const weapon=fit.weaponGroups.secondary.find(w=>row.ids.has(w.id));
      row.label=weapon.name+' ('+row.label+')';
    }
  }
  let cycle=null;
  if(types.length>1){
    const position=types.indexOf(active),nextId=types[(position+1)%types.length];
    // Match by weapon TYPE, not weapon id: a rolled Unique's id differs from its type (owner 2026-11-29: "No secondary" with railguns active).
    const nextRow=rows.find(row=>!row.pointDefense && row.kinds.has(nextId));
    rows=rows.filter(row=>row.pointDefense || row.kinds.has(active));
    const short=name=>String(name).replace(/^White Star /,'').replace(/ rounds$/,'').replace(/ (energy|pulse emitter|pulse)$/,'');
    cycle={types:types.length,active:position+1,next:short(nextRow?.label??nextId)};
  }
  const body=rows.map(rowText).join(' / ');
  const lines=rows.length?rows.map(lineText):['No secondary'];
  return {
    text:body||'No secondary',
    lines,
    title:details.join('\n')||'No secondary weapon fitted · fit one at an outfitter',
    cycle,
    rows,       // the live weapon groups after the cycle filter: {label,count?,status?,pointDefense,ids}
  };
}
