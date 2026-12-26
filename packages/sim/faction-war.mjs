// Faction wars: who fights whom by campaign year (content/systems/belligerents.json) and how hot each system is (the canon
// envelope war level, content/consequences/envelope.json). Babylon 5 (epsilon)
// stays neutral in this table. Story missions and local security incidents
// give their participants targets through their own encounter rules.
import belligerents from '../../content/systems/belligerents.json' with {type:'json'};
import {warIntensity} from './consequences.mjs';
import {neighbors,systemProfiles} from './galaxy-sortie.mjs';
import {opposingNavies} from './npc-pilots.mjs';

export const neutralSystems=new Set(belligerents.neutral);
export const belligerentRows=Object.freeze(belligerents.rows);
const capitalSystems=new Set(belligerents.capitals ?? []);
const borderFactors=belligerents.border?.factors ?? [1];

// ---------- borders ----------
// The border of a war is where the two cultures' space comes closest: the jump distance (BFS over galaxy-sortie `neighbors`) from a
// system to the nearest system of the opposing culture. The closest pair of systems sets the border distance D; rank 0 is distance D,
// rank 1 one jump further in, rank 2 and beyond is deep space. Clash frequency scales by `border.factors[rank]`.
const borderCache=new Map();
export function borderMap(cultureA,cultureB){
  const key=cultureA+'|'+cultureB;
  if(borderCache.has(key))return borderCache.get(key);
  const dist=new Map(),queue=[];
  for(const id of Object.keys(neighbors))if(systemProfiles[id]?.culture===cultureB){dist.set(id,0);queue.push(id);}
  for(let i=0;i<queue.length;i++)for(const next of neighbors[queue[i]] ?? [])if(!dist.has(next)){dist.set(next,dist.get(queue[i])+1);queue.push(next);}
  const mine=Object.keys(neighbors).filter(id=>systemProfiles[id]?.culture===cultureA && dist.has(id));
  const limit=Math.min(...mine.map(id=>dist.get(id)));
  const result=new Map(mine.map(id=>[id,{distance:dist.get(id),rank:dist.get(id)-limit}]));
  borderCache.set(key,result);
  return result;
}
// Where a system sits against the opposing side of a row: {distance, rank, factor}, or null when it belongs to neither side.
export function borderOf(systemId,row){
  const culture=systemProfiles[systemId]?.culture,other=row.a===culture?row.b[0]:row.b.includes(culture)?row.a:null;
  const info=other?borderMap(culture,other).get(systemId):null;
  return info?{...info,factor:borderFactors[Math.min(info.rank,borderFactors.length-1)]}:null;
}
// The border systems of a row (rank 0, both sides), for reports and tests.
export function borderSystems(row){
  return Object.keys(neighbors).map(id=>({id,border:borderOf(id,row)})).filter(entry=>entry.border && entry.border.rank===0).map(entry=>({id:entry.id,distance:entry.border.distance}));
}

const inWindow=(window,year,flags)=>year>=window.from && year<=window.to && (!window.flag || !!flags?.[window.flag]) && ![window.noFlag ?? []].flat().some(name=>flags?.[name]);// noFlag: one flag, or a list any of which closes the window
const sides=side=>Array.isArray(side)?side:[side];

// The rows in force in a campaign year with the given flags. `shadowWar` gates rows marked `needsShadowWar`.
// The result depends only on the year, the shadow-war switch and the few flags the row windows name, so it is built once per such
// combination (stampWorldWar asks for it for every world every tick). The cached rows are frozen and shared: callers only read them.
const windowFlags=[...new Set([
  'canon.narnFreed','canon.ancientsDeparted',
  ...belligerentRows.flatMap(row=>row.windows.flatMap(window=>[window.flag,window.noFlag].flat()).filter(Boolean)),
])];
const activeCache=new Map();
export function activeBelligerents(year,flags={},shadowWar=false){
  const key=year+'|'+(shadowWar?1:0)+'|'+windowFlags.map(name=>flags?.[name]?1:0).join('');
  let rows=activeCache.get(key);
  if(!rows){
    rows=Object.freeze(buildActiveBelligerents(year,flags,shadowWar).map(row=>Object.freeze(row)));
    activeCache.set(key,rows);
  }
  return rows;
}
function buildActiveBelligerents(year,flags,shadowWar){
  return belligerentRows.filter(row=>row.windows.some(window=>inWindow(window,year,flags)) &&
      (!row.needsShadowWar || shadowWar&&!flags?.['canon.ancientsDeparted']) &&
      (!row.id.startsWith('centauri-narn-') || row.kind==='skirmish' || !flags?.['canon.narnFreed']))
    .map(({id,a,b,kind,clashes=true,theaters=[],borderOnly=false,maxSide=0,intervalScale=1})=>({id,a,b:sides(b),kind,clashes,theaters,borderOnly,maxSide,intervalScale}));
}

export function warLevelOf(systemId,year,flags={}){
  try{return warIntensity({year,flags},systemId) ?? 0;}catch{return 0;}
}

export function atWar(rows,a,b){
  return rows.some(row=>row.a===a && row.b.includes(b) || row.a===b && row.b.includes(a));
}

// Whether two navies shoot at each other in this world. Worlds that a region has not stamped with `belligerents` (bare test worlds)
// keep the older fixed rule.
export function opposingFactions(world,a,b){
  if(!a || !b || a===b)return false;
  if(neutralSystems.has(world.systemId) && !world.storyClash)return false;
  if(!world.belligerents)return opposingNavies(world.systemId,a,b,world.shadowWar);
  // A border skirmish is hostility at the border (or a theater the row names) only; elsewhere the two navies pass each other.
  return atWar(world.belligerents.filter(row=>!row.borderOnly || world.borderRank===0 || row.theaters.includes(world.systemId)),a,b);
}

// The row that sets this system's border standing: the first active row that stages clashes and names its culture.
function borderRowFor(systemId,rows){
  for(const row of rows)if(row.clashes){const border=borderOf(systemId,row);if(border)return {row,border};}
  return null;
}

// Stamp a world with the campaign state the war rules read. Called by the region every tick. A border system (rank 0, or rank 1 for an
// open war; never a capital) of an active clash row is never quieter than level 1, even where the canon envelope has no war level,
// so the borderlands always see fighting.
// `clashTempo` multiplies how often clashes start (border factor, divided by the row's intervalScale).
export function stampWorldWar(world,year,flags,shadowWar){
  // Transient reference to the live graph, not a second copy in the save.
  world.encounterFlags=flags ?? {};
  const rows=activeBelligerents(year,world.storyClash&&flags?.['canon.earthLiberated']?
    {...flags,'canon.earthLiberated':false}:flags,shadowWar);
  const neutral=neutralSystems.has(world.systemId),found=neutral?null:borderRowFor(world.systemId,rows);
  const rank=found?found.border.rank:undefined,tempo=found?found.border.factor/(found.row.intervalScale || 1):1;
  const floor=found && !capitalSystems.has(world.systemId) && (rank===0 || rank===1 && !found.row.borderOnly)?1:0;
  const level=neutral?0:Math.max(warLevelOf(world.systemId,year,flags),floor);
  const key=rows.map(row=>row.id).join();
  if(!world.belligerents || world.campaignYear!==year || world.warLevel!==level || world.warKey!==key || world.borderRank!==rank || world.clashTempo!==tempo){
    world.belligerents=rows;world.campaignYear=year;world.warLevel=level;world.warKey=key;world.borderRank=rank;world.clashTempo=tempo;
  }
}

// Pairs that may stage a clash here: a row that stages clashes, a war level of 1 or more, not neutral, and the system belongs to
// one of the sides (or the row names it as a theater).
export function clashPairs(world){
  if(neutralSystems.has(world.systemId) && !world.storyClash)return [];
  if(!(world.warLevel>=1))return [];
  const culture=world.profile?.culture ?? systemProfiles[world.systemId]?.culture;
  // The capitals stay out of an open war's staged clashes (their patrols and the occupation rule cover them); a border-only row
  // clashes at the border and nowhere else.
  return (world.belligerents ?? []).filter(row=>row.clashes && (row.a===culture || row.b.includes(culture) || row.theaters.includes(world.systemId))
      && !(row.kind==='occupation' && !row.b.includes(culture))
      && !(row.kind==='war' && capitalSystems.has(world.systemId)) && !(row.borderOnly && world.borderRank!==0 && !row.theaters.includes(world.systemId)))
    .map(row=>({id:row.id,a:row.a,b:row.b[0],kind:row.kind,maxSide:row.maxSide}));
}
