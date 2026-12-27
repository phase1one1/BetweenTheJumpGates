// Faction consequences P6: Psi Corps heat (contract Section 7). Pure, seeded, deterministic functions over the pilot's
// account.consequences.psi record. Nothing here reads a clock, Math.random or wall time; decay moves only on settled missions
// and chapter-year changes. World wiring (hunters, hails, docking) lives in psi-pursuit.mjs.
//
// Stored record, personal, follows the pilot: account.consequences.psi = {heat,tierSeen,cooled,hiding} plus lazy extras
// (yearSeen, sources, hailed, fineSettled, bribeDebt, sinceSettle, carry, assault, inspections).
// Naming rule (canon research 2026-11-25): no canon names. The principal is the original Psi Cop Halden Veyre, the wings are
// original (Black Vigil Wing, Ember Wing).
import {worldGraph,accountConsequences,peekAccountConsequences,psiTierOfHeat,psiPresence,envelopeRow,psiClearanceClosed,applyContactChanges,contactById} from './consequences.mjs';
import {roadTrust,ROAD_BERTH} from './hidden-road.mjs';

export const psiTierNames=Object.freeze(['Quiet','Watch','Notice','Pursuit','Elite']);
export const psiTierEdges=Object.freeze([0,20,40,60,80]);
export const originalAdaptationLabel='Original adaptation';
export const psiPrincipal=Object.freeze({name:'Psi Cop Halden Veyre',captain:'Halden Veyre',wing:'Black Vigil Wing'});
export const psiCopName='Psi Cop Renna Aldous';
export const psiLiaisonContactId='psi_liaison_tamsin_roke';
export const psiLimits=Object.freeze({
  assaultSource:8,assaultEncounterCap:24,carryRunCap:10,carrySecondsPerPoint:60,standingSource:.5,standingThreshold:-20,
  scanRefuse:5,scanFlagged:6,scanClean:-4,splashShare:.25,splashCap:59,yearDecay:10,missionDecay:1,eliteFloor:80,
  cooledPerYear:3,amountBound:30,bribeDebtChance:.3,sourceLabels:8,
});
// Sources that may be frozen by hiding. Deliberate hostile acts (assault, a refused scan) and authored story effects are not.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const isInt=v=>Number.isInteger(v);
const round1=v=>Math.round(v*10)/10;
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const label=text=>typeof text==='string'?text.replace(/\p{Cc}/gu,' ').trim().slice(0,80):'';

// ---------- seeded randomness ----------
// FNV-1a over the seed string, then a mulberry32 stream. Same seed, same sequence, on every server.
export function seededRandom(seed){
  let h=2166136261;
  for(const char of String(seed))h=Math.imul(h^char.charCodeAt(0),16777619);
  let a=h>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
}
export const seededRoll=seed=>seededRandom(seed)();

// ---------- location ----------
export function earthHeld(systemId,year=2258,flags={}){
  try{return !!envelopeRow(systemId,year,flags)?.row.controller.includes('earth');}catch{return false;}
}
// Safe harbours (contract Section 7 and 19): a pilot at tier 3 or 4 can always dock at New Harbor and Mokafa, and at
// Babylon 5 once the secession flag is set. Always checked before any denial.
export const safeHarbourLabels=Object.freeze({epsilon:'Babylon 5',new_harbor:'New Harbor',copper_exchange:'Mokafa'});
export function psiSafeHarbour(systemId,flags={}){
  return systemId==='new_harbor'||systemId==='copper_exchange'||systemId==='epsilon'&&flags?.['canon.b5Secession']===true;
}
export const safeHarbourList=(flags={})=>Object.keys(safeHarbourLabels).filter(id=>psiSafeHarbour(id,flags)).map(id=>safeHarbourLabels[id]);

// ---------- formulas ----------
// 2259-2260 x1.5, 2261 x1.0, 2262 x0.75. 2258 is not named by the contract; the choice is 1.0 (Clark is in office but the
// Corps' leverage is still being built; the research gives no basis for a premium), documented in the P6 record.
export const psiYearMultiplier=year=>year<=2258?1:year<=2260?1.5:year===2261?1:.75;
// Effective gain = source x local psiPresence x year multiplier, one decimal.
export const psiGain=(source,presence,year)=>round1(Math.max(0,Number(source)||0)*clamp(Number(presence)||0,0,1)*psiYearMultiplier(year));
export const psiBandOf=heat=>{const low=Math.min(90,Math.floor((Number(heat)||0)/10)*10);return low+' to '+(low===90?100:low+9);};

// ---------- the record ----------
function normalise(rec){
  rec.heat=round1(clamp(Number.isFinite(rec.heat)?rec.heat:0,0,100));
  rec.tierSeen=isInt(rec.tierSeen)?clamp(rec.tierSeen,0,4):0;
  if(!plain(rec.cooled)||!isInt(rec.cooled.year)||!isInt(rec.cooled.count))rec.cooled={year:0,count:0};
  if(rec.hiding!==null&&!(plain(rec.hiding)&&typeof rec.hiding.systemId==='string'&&isInt(rec.hiding.untilYear)))rec.hiding=null;
  if(rec.sources!==undefined&&!plain(rec.sources))delete rec.sources;
  if(rec.hailed!==undefined&&!plain(rec.hailed))delete rec.hailed;
  if(rec.berthYear!==undefined&&!isInt(rec.berthYear))delete rec.berthYear;
  return rec;
}
export function psiRecord(account){
  const container=accountConsequences(account);
  return normalise(container.psi=plain(container.psi)?container.psi:{heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null});
}
const blank=()=>({heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null});
// Reads never create anything.
export const readPsi=account=>{const rec=account?.consequences?.psi;return plain(rec)?{...blank(),...rec,heat:clamp(Number(rec.heat)||0,0,100)}:blank();};
export const psiHeatOf=account=>readPsi(account).heat;
export const psiTierOf=account=>psiTierOfHeat(psiHeatOf(account));
// Returns a list of problems; the empty list is a valid record.
export function validatePsiRecord(rec){
  const problems=[];
  if(!plain(rec))return ['psi record must be an object'];
  if(typeof rec.heat!=='number'||!Number.isFinite(rec.heat)||rec.heat<0||rec.heat>100)problems.push('heat must be a number 0..100');
  if(!isInt(rec.tierSeen)||rec.tierSeen<0||rec.tierSeen>4)problems.push('tierSeen must be an integer 0..4');
  if(!plain(rec.cooled)||!isInt(rec.cooled.year)||!isInt(rec.cooled.count)||rec.cooled.count<0)problems.push('cooled must be {year,count}');
  if(rec.hiding!==null&&!(plain(rec.hiding)&&typeof rec.hiding.systemId==='string'&&isInt(rec.hiding.untilYear)&&rec.hiding.untilYear>=2258&&rec.hiding.untilYear<=2262))problems.push('hiding must be null or {systemId,untilYear}');
  if(rec.berthYear!==undefined&&!isInt(rec.berthYear))problems.push('berthYear must be an integer year');
  if(rec.bribeDebt!==undefined&&typeof rec.bribeDebt!=='boolean')problems.push('bribeDebt must be a boolean');
  if(rec.sources!==undefined&&(!plain(rec.sources)||Object.keys(rec.sources).length>psiLimits.sourceLabels||Object.values(rec.sources).some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0)))problems.push('sources must map up to '+psiLimits.sourceLabels+' labels to non-negative numbers');
  return problems;
}

function addSource(rec,text,amount){
  const name=label(text);if(!name||!(amount>0))return;
  const sources=rec.sources??={};
  sources[name]=round1((sources[name]??0)+amount);
  const names=Object.keys(sources);
  if(names.length>psiLimits.sourceLabels){const weakest=names.sort((a,b)=>sources[a]-sources[b]||a.localeCompare(b))[0];delete sources[weakest];}
}
// Tier bookkeeping after any heat change. The docking fine is a one-time clear per rise into tier 3.
function settleTier(rec){
  const tier=psiTierOfHeat(rec.heat),from=rec.tierSeen;
  if(tier<3||from<3)rec.fineSettled=false;
  if(tier<2&&rec.hailed)rec.hailed.cop=false;
  if(tier<4&&rec.hailed)rec.hailed.principal=false;
  if(rec.heat<=0){delete rec.sources;}
  rec.tierSeen=tier;
  return {from,to:tier};
}
export const hidingActive=(rec,year)=>!!rec?.hiding&&year<=rec.hiding.untilYear;

// ---------- decay ----------
// Passive decay never takes a pilot out of tier 4: that tier is cleared only by authored resolution.
function passiveDecay(rec,amount){
  const floor=rec.heat>=psiLimits.eliteFloor?psiLimits.eliteFloor:0;
  const next=round1(Math.max(floor,rec.heat-amount));
  const changed=next!==rec.heat;rec.heat=next;return changed;
}
// Lazy chapter-year decay: -10 per year step since the last sync, applied the first time the record is touched after the year
// changed, so an offline pilot loses the same heat as an online one. Paused (not lost) while at tier 3 or more in Earth space.
export function syncPsiYear(account,{systemId=null,year=2258,flags={}}={}){
  if(!plain(account?.consequences?.psi))return 0;
  const rec=psiRecord(account);
  if(!isInt(rec.yearSeen)){rec.yearSeen=year;return 0;}
  const steps=year-rec.yearSeen;
  if(steps<=0){if(steps<0)rec.yearSeen=year;return 0;}
  if(psiTierOfHeat(rec.heat)>=3&&systemId&&earthHeld(systemId,year,flags))return 0;
  const before=rec.heat;
  passiveDecay(rec,psiLimits.yearDecay*steps);
  rec.yearSeen=year;
  if(rec.hiding&&year>rec.hiding.untilYear)rec.hiding=null;
  settleTier(rec);
  return round1(before-rec.heat);
}

// ---------- gain and cooling ----------
// source: {key,label,amount,deliberate?,authored?,cap?}. Frozen while hiding unless deliberate or authored.
export function addPsiHeat(account,source,ctx={}){
  const {systemId=null,year=2258,flags={}}=ctx,rec=psiRecord(account);
  syncPsiYear(account,ctx);
  if(rec.yearSeen===undefined)rec.yearSeen=year;
  const amount=Number(source?.amount)||0;
  if(!(amount>0))return {applied:0,gain:0,tier:psiTierOfHeat(rec.heat)};
  if(hidingActive(rec,year)){
    if(source.deliberate)rec.hiding=null;
    else if(!source.authored)return {applied:0,gain:0,frozen:true,tier:psiTierOfHeat(rec.heat)};
  }
  const presence=source.authored&&source.flat?1:systemId?(psiPresence(systemId,year,flags)??0):0;
  const gain=psiGain(amount,presence,year);
  const cap=Number.isFinite(source.cap)?source.cap:100;
  const applied=round1(Math.max(0,Math.min(gain,cap-rec.heat)));
  if(gain>0)rec.sinceSettle=true;
  if(applied>0){rec.heat=round1(rec.heat+applied);addSource(rec,source.label,applied);}
  const change=settleTier(rec);
  return {applied,gain,presence,tier:change.to,from:change.from};
}
// Authored (negative psiHeat effect) cooling can clear any tier. Other cooling is limited by its callers.
export function coolPsiHeat(account,amount,ctx={}){
  const rec=psiRecord(account);
  syncPsiYear(account,ctx);
  const before=rec.heat;
  rec.heat=round1(Math.max(0,rec.heat-Math.max(0,Number(amount)||0)));
  settleTier(rec);
  return round1(before-rec.heat);
}

// ---------- the effect {type:'psiHeat', amount -30..30, scope, reason, flat?, to?} ----------
// `to` (a lowering only) is the most that may be left: from high up the heat falls by more than `amount`, so an order that is said to end does end.
// `flat:true` (a raise only) counts the whole amount wherever the pilot settles: no presence factor, the year factor still applies.
// Generated contracts reject the effect entirely (decision recorded in the P6 record): the contract generator emits no service
// missions, and a negative-only exception would be unreachable. mission-graph.mjs keeps `psiHeat` in generatedForbidden.
export function psiHeatEffectProblem(effect){
  const {amount,scope,reason,flat,to}=effect;
  if(to!==undefined&&(!isInt(to)||to<0||to>100||!(amount<0)))return 'psiHeat to must be an integer 0..100, on a lowering';
  if(flat!==undefined&&(flat!==true||!(amount>0)))return 'psiHeat flat may only be true, on a raise';
  if(!isInt(amount)||amount<-psiLimits.amountBound||amount>psiLimits.amountBound||amount===0)return 'psiHeat amount must be a non-zero integer -30..30';
  if(scope!==undefined&&!['actor','crew'].includes(scope))return 'psiHeat scope must be actor or crew';
  if(typeof reason!=='string'||reason.length<1||reason.length>80||reason!==reason.trim()||/\p{Cc}/u.test(reason))return 'psiHeat reason must be plain text of 1 to 80 characters';
  return null;
}
export function stagePsiHeatEffect(members,effect,actorKey,year){
  const targets=effect.scope==='crew'?members:members.filter(member=>member.id===actorKey);
  if(!targets.length)throw Error('Mission psi heat audience is unavailable.');
  for(const member of targets)(member.consequences??=[]).push({kind:'psiHeat',amount:effect.amount,reason:effect.reason,year,...(effect.flat===true&&{flat:true}),...(effect.to!==undefined&&{to:effect.to})});
  return targets.length;
}
// Predicate {psiHeat:{min?,max?}} reads a run.personal snapshot or an account consequences record; absent means heat 0.
export function testPsiHeatPredicate(spec,personal){
  const heat=clamp(Number(personal?.psi?.heat)||0,0,100);
  return (spec.min===undefined||heat>=spec.min)&&(spec.max===undefined||heat<=spec.max);
}
export function psiHeatTargetProblem(spec){
  if(!plain(spec)||Object.keys(spec).some(k=>!['min','max'].includes(k)))return 'psiHeat predicate takes only min and max';
  for(const field of ['min','max'])if(spec[field]!==undefined&&(!isInt(spec[field])||spec[field]<0||spec[field]>100))return 'psiHeat '+field+' must be an integer 0..100';
  if(spec.min===undefined&&spec.max===undefined)return 'psiHeat predicate needs min or max';
  if(spec.min!==undefined&&spec.max!==undefined&&spec.min>spec.max)return 'inverted psiHeat range';
  return null;
}
export function psiRequirementText(spec){
  const range=spec.min!==undefined&&spec.max!==undefined?'between '+spec.min+' and '+spec.max:spec.min!==undefined?'of '+spec.min+' or more':'of '+spec.max+' or less';
  return 'Needs Psi Corps attention '+range+'.';
}

// ---------- settlement ----------
// Called once per pilot per settled mission (v1 rewardOnline, v2 personalReward), with that pilot's staged rows.
// Order: year sync; staged rows (positive rows are authored gains, negative rows authored cooling); Earth-space standing source;
// then -1 if nothing counted as a source since the last settlement (never in Earth space at tier 3 or more, never out of tier 4).
export function settlePsiMission(account,rows,ctx={}){
  const {systemId=null,year=2258,flags={}}=ctx;
  const mine=(rows??[]).filter(row=>row?.kind==='psiHeat'&&isInt(row.amount));
  const hasRecord=plain(account?.consequences?.psi);
  const standing=Number(account?.missionStanding?.earth)||0;
  if(!hasRecord&&!mine.length&&!(standing<psiLimits.standingThreshold&&systemId&&earthHeld(systemId,year,flags)))return {changed:false};
  const rec=psiRecord(account),before=rec.heat;
  syncPsiYear(account,ctx);
  if(!isInt(rec.yearSeen))rec.yearSeen=year;
  let gained=false;
  for(const row of mine){
    if(row.amount>0){
      // Authored positive effects are story events: the local presence multiplier still applies, hiding does not freeze them.
      const result=addPsiHeat(account,{key:'authored',label:row.reason,amount:row.amount,authored:true,flat:row.flat===true},{systemId,year,flags});
      if(result.gain>0)gained=true;
    }else if(row.amount<0){
      coolPsiHeat(account,Math.max(-row.amount,isInt(row.to)?rec.heat-row.to:0),{systemId,year,flags});
      rec.cooled.year=year;
    }
  }
  if(standing<psiLimits.standingThreshold&&systemId&&earthHeld(systemId,year,flags)&&!hidingActive(rec,year)){
    const result=addPsiHeat(account,{key:'earthStanding',label:'Poor standing with Earth',amount:psiLimits.standingSource},{systemId,year,flags});
    if(result.gain>0)gained=true;
  }
  const source=gained||rec.sinceSettle===true;
  rec.sinceSettle=false;
  if(!source&&rec.heat>0&&!(psiTierOfHeat(rec.heat)>=3&&systemId&&earthHeld(systemId,year,flags)))passiveDecay(rec,psiLimits.missionDecay);
  settleTier(rec);
  return {changed:rec.heat!==before,heat:rec.heat,tier:rec.tierSeen,source};
}

// ---------- hiding ----------
// Docking at a sanctuary berth, or being outside Earth-held space, freezes automatic gain for the rest of the chapter year.
// Entering Earth-held space (other than a safe harbour) ends it. Returns true when the record changed.
export function updatePsiHiding(account,{systemId,docked=false,year=2258,flags={}}){
  if(!plain(account?.consequences?.psi))return false;
  const rec=psiRecord(account);
  if(rec.heat<=0&&!rec.hiding)return false;
  const held=earthHeld(systemId,year,flags),harbour=psiSafeHarbour(systemId,flags);
  if(rec.hiding&&year>rec.hiding.untilYear){rec.hiding=null;return true;}
  if(held&&!harbour){if(rec.hiding){rec.hiding=null;return true;}return false;}
  if((docked&&harbour)||!held){
    if(rec.hiding?.systemId===systemId&&rec.hiding.untilYear===year)return false;
    if(rec.hiding&&!(docked&&harbour))return false;
    rec.hiding={systemId,untilYear:year};return true;
  }
  return false;
}

// The hidden road's safe berth: once a chapter year, a pilot it trusts (2 or more) who docks at a safe harbour while Watched, Noticed or Pursued
// is kept off the port's books. Attention falls by a year's worth and hiding starts. `berthYear` on the record is the year it was last used.
export const roadBerthOpen=(account,year)=>roadTrust(account)>=ROAD_BERTH&&readPsi(account).berthYear!==year;
export function takeRoadBerth(account,ctx){
  const {systemId,year=2258,flags={}}=ctx,tier=psiTierOf(account);
  if(tier<1||tier>3||!psiSafeHarbour(systemId,flags)||!roadBerthOpen(account,year))return null;
  syncPsiYear(account,ctx);
  const rec=psiRecord(account),before=rec.heat;
  passiveDecay(rec,psiLimits.yearDecay);
  Object.assign(rec,{berthYear:year,hiding:{systemId,untilYear:year}});
  settleTier(rec);
  return {cooled:round1(before-rec.heat),tier:rec.tierSeen};
}

// ---------- docking denial, fines, fees ----------
export const psiFine=heat=>200+10*Math.max(0,Math.floor(Number(heat)||0)-60);
export function psiDockingDenied(account,{systemId,year=2258,flags={}}={}){
  const rec=readPsi(account),tier=psiTierOfHeat(rec.heat);
  if(tier<3||rec.fineSettled===true)return {denied:false,tier};
  if(psiSafeHarbour(systemId,flags)||!earthHeld(systemId,year,flags))return {denied:false,tier,harbour:psiSafeHarbour(systemId,flags)};
  // Tier 4 is not for sale: no fine is offered.
  return {denied:true,tier,fine:tier<4?psiFine(rec.heat):0,harbours:safeHarbourList(flags)};
}
export function denialText(flags,fine){
  const harbours=safeHarbourList(flags),later=flags?.['canon.b5Secession']===true?'':' Babylon 5 opens to you after its secession.';
  return 'Psi Corps pursuit: you are denied docking at Earth-held ports. Safe harbours remain: '+harbours.join(', ')+'.'+later+(fine?' A fine of '+fine+' cr clears the denial.':'');
}
// Pays the fine from the account when the pilot has the credits. Heat is unchanged.
export function settlePsiFine(account,ctx={}){
  const rec=psiRecord(account);
  syncPsiYear(account,ctx);
  const tier=psiTierOfHeat(rec.heat),fine=psiFine(rec.heat);
  if(tier<3)return {ok:false,reason:'No docking denial is on record.'};
  if(tier>=4)return {ok:false,reason:'A fine cannot clear an Elite-tier order.'};
  if(rec.fineSettled)return {ok:false,reason:'The fine is already settled.'};
  if(!Number.isFinite(account.credits)||account.credits<fine)return {ok:false,reason:'The fine is '+fine+' cr.',fine};
  account.credits-=fine;rec.fineSettled=true;
  return {ok:true,fine};
}
// Section 7 tier 2: +25% on repair and rearm prices at Earth-held ports. A pure function; port-services.mjs applies it and the
// client shows the same modified price from pilotPsi.fee. Safe harbours are never charged.
export function psiFeeMultiplier(account,{systemId,year=2258,flags={}}={}){
  if(psiTierOfHeat(readPsi(account).heat)<2)return 1;
  return earthHeld(systemId,year,flags)&&!psiSafeHarbour(systemId,flags)?1.25:1;
}
// P3 hook: clearance zones close at tier 3 or more at an Earth-held station. Lists the closed zones of a station for the pilot.
export function psiClosedClearance(account,stationId,{year=2258,flags={}}={}){
  return psiClearanceClosed(stationId,{year,flags,psiTier:psiTierOfHeat(readPsi(account).heat)});
}

// The world graph is only present in a mission world (initializeMissionSystem). Without it the whole system is inert.
export function psiContext(world){
  const graph=worldGraph(world);
  return graph?{systemId:world.systemId,year:graph.year??2258,flags:graph.flags??{},graph}:null;
}
// The multiplier port services apply to repair and rearm prices (1 or 1.25). A pure read of the world graph and the pilot's tier.
export function psiServiceMultiplier(world,pilot){
  const ctx=world&&psiContext(world);return ctx?psiFeeMultiplier(pilot.account,ctx):1;
}
export const psiHoldNotice=pilot=>pilot?.psiHoldSeconds>0?'Psi Corps inspection in progress. Services resume in '+Math.ceil(pilot.psiHoldSeconds)+' s.':'';

// ---------- inspections (tier 1 and 2) ----------
// Port manifest and passenger inspections at Earth-held ports. Chance by tier; the draw is seeded per pilot, port and counter.
export const inspectionChanceByTier=Object.freeze([0,.25,.4,0,0]);
export const inspectionDelayByTier=Object.freeze([0,4,12,0,0]);
export function rollPsiInspection(account,{pilotKey,portId,systemId,year=2258,flags={},flagged=false}){
  const rec=readPsi(account),tier=psiTierOfHeat(rec.heat);
  if(!earthHeld(systemId,year,flags)||psiSafeHarbour(systemId,flags)||!inspectionChanceByTier[tier])return {inspected:false,tier,delaySeconds:0};
  const counter=(rec.inspections??0),roll=seededRoll('psi:inspect:'+pilotKey+':'+portId+':'+year+':'+counter);
  // A flagged manifest is always the thing a Corps inspector is looking for, so it doubles the chance (still bounded by 1).
  const chance=Math.min(1,inspectionChanceByTier[tier]*(flagged?2:1));
  return {inspected:roll<chance,tier,delaySeconds:roll<chance?inspectionDelayByTier[tier]:0,flagged,roll,counter};
}
export function recordPsiInspection(account,found,ctx){
  const rec=psiRecord(account);rec.inspections=(rec.inspections??0)+1;
  if(found)return addPsiHeat(account,{key:'inspection',label:'Flagged passengers or cargo found at inspection',amount:psiLimits.scanFlagged},ctx);
  return {applied:0};
}

// ---------- cooling: bribes, favours, compliance deals ----------
// Bribes: allowed at tiers 1 to 3 (decision 5), never at tier 4. Credits scale by tier; 30% seeded chance of a debt flag.
export const bribeTerms=Object.freeze({1:{cost:150,cool:10},2:{cost:400,cool:15},3:{cost:900,cool:25}});
function coolingAvailable(rec,year){
  if(rec.cooled.year!==year)return psiLimits.cooledPerYear;
  return Math.max(0,psiLimits.cooledPerYear-rec.cooled.count);
}
function noteCooling(rec,year){
  if(rec.cooled.year!==year)rec.cooled={year,count:0};
  rec.cooled.count++;
}
export function psiBribe(account,{pilotKey,year=2258,flags={},systemId=null}={}){
  const rec=psiRecord(account);
  syncPsiYear(account,{systemId,year,flags});
  const tier=psiTierOfHeat(rec.heat);
  if(tier>=4)return {ok:false,reason:'This is beyond bribes. Only an authored resolution clears the Elite tier.'};
  if(tier<1)return {ok:false,reason:'Nobody is watching you.'};
  if(coolingAvailable(rec,year)<=0)return {ok:false,reason:'The liaison will not take another approach this year.'};
  const terms=bribeTerms[tier];
  if(!Number.isFinite(account.credits)||account.credits<terms.cost)return {ok:false,reason:'The liaison wants '+terms.cost+' cr.',cost:terms.cost};
  const roll=seededRoll('psi:bribe:'+pilotKey+':'+year+':'+rec.cooled.count+':'+(rec.cooled.year));
  account.credits-=terms.cost;
  rec.heat=round1(Math.max(0,rec.heat-terms.cool));
  noteCooling(rec,year);
  const debt=roll<psiLimits.bribeDebtChance;
  if(debt)rec.bribeDebt=true;
  settleTier(rec);
  return {ok:true,cost:terms.cost,cooled:terms.cool,debt,tier:rec.tierSeen};
}
// Favours: the pilot's trust with the original Corps liaison contact. Needs trust 10; cooling 10 to 20; costs 10 trust.
export function favourTerms(account){
  const trust=Number(peekAccountConsequences(account).contacts?.[psiLiaisonContactId]?.trust)||0;
  return {trust,available:trust>=10,cool:clamp(10+Math.floor((trust-10)/6),10,20),trustCost:10};
}
export function psiFavour(account,{year=2258,flags={},systemId=null}={}){
  const rec=psiRecord(account);
  syncPsiYear(account,{systemId,year,flags});
  const tier=psiTierOfHeat(rec.heat),terms=favourTerms(account);
  if(tier>=4)return {ok:false,reason:'A favour cannot clear an Elite-tier order.'};
  if(tier<1)return {ok:false,reason:'Nobody is watching you.'};
  if(!terms.available)return {ok:false,reason:'The liaison does not trust you enough to spend a favour.'};
  if(coolingAvailable(rec,year)<=0)return {ok:false,reason:'The liaison has done all it can this year.'};
  rec.heat=round1(Math.max(0,rec.heat-terms.cool));
  noteCooling(rec,year);
  applyContactChanges(account,[{contactId:psiLiaisonContactId,trust:-terms.trustCost,year}],{runId:'psi-favour'});
  settleTier(rec);
  return {ok:true,cooled:terms.cool,tier:rec.tierSeen};
}
// Tier 2 compliance deals offered by a Psi Cop in flight: credits, a scan, or informing.
export const complianceDeals=Object.freeze({
  credits:{label:'Pay a compliance levy',cost:200,cool:6},
  scan:{label:'Submit to a scan'},
  inform:{label:'Inform on a contact',cool:12,rangerStanding:-4,liaisonTrust:6},
});
export function psiComplianceDeal(account,deal,{pilotKey,year=2258,flags={},systemId=null,flagged=false}={}){
  const rec=psiRecord(account);
  syncPsiYear(account,{systemId,year,flags});
  const tier=psiTierOfHeat(rec.heat);
  if(tier<2||tier>=3)return {ok:false,reason:tier>=3?'This is past a compliance deal.':'No deal is on offer.'};
  if(deal==='credits'){
    const terms=complianceDeals.credits;
    if(!Number.isFinite(account.credits)||account.credits<terms.cost)return {ok:false,reason:'The levy is '+terms.cost+' cr.'};
    account.credits-=terms.cost;rec.heat=round1(Math.max(0,rec.heat-terms.cool));noteCooling(rec,year);settleTier(rec);
    return {ok:true,deal,cost:terms.cost,cooled:terms.cool};
  }
  if(deal==='scan'){
    const ctx={systemId,year,flags};
    if(flagged){const r=addPsiHeat(account,{key:'scan',label:'Flagged passengers or cargo found at a scan',amount:psiLimits.scanFlagged,deliberate:false},ctx);return {ok:true,deal,found:true,raised:r.applied};}
    rec.heat=round1(Math.max(0,rec.heat+psiLimits.scanClean));settleTier(rec);
    return {ok:true,deal,found:false,cooled:-psiLimits.scanClean};
  }
  if(deal==='inform'){
    const terms=complianceDeals.inform;
    rec.heat=round1(Math.max(0,rec.heat-terms.cool));
    const standing=account.missionStanding??={};standing.ranger=clamp((standing.ranger??0)+terms.rangerStanding,-100,100);
    applyContactChanges(account,[{contactId:psiLiaisonContactId,trust:terms.liaisonTrust,year}],{runId:'psi-inform'});
    settleTier(rec);
    return {ok:true,deal,cooled:terms.cool};
  }
  return {ok:false,reason:'Unknown deal.'};
}
// Refusing or evading a scan is a deliberate act and ends hiding.
export function psiRefuseScan(account,ctx={}){
  return addPsiHeat(account,{key:'scan',label:'Refusing a Psi Cop scan',amount:psiLimits.scanRefuse,deliberate:true},ctx);
}

// ---------- flight sources ----------
// Assault: +8 raw per Psi Corps ship (first hit by this attacker), capped per encounter at 24 raw (three ships).
export function recordPsiAssault(account,{encounterId,shipId,key,systemId,year=2258,flags={}}){
  const rec=psiRecord(account),book=rec.assault??={};
  const entry=book[encounterId]??={raw:0,ships:[]};
  if(entry.ships.includes(shipId))return {applied:0,repeat:true};
  entry.ships.push(shipId);
  const room=Math.max(0,psiLimits.assaultEncounterCap-entry.raw),raw=Math.min(psiLimits.assaultSource,room);
  entry.raw+=raw;
  const keys=Object.keys(book);if(keys.length>4)for(const old of keys.slice(0,keys.length-4))delete book[old];
  if(raw<=0)return {applied:0,capped:true};
  return {...addPsiHeat(account,{key:'assault',label:'Attacking Psi Corps ships',amount:raw,deliberate:true},{systemId,year,flags}),raw};
}
// Carrying flagged telepath cargo: +1 raw per 60 seconds of flight, at most 10 raw per mission run.
export function accruePsiCarry(account,{runId,dt,systemId,year=2258,flags={}}){
  const rec=psiRecord(account),carry=rec.carry=(rec.carry?.runId===runId?rec.carry:{runId,raw:0,seconds:0});
  if(carry.raw>=psiLimits.carryRunCap)return {applied:0};
  carry.seconds+=dt;
  let result={applied:0};
  while(carry.seconds>=psiLimits.carrySecondsPerPoint&&carry.raw<psiLimits.carryRunCap){
    carry.seconds-=psiLimits.carrySecondsPerPoint;carry.raw++;
    const r=addPsiHeat(account,{key:'carry',label:'Carrying flagged telepaths or cargo',amount:1},{systemId,year,flags});
    result={applied:(result.applied??0)+r.applied};
  }
  return result;
}
// Co-op splash: a pilot who harbors the source takes 25% of it, never above tier 2 (heat 59).
export function splashPsiHeat(account,rawAmount,ctx){
  return addPsiHeat(account,{key:'splash',label:'Flying with a wanted pilot',amount:rawAmount*psiLimits.splashShare,cap:psiLimits.splashCap},ctx);
}

// ---------- hunters ----------
export const psiHuntChance=(tier,presence)=>tier>=4?.6*clamp(presence,0,1):tier>=3?.35*clamp(presence,0,1):0;
// Hunters target the highest-heat pilot present; ties break by key order. Only pilots at tier 3 or more qualify.
export function highestHeatPilot(pilots,keyOf=p=>p.legalId||p.id){
  let best=null;
  for(const pilot of pilots){
    const heat=psiHeatOf(pilot.account);
    if(psiTierOfHeat(heat)<3)continue;
    if(!best||heat>best.heat||heat===best.heat&&String(keyOf(pilot))<String(keyOf(best.pilot)))best={pilot,heat};
  }
  return best?.pilot??null;
}

// ---------- replication (this pilot only, on change) ----------
// {tier,name,band:'40 to 49',sources:[text x3],hiding:bool,denial:null|{text,fine?,harbours},fee:null|{portId,multiplier},
//  liaison:[{portId}],fine?:n}. No exact heat, no run ids, no other pilots.
export function psiView(account,{systemId=null,portId=null,docked=false,year=2258,flags={},portIds=[]}={}){
  const rec=readPsi(account),tier=psiTierOfHeat(rec.heat);
  const sources=Object.entries(rec.sources??{}).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,3).map(([name])=>name);
  const denial=systemId?psiDockingDenied(account,{systemId,year,flags}):{denied:false};
  const mult=docked&&systemId?psiFeeMultiplier(account,{systemId,year,flags}):1;
  const held=systemId&&earthHeld(systemId,year,flags)&&!psiSafeHarbour(systemId,flags);
  return {tier,name:psiTierNames[tier],band:psiBandOf(rec.heat),sources,hiding:hidingActive(rec,year),
    denial:tier>=3&&rec.fineSettled!==true?{text:denialText(flags,tier<4?psiFine(rec.heat):0),harbours:safeHarbourList(flags),...(tier<4&&{fine:psiFine(rec.heat)}),here:!!denial.denied}:null,
    fee:mult>1&&portId?{portId,multiplier:mult}:null,
    liaison:tier>=1&&held?portIds.map(id=>({portId:id})):[],
    // The hidden road's trust (hidden-road.mjs), and whether this year's safe berth is still to be had.
    road:{trust:roadTrust(account),...(roadTrust(account)>=ROAD_BERTH&&{berth:roadBerthOpen(account,year)?'open':'used',harbours:safeHarbourList(flags)})}};
}
export const psiContactKnown=()=>!!contactById(psiLiaisonContactId);
