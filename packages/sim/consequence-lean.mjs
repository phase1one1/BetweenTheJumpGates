// Faction consequences P4: gameplay hooks that read lean. Every function is a pure, seeded read of (graph, ids): it never
// writes state, never uses Math.random, and never makes anything hostile or destroys anything.
// Wiring status is recorded in docs/reviews/faction-consequences-p4.md.
import {effectiveLean,darkBase,leanBandEdges} from './consequences.mjs';

const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
// FNV-1a string hash and a mulberry32 draw, so a (key) always gives the same number.
function seeded(key){
  let h=2166136261;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  let t=(h>>>0)+0x6D2B79F5|0;
  t=Math.imul(t^t>>>15,1|t);t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296;
}
export const seededDraw=seeded; // P8: the dark-contact spawner draws its placement and its rumour line from the same seeded stream
const leanOf=(graph,systemId,options)=>{try{return effectiveLean(graph,systemId,options);}catch{return null;}};

// ---------- (a) dark-contact frequency ----------
// Contract Section 4: weight per spawn window = darkBase(year) * (1 + shadow/40), at most one active dark contact per system.
// The repository has no dark-contact spawner yet, so this is the weight, the seeded draw and the kind; a spawner calls
// darkContactWindow once per spawn window and spawns only when {spawn:true}.
export const darkContactLimit=1;
export const darkChancePerWeight=.1; // weight 1.0 -> 10 percent per window; the highest weight in the envelope (about 4.8) -> under 50
export function darkContactWeight(graph,systemId,year=graph?.year??2258){
  const lean=leanOf(graph,systemId);
  if(!lean)return 0; // systems with no envelope row (deep space) have no civilian traffic to go missing
  return darkBase(year)*(1+lean.shadow/40);
}
export function darkContactKind(graph,systemId){
  const lean=leanOf(graph,systemId);
  return lean&&lean.shadow>=leanBandEdges.notable?'dark-contact':'rumor'; // low-lean systems show only rumours and overdue freighters
}
export function darkContactWindow(graph,systemId,windowIndex,{active=0,seed=''}={}){
  const year=graph?.year??2258,weight=darkContactWeight(graph,systemId,year),chance=clamp(weight*darkChancePerWeight,0,.9);
  if(active>=darkContactLimit||!weight)return {weight,chance,roll:null,spawn:false,kind:darkContactKind(graph,systemId)};
  const roll=seeded('dark|'+seed+'|'+systemId+'|'+year+'|'+windowIndex);
  return {weight,chance,roll,spawn:roll<chance,kind:darkContactKind(graph,systemId)};
}

// ---------- (b) ancient-patron approaches ----------
// E10: the lean-based broker approach and patronArcLength are gone. Brokers approach by pull (pull.mjs, plan 3.2).

// ---------- (c) NPC helpfulness ----------
// Variants of a routine traffic reply. A higher neutral share damps every variant; Shadow raises no-reply and guarded
// (rumour-hiding) replies; Vorlon raises scripted, unhelpful politeness. No variant is hostile: the result is a line and nothing else.
export function helpfulnessChances(lean){
  const shadow=lean?.shadow??0,vorlon=lean?.vorlon??0,neutral=100-shadow-vorlon,damp=1-neutral/200;
  const noReply=clamp(shadow/180,0,.4)*damp,guarded=clamp(shadow/250,0,.3)*damp,scripted=clamp(vorlon/120,0,.4)*damp;
  return {noReply,guarded,scripted,answer:1-noReply-guarded-scripted,neutral};
}
const variantLines={
  noReply:['The channel opens. Nobody speaks.','Your hail is acknowledged. Nothing else comes back.','Carrier tone and nothing more. Whoever’s aboard isn’t talking.'],
  guarded:['Nothing aboard worth talking about, captain. Port control has our papers.','No news here. Ask at the dock.','Routes and cargo? Not today, friend.'],
  scripted:['Thank you, captain. Your inquiry is logged and will be answered through the proper office.','Transmission acknowledged. All questions are welcome. All questions are referred onward.','We appreciate your concern. Everything is in order. Everything is in hand.'],
};
// Returns null (answer as normal) or {kind:'noReply'|'guarded'|'scripted',line}. Deterministic in (graph, system, ship, year).
export function hailVariant(graph,systemId,shipId){
  const lean=leanOf(graph,systemId);if(!lean)return null;
  const year=graph?.year??2258,c=helpfulnessChances(lean),roll=seeded('hail|'+systemId+'|'+shipId+'|'+year);
  let edge=c.noReply,kind=null;
  if(roll<edge)kind='noReply';
  else if(roll<(edge+=c.guarded))kind='guarded';
  else if(roll<(edge+=c.scripted))kind='scripted';
  if(!kind)return null;
  const lines=variantLines[kind];
  return {kind,line:lines[Math.floor(seeded('line|'+systemId+'|'+shipId+'|'+year)*lines.length)]};
}
// The wiring (apps/server/flight-comms.mjs) reads the canon envelope lean by year: systems whose year row has no Shadow or Vorlon lean
// answer as normal.
export const hailVariantFor=(graph,systemId,shipId)=>graph?hailVariant(graph,systemId,shipId):null;

// ---------- (d) Vorlon escalation, 2261 ----------
// In 2261 a system that held a strong Shadow lean in the canon envelope of 2260 (the year before the Vorlon planet-killers) may answer
// a hail with a Vorlon warning. Words only: nothing is destroyed, spawned, closed or made hostile (Spec 21.6). E10: read from the
// envelope by year, because missions no longer move lean.
export const escalationYear=2261;
export const escalationChance=.5;
const warnings=[
  'Vorlon relay, all traffic. You are watched. Keep to the lanes. Do not approach what will not speak.',
  'Vorlon relay, translated: Shadow has touched this place. Report what will not give its name.',
  'Vorlon advisory to departing ships: stay out of the dark lanes. The advisory is not repeated.',
];
export function vorlonEscalationHail(graph,systemId,shipId){
  if((graph?.year??2258)!==escalationYear)return null;
  const lean=leanOf(graph,systemId,{year:escalationYear-1});
  if(!lean||lean.shadow<leanBandEdges.strong)return null;
  if(seeded('escalate|'+systemId+'|'+shipId)>=escalationChance)return null;
  return {kind:'vorlonWarning',line:warnings[Math.floor(seeded('warn|'+systemId+'|'+shipId)*warnings.length)]};
}
