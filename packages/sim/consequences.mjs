// Faction consequences, phase P0: registries, validators, canon-envelope clamp, derived reads and lazy containers.
// Contract: docs/reviews/faction-consequences-contract.md (ACCEPTED, Section 19 decisions override earlier open questions).
// Nothing here changes game state by itself; no effect types are active yet.
import envelopeData from '../../content/consequences/envelope.json' with {type:'json'};
import contactsData from '../../content/consequences/contacts.json' with {type:'json'};
import accessData from '../../content/consequences/access.json' with {type:'json'};
import commoditiesData from '../../content/systems/commodities.json' with {type:'json'};
import {contactPrograms} from './contact-confidence.mjs';

// Fixed faction order (Section 1.1): used for every tie-break so normalisation is deterministic.
export const influenceFactions=Object.freeze(['earth','centauri','narn','minbari','drazi','civilian','ranger']);
export const patrons=Object.freeze(['shadow','vorlon']);
export const envelopeYears=Object.freeze([2258,2259,2260,2261,2262]);
// E10 (mission design plan): missions no longer write influence, lean, war or relief. The world reads below come from the canon
// envelope by year and flags only. Personal effect types are staged on the run member and applied at settlement.
export const personalConsequenceEffects=Object.freeze(['contact','psiHeat','access']);

const isInt=value=>Number.isInteger(value);
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
const band=value=>Array.isArray(value)&&value.length===2&&isInt(value[0])&&isInt(value[1])&&value[0]<=value[1]&&value[0]>=0&&value[1]<=100;

// ---------- validators ----------
function validateRow(row,where,env,problems){
  const bad=message=>problems.push(where+': '+message);
  if(!row||typeof row!=='object')return bad('row missing');
  if(!Array.isArray(row.controller)||!row.controller.length||row.controller.some(c=>typeof c!=='string'||!c))bad('controller must be a non-empty list of strings');
  let base=0,lo=0,hi=0;
  for(const faction of influenceFactions){
    const b=row.baseline?.[faction],range=row.influence?.[faction];
    if(!isInt(b)||b<0||b>100){bad('baseline.'+faction+' must be an integer 0..100');continue;}
    if(!band(range)){bad('influence.'+faction+' must be an integer [lo,hi] within 0..100');continue;}
    if(b<range[0]||b>range[1])bad('baseline.'+faction+' '+b+' outside band ['+range+']');
    base+=b;lo+=range[0];hi+=range[1];
  }
  for(const key of Object.keys(row.influence??{}))if(!influenceFactions.includes(key))bad('unknown influence faction '+key);
  if(base!==100)bad('baseline influence sums to '+base+', not 100');
  if(lo>100)bad('influence lo sums to '+lo+' (max 100)');
  if(hi<100)bad('influence hi sums to '+hi+' (min 100)');
  if(!Array.isArray(row.war)||row.war.length!==2||!isInt(row.war[0])||!isInt(row.war[1])||row.war[0]<0||row.war[1]>3||row.war[0]>row.war[1])bad('war must be an integer [lo,hi] within 0..3');
  if(typeof row.psiPresence!=='number'||row.psiPresence<0||row.psiPresence>1)bad('psiPresence must be 0..1');
  if(row.psiConfidence!=='low'||typeof row.psiCite!=='string'||!row.psiCite)bad("psiConfidence 'low' and a psiCite are required");
  if(row.confidence!==undefined&&row.confidence!=='low')bad("confidence may only be 'low'");
  if(row.leanWiden!==undefined&&(!isInt(row.leanWiden)||row.leanWiden<0||row.leanWiden>50))bad('leanWiden must be an integer 0..50');
  const table=env.leanTable?.[row.leanFaction];
  if(!table)bad('unknown leanFaction '+row.leanFaction);
}
function validateLean(env,problems){
  for(const [faction,entry] of Object.entries(env.leanTable??{})){
    for(const year of env.years){
      const cell=entry.years?.[year];
      if(!cell){problems.push('leanTable.'+faction+': missing year '+year);continue;}
      for(const patron of patrons)if(!band(cell[patron]))problems.push('leanTable.'+faction+'.'+year+'.'+patron+' must be an integer [lo,hi]');
      if(band(cell.shadow)&&band(cell.vorlon)&&cell.shadow[0]+cell.vorlon[0]>100)problems.push('leanTable.'+faction+'.'+year+': shadow.lo + vorlon.lo exceeds 100');
    }
    if(typeof entry.cite!=='string'||!entry.cite)problems.push('leanTable.'+faction+': cite required');
  }
}
function validateEntry(entry,where,env,problems,flagsSeen){
  if(typeof entry.cite!=='string'||!entry.cite)problems.push(where+': cite required');
  for(const year of env.years)validateRow(entry.rows?.[year],where+' '+year,env,problems);
  for(const year of Object.keys(entry.rows??{}))if(!env.years.includes(Number(year)))problems.push(where+': row year '+year+' outside coverage');
  for(const [i,milestone] of (entry.milestones??[]).entries()){
    const flag=milestone.when?.flag;
    if(!env.flags.includes(flag))problems.push(where+': milestone '+i+' uses unregistered flag '+flag);
    else flagsSeen.add(flag);
    for(const [year,row] of Object.entries(milestone.rows??{})){
      if(!env.years.includes(Number(year)))problems.push(where+' '+flag+': row year '+year+' outside coverage');
      validateRow(row,where+' '+flag+' '+year,env,problems);
    }
    if(!Object.keys(milestone.rows??{}).length)problems.push(where+': milestone '+flag+' has no rows');
  }
}
// options.systemIds: every system id that must resolve to a row (explicit, region default or excluded).
export function validateEnvelope(env,options={}){
  const problems=[];
  if(!env||env.version!==1)problems.push('envelope version must be 1');
  if(!env||typeof env!=='object')throw Error('Invalid consequence envelope: not an object');
  if(JSON.stringify(env.years)!==JSON.stringify(envelopeYears))problems.push('years must be exactly 2258..2262');
  if(JSON.stringify(env.factions)!==JSON.stringify(influenceFactions))problems.push('factions must match the fixed faction order');
  for(const year of envelopeYears)if(!(env.darkBase?.[year]>0))problems.push('darkBase missing or non-positive for '+year);
  if(!Array.isArray(env.flags)||new Set(env.flags).size!==env.flags.length)problems.push('flags must be a unique list');
  validateLean(env,problems);
  const flagsSeen=new Set();
  for(const [id,entry] of Object.entries(env.systems??{}))validateEntry(entry,'system '+id,env,problems,flagsSeen);
  for(const [id,entry] of Object.entries(env.regions??{}))validateEntry(entry,'region '+id,env,problems,flagsSeen);
  for(const [id,regionId] of Object.entries(env.regionOf??{})){
    if(!env.regions?.[regionId])problems.push('regionOf.'+id+' names unknown region '+regionId);
    if(env.systems?.[id])problems.push('regionOf.'+id+' duplicates an explicit system row');
  }
  for(const [id,reason] of Object.entries(env.excluded??{})){
    if(typeof reason!=='string'||!reason)problems.push('excluded.'+id+' needs a reason');
    if(env.systems?.[id]||env.regionOf?.[id])problems.push('excluded.'+id+' also has a row');
  }
  for(const flag of env.flags??[])if(!flagsSeen.has(flag))problems.push('registered flag '+flag+' is used by no milestone row');
  for(const id of options.systemIds??[])if(!env.systems?.[id]&&!env.regionOf?.[id]&&!env.excluded?.[id])problems.push('system '+id+' has no row, region default or exclusion');
  if(problems.length)throw Error('Invalid consequence envelope:\n - '+problems.join('\n - '));
  return env;
}
export function validateContacts(data){
  const problems=[],ids=new Set();
  if(data?.version!==1||!Array.isArray(data.contacts))throw Error('Invalid contacts registry: version 1 and a contacts list are required');
  for(const [i,c] of data.contacts.entries()){
    const w='contact '+(c?.id??i);
    if(!c||typeof c.id!=='string'||!/^[a-z][a-z0-9_]{1,47}$/.test(c.id))problems.push(w+': bad id');
    else if(ids.has(c.id))problems.push(w+': duplicate id');else ids.add(c.id);
    if(typeof c?.name!=='string'||!c.name)problems.push(w+': name required');
    if(!['original','canon'].includes(c?.kind))problems.push(w+': kind must be original or canon');
    if(typeof c?.home?.systemId!=='string'||typeof c?.home?.portId!=='string')problems.push(w+': home.systemId and home.portId required');
    const a=c?.availability;
    if(!a||!isInt(a.fromYear)||!isInt(a.toYear)||a.fromYear<2258||a.toYear>2262||a.fromYear>a.toYear)problems.push(w+': availability must be fromYear<=toYear within 2258..2262');
    if(c?.tags!==undefined&&!Array.isArray(c.tags))problems.push(w+': tags must be a list');
    if(c?.kind==='canon'&&(typeof c.cite!=='string'||!c.cite))problems.push(w+': canon contacts need a cite for their availability');
    if(c?.zone!==undefined){
      const zones=accessData.stations?.find(s=>s.stationId===c?.home?.systemId)?.zones;
      if(typeof c.zone!=='string'||!c.zone)problems.push(w+': zone must be a non-empty string');
      else if(zones&&!zones.some(z=>z.id===c.zone))problems.push(w+': zone '+c.zone+' is not a zone of station '+c.home.systemId);
    }
  }
  if(data.contacts.length>64)problems.push('more than 64 contacts');
  if(problems.length)throw Error('Invalid contacts registry:\n - '+problems.join('\n - '));
  return data;
}
// P3: what a zone can offer. A pilot's earning route is trade or missions; repair is the repair berth.
export const accessServiceIds=Object.freeze(['trade','repair','outfitter','shipyard','missions','bar','blackMarket']);
export const maxZonesPerStation=8;
// options.flags / options.goods exist so a test can validate a fixture registry against known canon flags and goods.
export function validateAccess(data,options={}){
  const problems=[],stations=new Set(),flags=options.flags??envelopeData.flags,goods=options.goods??Object.keys(commoditiesData.goods);
  if(data?.version!==1||!Array.isArray(data.stations))throw Error('Invalid access registry: version 1 and a stations list are required');
  for(const station of data.stations){
    const w='station '+station?.stationId;
    if(typeof station?.stationId!=='string'||!station.stationId){problems.push('station without stationId');continue;}
    if(stations.has(station.stationId))problems.push(w+': duplicate station');stations.add(station.stationId);
    if(typeof station.portId!=='string'||!station.portId)problems.push(w+': portId required');
    if(typeof station.label!=='string'||!station.label)problems.push(w+': label required');
    const zones=station.zones??[],ids=new Set(zones.map(z=>z.id));
    if(!zones.length)problems.push(w+': no zones');
    if(zones.length>maxZonesPerStation)problems.push(w+': more than '+maxZonesPerStation+' zones');
    if(ids.size!==zones.length)problems.push(w+': duplicate zone id');
    if(zones.filter(z=>z.default).length!==1)problems.push(w+': exactly one default zone is required');
    for(const zone of zones){
      if(typeof zone.id!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(zone.id)||typeof zone.label!=='string'||!zone.label)problems.push(w+': zone needs a plain id and a label');
      if(!Array.isArray(zone.requires)||zone.requires.some(r=>!ids.has(r)||r===zone.id))problems.push(w+' zone '+zone.id+': requires must name other zones of the station');
      if(zone.default&&zone.requires?.length)problems.push(w+' zone '+zone.id+': the default zone cannot have prerequisites');
      if(!Array.isArray(zone.services)||new Set(zone.services).size!==zone.services.length||zone.services.some(s=>!accessServiceIds.includes(s)))problems.push(w+' zone '+zone.id+': services must be a unique list from '+accessServiceIds.join(', '));
      if(zone.clearance!==undefined&&typeof zone.clearance!=='boolean')problems.push(w+' zone '+zone.id+': clearance must be a boolean');
      if(zone.closedFrom!==undefined){
        if(!zone.closedFrom||typeof zone.closedFrom!=='object'||!flags.includes(zone.closedFrom.flag)||zone.closedFrom.reason!==undefined&&(typeof zone.closedFrom.reason!=='string'||!zone.closedFrom.reason))problems.push(w+' zone '+zone.id+': closedFrom needs a registered canon flag and an optional reason');
      }
      if(zone.openedBy!==undefined&&(typeof zone.openedBy!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(zone.openedBy)||zone.default))problems.push(w+' zone '+zone.id+': openedBy must name a mission, and the default zone needs none');
      if(zone.goods!==undefined){
        if(!zone.goods||typeof zone.goods!=='object'||Array.isArray(zone.goods))problems.push(w+' zone '+zone.id+': goods must be a map');
        else for(const [id,quote] of Object.entries(zone.goods)){
          if(!goods.includes(id))problems.push(w+' zone '+zone.id+': unknown commodity '+id);
          if(!Array.isArray(quote)||quote.length!==3||!quote.every(n=>isInt(n)&&n>0)||quote[1]>=quote[0])problems.push(w+' zone '+zone.id+': goods '+id+' needs integer [buy,sell,stock], sell below buy');
        }
      }
      if(zone.outfits!==undefined&&(!Array.isArray(zone.outfits)||new Set(zone.outfits).size!==zone.outfits.length||zone.outfits.some(o=>typeof o!=='string'||!o)))problems.push(w+' zone '+zone.id+': outfits must be a unique list of outfit ids');
    }
    // Section 8 safety: every pilot, with no grant at all and under every loss trigger, still reaches the default zone,
    // so that zone must stay open and must itself offer repair and an earning route.
    const home=zones.find(z=>z.default);
    if(home){
      if(home.closedFrom||home.clearance)problems.push(w+': the default zone cannot be closed by a flag, warrant or clearance rule');
      if(home.goods||home.outfits)problems.push(w+': the default zone cannot carry zone-only goods or outfits (they would apply to everyone)');
      const offers=Array.isArray(home.services)?home.services:[];
      if(!offers.includes('repair'))problems.push(w+': the default zone must offer a repair berth (Section 8 safety)');
      if(!offers.includes('trade')&&!offers.includes('missions'))problems.push(w+': the default zone must offer an earning route, trade or missions (Section 8 safety)');
    }
    const seen=new Map();
    const visit=(id,path)=>{if(seen.get(id)==='done')return;if(path.includes(id)){problems.push(w+': prerequisite cycle at '+id);return;}for(const r of zones.find(z=>z.id===id)?.requires??[])visit(r,[...path,id]);seen.set(id,'done');};
    for(const zone of zones)visit(zone.id,[]);
  }
  if(problems.length)throw Error('Invalid access registry:\n - '+problems.join('\n - '));
  return data;
}
// Validated once at load: a bad registry fails module import rather than a mid-play read.
export const envelope=validateEnvelope(envelopeData);
export const contacts=validateContacts(contactsData);
export const accessRegistry=validateAccess(accessData);

// ---------- row selection and clamp ----------
export function envelopeRow(systemId,year,flags={},env=envelope){
  if(env.excluded?.[systemId])return null;
  const entry=env.systems?.[systemId]??env.regions?.[env.regionOf?.[systemId]];
  if(!entry)throw Error('No consequence envelope row for system '+systemId);
  const y=clamp(isInt(year)?year:2258,env.years[0],env.years.at(-1));
  let row=entry.rows[y],milestone=null;
  // Later milestones in list order win over earlier ones; a milestone with no row for this year is skipped.
  for(const m of entry.milestones??[])if(flags?.[m.when.flag]&&m.rows[y]){row=m.rows[y];milestone=m.when.flag;}
  return {row,year:y,milestone,entry};
}
function leanBand(row,year,patron,env){
  const base=env.leanTable[row.leanFaction].years[year][patron],w=row.leanWiden??0;
  return [Math.max(0,base[0]-w),Math.min(100,base[1]+w)];
}
const mid=range=>Math.floor((range[0]+range[1])/2);
export function envelopeBaseline(field,systemId,year,flags={},env=envelope){
  const found=envelopeRow(systemId,year,flags,env);if(!found)return null;
  const {row,year:y}=found;
  if(field==='influence')return {...row.baseline};
  if(field==='lean')return {shadow:mid(leanBand(row,y,'shadow',env)),vorlon:mid(leanBand(row,y,'vorlon',env))};
  if(field==='war')return mid(row.war);
  throw Error('Unknown consequence field '+field);
}
export function influenceBands(systemId,year,flags={},env=envelope){
  const found=envelopeRow(systemId,year,flags,env);return found?structuredClone(found.row.influence):null;
}

// Section 1.1: clamp each faction, then spread the residual over unlocked factions in proportion to baseline,
// largest-remainder rounding, ties broken by fixed faction order. Integer and deterministic.
export function normaliseInfluence(raw,bands,baseline){
  const value={};
  for(const f of influenceFactions)value[f]=clamp(Math.round(Number(raw?.[f])||0),bands[f][0],bands[f][1]);
  for(let guard=0;guard<64;guard++){
    const total=influenceFactions.reduce((sum,f)=>sum+value[f],0),residual=100-total;
    if(!residual)break;
    const up=residual>0;
    const open=influenceFactions.filter(f=>bands[f][0]<bands[f][1]&&(up?value[f]<bands[f][1]:value[f]>bands[f][0]));
    if(!open.length)break;
    let weights=open.map(f=>baseline[f]);
    if(!weights.some(w=>w>0))weights=open.map(()=>1);
    const sum=weights.reduce((a,b)=>a+b,0),amount=Math.abs(residual);
    const share=open.map((f,i)=>{const ideal=amount*weights[i]/sum;return {f,i,whole:Math.floor(ideal),rem:ideal-Math.floor(ideal),cap:up?bands[f][1]-value[f]:value[f]-bands[f][0]};});
    let left=amount;
    for(const s of share){s.give=Math.min(s.whole,s.cap);left-=s.give;}
    const order=[...share].sort((a,b)=>b.rem-a.rem||a.i-b.i);
    for(const s of order){if(left<=0)break;if(s.give<s.cap){s.give++;left--;}}
    for(const s of share)value[s.f]+=up?s.give:-s.give;
  }
  return value;
}
// Returns {value, clipped}. raw = baseline + stored delta, already summed by the caller (influence/lean: maps, war: integer).
export function clampWithReport(field,systemId,year,flags,raw,env=envelope){
  const found=envelopeRow(systemId,year,flags,env);if(!found)return null;
  const {row,year:y}=found;
  if(field==='influence'){
    const bands=row.influence,value=normaliseInfluence(raw,bands,row.baseline);
    const clipped=influenceFactions.some(f=>Math.round(Number(raw?.[f])||0)!==clamp(Math.round(Number(raw?.[f])||0),bands[f][0],bands[f][1]));
    return {value,clipped};
  }
  if(field==='lean'){
    const sb=leanBand(row,y,'shadow',env),vb=leanBand(row,y,'vorlon',env);
    const rs=Math.round(Number(raw?.shadow)||0),rv=Math.round(Number(raw?.vorlon)||0);
    let shadow=clamp(rs,sb[0],sb[1]),vorlon=clamp(rv,vb[0],vb[1]);
    if(shadow+vorlon>100)vorlon=Math.max(vb[0],100-shadow);
    return {value:{shadow,vorlon},clipped:shadow!==rs||vorlon!==rv};
  }
  if(field==='war'){
    const r=Math.round(Number(raw)||0),value=clamp(r,row.war[0],row.war[1]);
    return {value,clipped:value!==r};
  }
  throw Error('Unknown consequence field '+field);
}
export function clampToEnvelope(field,systemId,year,flags,raw,env=envelope){
  return clampWithReport(field,systemId,year,flags,raw,env)?.value??null;
}

// ---------- lazy containers ----------
// E10: the world keeps no per-system consequence state any more (no influence, lean, war or relief deltas, budgets or ledger).
export function emptyAccountConsequences(){return {version:1,contacts:{},access:{},psi:{heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null}};}
// Section 12: creates the structure on first write; fills missing members of older partial records.
export function accountConsequences(account){
  const record=account.consequences??=emptyAccountConsequences(),fresh=emptyAccountConsequences();
  for(const key of Object.keys(fresh))record[key]??=fresh[key];
  return record;
}
export function peekAccountConsequences(account){return account?.consequences??emptyAccountConsequences();}

// ---------- derived reads (pure functions of the envelope, graph.year and graph.flags) ----------
function readContext(graph,options){return {year:options.year??graph?.year??2258,flags:options.flags??graph?.flags??{},env:options.env??envelope};}
export function effectiveInfluence(graph,systemId,options={}){
  const {year,flags,env}=readContext(graph,options),base=envelopeBaseline('influence',systemId,year,flags,env);
  return base?clampToEnvelope('influence',systemId,year,flags,base,env):null;
}
export function effectiveLean(graph,systemId,options={}){
  const {year,flags,env}=readContext(graph,options),base=envelopeBaseline('lean',systemId,year,flags,env);
  return base?clampToEnvelope('lean',systemId,year,flags,base,env):null;
}
export function warIntensity(graph,systemId,options={}){
  const {year,flags,env}=readContext(graph,options),base=envelopeBaseline('war',systemId,year,flags,env);
  return base===null?null:clampToEnvelope('war',systemId,year,flags,base,env);
}
export function darkBase(year,env=envelope){return env.darkBase[clamp(year,env.years[0],env.years.at(-1))];}
export function psiPresence(systemId,year,flags={},env=envelope){return envelopeRow(systemId,year,flags,env)?.row.psiPresence??null;}

// ---------- influence read for the star chart ----------
// Replication shape for the client chart: top three shares and the controller set, from the canon envelope. Never lean.
export function influenceView(graph,systemId){
  const shares=effectiveInfluence(graph,systemId);if(!shares)return null;
  const found=envelopeRow(systemId,graph?.year??2258,graph?.flags??{});
  const top=influenceFactions.map((f,i)=>({faction:f,share:shares[f],i})).sort((a,b)=>b.share-a.share||a.i-b.i).slice(0,3).map(({faction,share})=>({faction,share}));
  return {top,controller:[...found.row.controller]};
}

// ---------- P2: contacts who remember you (Section 5) ----------
export const contactLimits=Object.freeze({contacts:64,flags:16,keyLength:48,trust:[-100,100],debt:[-50,50],effectTrust:[-20,20],effectDebt:[-20,20],flagInt:1000000});
const contactIndex=new Map(contacts.contacts.map(c=>[c.id,c]));
export const contactById=id=>(typeof id==='string'&&contactIndex.get(id))||null;
export function contactAvailable(id,year){const c=contactById(id);return !!c&&isInt(year)&&year>=c.availability.fromYear&&year<=c.availability.toYear;}
// True when the contact exists at any time in [minYear,maxYear] (used to validate a mission's era).
export function contactAvailableDuring(id,minYear,maxYear){const c=contactById(id);return !!c&&c.availability.fromYear<=maxYear&&c.availability.toYear>=minYear;}
const unsafeKeys=new Set(['__proto__','constructor','prototype']);
export const validContactFlagKey=key=>typeof key==='string'&&/^[A-Za-z0-9_.:-]+$/.test(key)&&key.length<=contactLimits.keyLength&&!unsafeKeys.has(key);
const validFlagValue=value=>typeof value==='boolean'||isInt(value)&&Math.abs(value)<=contactLimits.flagInt;
// Trust bands (text only on the client): hostile <= -40, wary -39..-10, neutral -9..9, friendly 10..39, trusted >= 40.
export function trustBand(trust){const t=Number(trust)||0;return t<=-40?'hostile':t<=-10?'wary':t<40?(t<10?'neutral':'friendly'):'trusted';}
// Returns a problem string or null. Used by the definition validator.
export function contactEffectProblem(effect){
  if(!contactById(effect.contactId))return 'unknown contact '+effect.contactId;
  const {trust,debt,flag,value,scope,confidence}=effect;
  if(confidence!==undefined&&(!Object.hasOwn(contactPrograms,effect.contactId)||![24,-24,-40].includes(confidence)))return 'contact confidence needs a supported contact and a signed milestone weight';
  if(trust!==undefined&&(!isInt(trust)||trust<contactLimits.effectTrust[0]||trust>contactLimits.effectTrust[1]))return 'contact trust must be an integer -20..20';
  if(debt!==undefined&&(!isInt(debt)||debt<contactLimits.effectDebt[0]||debt>contactLimits.effectDebt[1]))return 'contact debt must be an integer -20..20';
  if(scope!==undefined&&!['actor','crew'].includes(scope))return 'contact scope must be actor or crew';
  if(flag!==undefined&&!validContactFlagKey(flag))return 'invalid contact flag key (1-48 characters of letters, digits, _ . : -)';
  if(flag!==undefined&&!validFlagValue(value))return 'contact flag value must be a boolean or an integer';
  if(flag===undefined&&value!==undefined)return 'contact value needs a flag key';
  if(effect.remember!==undefined&&!rememberMarks.includes(effect.remember))return "contact remember must be '+' or '-'";
  if(!trust&&!debt&&flag===undefined&&effect.remember===undefined&&confidence===undefined)return 'contact effect needs a remember, trust, debt or flag change';
  return null;
}
// E9: a contact "remembers" the pilot with a + or - mark. Old numeric trust effects map to a mark by sign (until P4 removes them).
export const rememberMarks=Object.freeze(['+','-']);
export const rememberOf=effect=>rememberMarks.includes(effect?.remember)?effect.remember:isInt(effect?.confidence)&&effect.confidence!==0?(effect.confidence>0?'+':'-'):isInt(effect?.trust)&&effect.trust!==0?(effect.trust>0?'+':'-'):undefined;
// The marks a staged consequence list will write: one per contact, the last one wins. [{contactId,name,remember}]
export function rememberRows(changes){
  const marks=new Map();
  for(const change of changes??[]){const mark=rememberOf(change);if(mark&&contactById(change?.contactId))marks.set(change.contactId,mark);}
  return [...marks].map(([contactId,remember])=>({contactId,name:contactById(contactId).name,remember}));
}
export function testRememberPredicate(spec,personal){return personal?.contacts?.[spec.id]?.remembers===spec.remember;}
// Personal effects stage on the run member beside member.reputation and apply at terminal settlement.
// A contact outside its availability years at staging time is skipped (the record is never created for someone who is not there).
export function stageContactEffect(members,effect,actorKey,year){
  if(!contactAvailable(effect.contactId,year))return 0;
  const targets=effect.scope==='crew'?members:members.filter(member=>member.id===actorKey);
  if(!targets.length)throw Error('Mission contact audience is unavailable.');
  const row={contactId:effect.contactId,year};
  for(const field of ['trust','debt','flag','value','remember','confidence'])if(effect[field]!==undefined)row[field]=effect[field];
  for(const member of targets)(member.consequences??=[]).push({...row});
  return targets.length;
}
// Settlement. Never throws on a bound: a full book or flag list drops the change rather than failing the payout.
export function applyContactChanges(account,changes,{runId=''}={}){
  for(const change of changes??[]){
    if(!contactById(change?.contactId))continue;
    const book=accountConsequences(account).contacts;
    let record=book[change.contactId];
    if(!record){
      if(Object.keys(book).length>=contactLimits.contacts)continue;
      record=book[change.contactId]={trust:0,debt:0,flags:{},seenYear:change.year??0,lastRun:runId};
    }
    record.trust=clamp(isInt(record.trust)?record.trust:0,...contactLimits.trust);record.debt=clamp(isInt(record.debt)?record.debt:0,...contactLimits.debt);
    if(!record.flags||typeof record.flags!=='object'||Array.isArray(record.flags))record.flags={};
    if(isInt(change.trust))record.trust=clamp(record.trust+change.trust,...contactLimits.trust);
    if(isInt(change.debt))record.debt=clamp(record.debt+change.debt,...contactLimits.debt);
    if(change.flag!==undefined&&validContactFlagKey(change.flag)&&validFlagValue(change.value)&&(Object.hasOwn(record.flags,change.flag)||Object.keys(record.flags).length<contactLimits.flags))record.flags[change.flag]=change.value;
    const mark=rememberOf(change);if(mark)record.remembers=mark;
    record.seenYear=change.year??record.seenYear;record.lastRun=runId;
  }
}
// Predicate value reads. `personal` is a run.personal snapshot or an account consequences record; absent means neutral.
export function testContactPredicate(kind,spec,personal){
  const record=personal?.contacts?.[spec.id];
  if(kind==='contactFlag'){const value=record?.flags&&Object.hasOwn(record.flags,spec.key)?record.flags[spec.key]:false;return value===spec.equals;}
  const value=Number(record?.[kind==='contactTrust'?'trust':'debt'])||0;
  return (spec.min===undefined||value>=spec.min)&&(spec.max===undefined||value<=spec.max);
}
export function contactRequirementText(kind,spec){
  const name=contactById(spec.id)?.name??spec.id;
  if(kind==='contactFlag')return 'Needs a past arrangement with '+name+'.';
  const range=spec.min!==undefined&&spec.max!==undefined?'between '+spec.min+' and '+spec.max:spec.min!==undefined?'of '+spec.min+' or more':'of '+spec.max+' or less';
  return 'Needs '+name+' '+(kind==='contactTrust'?'trust':'debt balance')+' '+range+(kind==='contactDebt'?' (positive: they owe you).':'.');
}
// Replication: the pilot's own met contacts only. No numeric trust, no flags, no run ids.
// Shape: {unresolved:n, list:[{id,name,band,debt:-1|0|1,home:{systemId,portId,label},available}]}
// P3: a contact that stands in a zone carries {zone:{id,label,usable,reason?}}; the client says "Reachable only from <zone>" when not usable.
// Progress hint (owner-only wording, never the stored trust): bands are wide (Neutral is -9 to 9) while offer gates sit at 3 or 4,
// so the list says how far the next gate is, or just "warming" or "cooling" when no offer is gated higher.
// `gates` maps contact id to the ascending trust minimums that mission definitions ask of it (see contactTrustGates).
export function trustHint(trust,gates=[]){
  const t=Number(trust)||0,next=gates.find(min=>min>t);
  if(next!==undefined&&t>=0&&next-t<=10)return (next-t)+' to go for their next request';
  return t>0&&t<10?'warming':t<0&&t>-10?'cooling':'';
}
// Walk definitions for {contactTrust:{id,min}} anywhere (requirements, choice gates, branches). Cached per array.
const gatesCache=new WeakMap();
export function contactTrustGates(definitions){
  if(!Array.isArray(definitions))return new Map();
  const cached=gatesCache.get(definitions);if(cached)return cached;
  const found=new Map();
  const walk=value=>{
    if(!value||typeof value!=='object')return;
    if(Array.isArray(value)){for(const item of value)walk(item);return;}
    const spec=value.contactTrust;
    if(spec&&typeof spec==='object'&&typeof spec.id==='string'&&Number.isInteger(spec.min)){(found.get(spec.id)??found.set(spec.id,new Set()).get(spec.id)).add(spec.min);}
    for(const [key,child] of Object.entries(value))if(key!=='effects'&&key!=='enter')walk(child);
  };
  for(const definition of definitions)walk([definition?.requirements,definition?.nodes]);
  const sorted=new Map([...found].map(([id,set])=>[id,[...set].sort((a,b)=>a-b)]));
  gatesCache.set(definitions,sorted);return sorted;
}
export function pilotContactsView(account,year,homeLabel=()=>null,graph=null,gates=null){
  const book=peekAccountConsequences(account).contacts??{},list=[];
  for(const def of contacts.contacts){
    const record=book[def.id];if(!record)continue;
    const debt=Math.sign(Number(record.debt)||0),hint=trustHint(record.trust,gates?.get(def.id));
    const row={id:def.id,name:def.name,band:trustBand(record.trust),...(hint&&{hint}),debt,home:{systemId:def.home.systemId,portId:def.home.portId,label:homeLabel(def.home)??def.home.systemId},available:contactAvailable(def.id,year)};
    if(def.zone){
      const status=accessZoneStatus(peekAccountConsequences(account),def.home.systemId,def.zone,accountAccessContext(account,graph??{year},def.home.systemId));
      if(status)row.zone={id:def.zone,label:accessZoneById(def.home.systemId,def.zone).label,usable:status.state==='granted',...(status.state==='closed'&&{reason:status.reason})};
    }
    list.push(row);
  }
  return {unresolved:list.filter(row=>row.debt!==0).length,list};
}

// ---------- P3: station access zones (Section 8) ----------
// Personal state: account.consequences.access = {[stationId]:[zoneId,...]} holds granted NON-default zones only.
// The default zone is always held. A grant also grants the prerequisites it needs (decision: cascade, because whether a
// prerequisite is already held cannot be known when a definition is validated). A revoke also revokes dependents.
// A zone's openedBy names a mission: once the world has resolved it, however it ended, every pilot holds the zone (read at use, never stored).
// Closing (closedFrom flag, warrant, Psi Corps pursuit) is read at use and never deletes a grant.
const stationIndex=new Map(accessRegistry.stations.map(s=>[s.stationId,s]));
const stationByPort=new Map(accessRegistry.stations.map(s=>[s.portId,s]));
export const accessStationById=id=>(typeof id==='string'&&stationIndex.get(id))||null;
export const accessStationAtPort=portId=>(typeof portId==='string'&&stationByPort.get(portId))||null;
const zoneOf=(station,id)=>(station&&station.zones.find(z=>z.id===id))||null;
export const accessZoneById=(stationId,zoneId)=>zoneOf(accessStationById(stationId),zoneId);
// Contract Section 7 tiers: 0-19, 20-39, 40-59, 60-79, 80-100.
export const psiTierOfHeat=heat=>{const h=Number(heat)||0;return h>=80?4:h>=60?3:h>=40?2:h>=20?1:0;};
// Hook for P6. Tier 3 or more at an Earth-held station suspends the zones that require clearance.
// P6 only has to keep psi.heat current; accessContext derives psiTier from it. Pure, never throws.
export function psiClearanceClosed(stationId,{year=2258,flags={},psiTier=0}={}){
  if(psiTier<3)return false;
  try{return !!envelopeRow(stationId,year,flags)?.row.controller.includes('earth');}catch{return false;}
}
// ctx = {year, flags, resolved, localHeat, psiTier}; graph is anything with year, flags and resolved (the mission graph or a run's state).
export function accessContext(personal,graph,stationId,localHeat=0){
  return {year:graph?.year??2258,flags:graph?.flags??{},resolved:graph?.resolved??[],localHeat:Number(localHeat)||0,psiTier:psiTierOfHeat(personal?.psi?.heat),stationId};
}
export const accountAccessContext=(account,graph,stationId)=>accessContext(peekAccountConsequences(account),graph,stationId,account?.localHeat?.[stationId]);
function heldZones(personal,station,resolved=[]){
  const held=new Set(station.zones.filter(z=>z.default||z.openedBy&&resolved.includes(z.openedBy)).map(z=>z.id)),stored=personal?.access?.[station.stationId];
  if(Array.isArray(stored))for(const id of stored)if(zoneOf(station,id))held.add(id);
  return held;
}
function zoneClosedReason(station,zone,ctx){
  if(zone.closedFrom&&ctx.flags?.[zone.closedFrom.flag])return zone.closedFrom.reason??'closed by events beyond your reach';
  if(zone.clearance&&(Number(ctx.localHeat)||0)>=2)return 'local warrant';
  if(zone.clearance&&psiClearanceClosed(station.stationId,ctx))return 'Psi Corps pursuit';
  return null;
}
// Map zoneId -> {state:'granted'|'available'|'locked'|'closed', held, reason?}.
//   granted   held and usable now; available  not held, prerequisites are held (a mission can grant it);
//   locked    not held and a prerequisite is missing; closed  shut right now (reason says why), held or not.
// A zone whose prerequisite is closed reads as closed too. Absent personal data means only the default zone.
export function accessZoneStates(personal,stationId,ctx={}){
  const station=accessStationById(stationId);if(!station)return null;
  const held=heldZones(personal,station,ctx.resolved),out=new Map();
  const visit=zone=>{
    const done=out.get(zone.id);if(done)return done;
    const parents=zone.requires.map(id=>visit(zoneOf(station,id))),isHeld=held.has(zone.id),closed=zoneClosedReason(station,zone,ctx);
    const missing=zone.requires.filter(id=>!held.has(id)),shut=zone.requires.findIndex((id,i)=>parents[i].state==='closed');
    let result;
    if(closed)result={state:'closed',held:isHeld,reason:closed};
    else if(!isHeld)result=missing.length?{state:'locked',held:false,reason:'needs '+missing.map(id=>zoneOf(station,id).label).join(' and ')+' first'}:{state:'available',held:false,reason:'not yet granted'};
    else if(missing.length)result={state:'locked',held:true,reason:'needs '+missing.map(id=>zoneOf(station,id).label).join(' and ')+' first'};
    else if(shut>=0)result={state:'closed',held:true,reason:zoneOf(station,zone.requires[shut]).label+' is closed'};
    else result={state:'granted',held:true};
    out.set(zone.id,result);return result;
  };
  for(const zone of station.zones)visit(zone);
  return out;
}
export const accessZoneStatus=(personal,stationId,zoneId,ctx={})=>accessZoneStates(personal,stationId,ctx)?.get(zoneId)??null;
export function usableZoneIds(personal,stationId,ctx={}){
  const states=accessZoneStates(personal,stationId,ctx);
  return states?accessStationById(stationId).zones.filter(z=>states.get(z.id).state==='granted').map(z=>z.id):[];
}
// Pure service list for a station: the union of what every usable zone offers.
export function zoneServices(personal,stationId,ctx={}){
  const station=accessStationById(stationId),ids=new Set(usableZoneIds(personal,stationId,ctx)),out=new Set();
  for(const zone of station?.zones??[])if(ids.has(zone.id))for(const service of zone.services)out.add(service);
  return out;
}
// Section 8 safety, as a pure check any registry can be put through: with no grant and under every loss trigger
// (flag closure, warrant, Psi Corps), the default zone is still usable and offers repair and an earning route.
export function reachableRoutes(station){
  const home=station.zones.find(z=>z.default);
  if(!home||home.closedFrom||home.clearance)return {repair:false,earning:false};
  return {repair:home.services.includes('repair'),earning:home.services.includes('trade')||home.services.includes('missions')};
}

// World context for services: a getter (never a snapshot) so a missionTransaction rollback cannot leave it stale.
// Kept in a WeakMap, so it is in no save and no snapshot.
const worldAccess=new WeakMap();
export function setWorldAccessContext(world,getter){if(typeof getter==='function')worldAccess.set(world,getter);else worldAccess.delete(world);}
export const worldGraph=world=>{const get=world&&worldAccess.get(world);return get?get():null;};
// Usable NON-default zones at a berth, or null when there are none (every pilot with no grant): callers then change nothing.
export function zoneIdsFor(account,portId,world){
  const station=accessStationAtPort(portId),graph=worldGraph(world);
  if(!station||!account?.consequences?.access?.[station.stationId]?.length&&!station.zones.some(z=>z.openedBy&&graph?.resolved?.includes(z.openedBy)))return null;
  const ids=usableZoneIds(peekAccountConsequences(account),station.stationId,accountAccessContext(account,graph,station.stationId)).filter(id=>!zoneOf(station,id).default);
  return ids.length?ids:null;
}
// Zone-only additions. Both are additive: they never remove or reprice anything a default pilot sees.
export function zoneCommodityQuotes(portId,zoneIds){
  const station=accessStationAtPort(portId),out={};
  if(!station||!zoneIds?.length)return out;
  for(const id of zoneIds){const zone=zoneOf(station,id);if(zone&&!zone.default&&zone.goods)for(const [good,quote] of Object.entries(zone.goods))out[good]??=[...quote];}
  return out;
}
export function zoneOutfitIds(portId,zoneIds){
  const station=accessStationAtPort(portId),out=new Set();
  if(!station||!zoneIds?.length)return out;
  for(const id of zoneIds){const zone=zoneOf(station,id);if(zone&&!zone.default)for(const outfit of zone.outfits??[])out.add(outfit);}
  return out;
}
export const zoneQuotesFor=(account,portId,world)=>zoneCommodityQuotes(portId,zoneIdsFor(account,portId,world));

// Effect {type:'access', stationId, zone, grant:boolean}: personal, staged on the actor's member, applied at settlement.
export function accessEffectProblem(effect){
  const station=accessStationById(effect.stationId);
  if(!station)return 'unknown access station '+effect.stationId;
  const zone=zoneOf(station,effect.zone);
  if(!zone)return 'unknown zone '+effect.zone+' at '+effect.stationId;
  if(typeof effect.grant!=='boolean')return 'access grant must be true or false';
  if(zone.default)return 'the default zone of a station is always held and cannot be granted or revoked';
  return null;
}
export function stageAccessEffect(members,effect,actorKey,year){
  const targets=members.filter(member=>member.id===actorKey);
  if(!targets.length)throw Error('Mission access audience is unavailable.');
  for(const member of targets)(member.consequences??=[]).push({kind:'access',stationId:effect.stationId,zone:effect.zone,grant:effect.grant,year});
  return targets.length;
}
// Settlement. Never throws: an unknown or default zone is skipped, so a stale row cannot make a payout retry forever.
export function applyAccessChanges(account,changes){
  for(const change of changes??[]){
    if(change?.kind!=='access')continue;
    const station=accessStationById(change.stationId),zone=zoneOf(station,change.zone);
    if(!zone||zone.default||typeof change.grant!=='boolean')continue;
    const record=accountConsequences(account),held=heldZones(record,station);
    if(change.grant){
      const add=id=>{if(held.has(id)&&id!==zone.id)return;held.add(id);for(const need of zoneOf(station,id).requires)add(need);};
      add(zone.id);
    }else{
      held.delete(zone.id);
      for(let again=true;again;){again=false;for(const z of station.zones)if(held.has(z.id)&&!z.default&&z.requires.some(r=>!held.has(r))){held.delete(z.id);again=true;}}
    }
    const list=station.zones.filter(z=>!z.default&&held.has(z.id)).map(z=>z.id);
    if(list.length)record.access[station.stationId]=list;else delete record.access[station.stationId];
  }
}
// Predicate {access:{stationId,zone}}: true when the zone is granted and usable. In-run predicates read run.personal and the
// world flags, so they see closedFrom and psi closure but not a local warrant; offers and services use the live account.
export const testAccessPredicate=(spec,personal,ctx={})=>accessZoneStatus(personal,spec.stationId,spec.zone,ctx)?.state==='granted';
export function accessRequirementText(spec,personal,ctx={}){
  const station=accessStationById(spec.stationId),zone=zoneOf(station,spec.zone);
  if(!zone)return 'Needs access that is not available.';
  const status=accessZoneStatus(personal,spec.stationId,spec.zone,ctx);
  if(status?.state==='closed')return zone.label+' at '+station.label+' is closed: '+status.reason+'.';
  return 'Needs '+zone.label+' access at '+station.label+'.';
}
// Replication (this pilot only): {stations:[{stationId,label,zones:[{id,label,status,held,default?,reason?,needs?}]}]}.
// `stationIds` is a Set of the stations this pilot knows; stations outside it are not listed.
export function pilotAccessView(account,graph,stationIds){
  const personal=peekAccountConsequences(account),stations=[];
  for(const station of accessRegistry.stations){
    const known=stationIds instanceof Set?stationIds.has(station.stationId):false,granted=personal.access?.[station.stationId]?.length>0;
    if(!known&&!granted)continue;
    const states=accessZoneStates(personal,station.stationId,accountAccessContext(account,graph,station.stationId));
    stations.push({stationId:station.stationId,label:station.label,zones:station.zones.map(zone=>{
      const s=states.get(zone.id);
      return {id:zone.id,label:zone.label,status:s.state,held:s.held,...(zone.default&&{default:true}),...(s.reason&&{reason:s.reason}),...(zone.requires.length&&{needs:zone.requires.map(id=>zoneOf(station,id).label)})};
    })});
  }
  return {stations};
}

// ---------- lean bands (read-only, from the canon envelope) ----------
// Coarse bands used by the world reads in consequence-lean.mjs (dark contacts, hail variants, the 2261 Vorlon warning): notable 15-34, strong 35+.
export const leanBandEdges=Object.freeze({notable:15,strong:35});
