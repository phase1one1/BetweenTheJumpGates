// Pure formatting for the Psi Corps heat gauge and notices (faction consequences P6). No DOM.
// Packet shape (state.pilotPsi, this pilot only, sent on change):
//   {tier:0..4,name,band:'40 to 49',sources:[text x3],hiding:bool,
//    denial:null|{text,harbours:[label],fine?:n,here:bool},fee:null|{portId,multiplier},liaison:[{portId}],
//    road:{trust:-4..4,berth?:'open'|'used',harbours?:[label]}}
// Everything is written as words; the gauge never depends on colour and never shows the exact heat.
export const tierNames=Object.freeze(['Quiet','Watch','Notice','Pursuit','Elite']);
export const tierBehaviour=Object.freeze([
  'The Corps is not watching you. It starts to at an attention of 20.',
  'Manifest and passenger inspections are more frequent at Earth-held ports, and a Corps liaison answers hails there.',
  'A Psi Cop may hail you with a compliance deal. Inspections run slower and repairs and rearming cost 25 percent more at Earth-held ports.',
  'Corps wings hunt you in flight. Earth-held ports refuse you, and clearance zones there are closed. Safe harbours remain.',
  'Elite squadrons hunt you under a Corps principal. Fines and payments no longer work: only an authored resolution clears this tier.',
]);
export const emptyPsiText='No Psi Corps record is known yet.';
const text=value=>typeof value==='string'?value.replace(/\p{Cc}/gu,' ').trim().slice(0,240):'';

const valid=packet=>packet&&typeof packet==='object'&&Number.isInteger(packet.tier)&&packet.tier>=0&&packet.tier<=4&&typeof packet.band==='string';
// A packet without the field means "unchanged": keep the last good value. A malformed packet is ignored too.
export function mergePsi(previous,packet){return valid(packet)?packet:previous;}
// The port desk and the pilot screen read the same retained value (updated every state packet by the pilot screen).
let latest;
export function rememberPsi(packet){latest=mergePsi(latest,packet);return latest;}
export const currentPsi=()=>latest;
export function forgetPsi(){latest=undefined;}

// "Tier 2 of 4 · Notice · attention 40 to 49 of 100"
export function psiGaugeText(view){
  if(!valid(view))return emptyPsiText;
  return 'Tier '+view.tier+' of 4 · '+tierNames[view.tier]+' · attention '+text(view.band)+' of 100';
}
// The hidden road (spec 17.19): {title,intro,rows:[[label,detail]]}, or null while the pilot has done nothing for or against a telepath.
// Each kind of help is listed once the pilot has it; the next one is not announced.
export const roadIntro='People who hide telepaths from the Psi Corps. They have no office and no shop. They judge you by the telepaths you helped, and by those you reported.';
export function roadSection(view){
  const road=valid(view)&&view.road&&typeof view.road==='object'?view.road:null;
  if(!road||!Number.isInteger(road.trust)||road.trust===0||Math.abs(road.trust)>4)return null;
  const rows=[['Their trust in you',(road.trust>0?'+':'−')+Math.abs(road.trust)+' (it runs from −4 to +4)']];
  if(road.trust<0)rows.push(['What it means','They no longer talk to you. In a bar they turn away, and you hear nothing from them.']);
  else rows.push(['Warnings','When Psi Corps inspectors are waiting for your ship at a port, one of them calls you before you dock.']);
  const harbours=(Array.isArray(road.harbours)?road.harbours:[]).map(text).filter(Boolean).slice(0,5);
  if(road.berth)rows.push(['Safe berth',road.berth==='open'?
    'Once a year they hide your ship. It happens by itself when you dock at a safe harbour'+(harbours.length?' ('+harbours.join(', ')+')':'')+' while the Corps is watching you: its attention falls by 10, and you are hiding.':
    'Used this year. They can hide your ship again next year.']);
  return {title:'The hidden road',intro:roadIntro,rows};
}
// A fill fraction for an optional bar; the text above always carries the same information.
export const psiGaugeFill=view=>valid(view)?view.tier/4:0;
export function denialNotice(view){
  const denial=valid(view)&&view.denial&&typeof view.denial==='object'?view.denial:null;
  return denial?text(denial.text):'';
}
// Rows for the Service record page: [[label,detail]]. Hiding, sources and any docking denial are always stated.
export function psiSection(view){
  if(!valid(view))return {rows:[],empty:emptyPsiText,gauge:emptyPsiText};
  const sources=(Array.isArray(view.sources)?view.sources:[]).map(text).filter(Boolean).slice(0,3);
  const rows=[
    ['Psi Corps attention',psiGaugeText(view)],
    ['What this means',tierBehaviour[view.tier]],
    ['Raised by',sources.length?sources.join('; '):view.tier?'Nothing recorded':'Nothing'],
    ['Hiding',view.hiding?'Hiding: nothing routine draws more Corps attention for the rest of this year.':'Not hiding'],
    ['Docking',denialNotice(view)||'No docking denial.'],
  ];
  if(view.fee&&Number.isFinite(view.fee.multiplier)&&view.fee.multiplier>1)rows.push(['Port fees','Repairs and rearming are '+Math.round((view.fee.multiplier-1)*100)+' percent dearer here.']);
  return {rows,empty:'',gauge:psiGaugeText(view)};
}
// The price multiplier to apply at the berth the pilot is docked at (1 when none).
export function feeMultiplier(view,portId){
  const fee=valid(view)?view.fee:null;
  return fee&&fee.portId===portId&&Number.isFinite(fee.multiplier)&&fee.multiplier>1&&fee.multiplier<=2?fee.multiplier:1;
}
// Hail list entries for the Corps liaison at Earth-held ports in this system (sent as kind 'port', id 'psi:<portId>').
export function liaisonContacts(view,sites){
  if(!valid(view)||!Array.isArray(view.liaison))return [];
  return view.liaison.filter(entry=>entry&&typeof entry.portId==='string').map(entry=>{
    const site=(sites??[]).find(candidate=>candidate.id===entry.portId&&candidate.kind==='port');
    return site?{kind:'port',id:'psi:'+entry.portId,key:'port:psi:'+entry.portId,name:'Corps liaison · '+text(site.name),canTrade:false,psi:true}:null;
  }).filter(Boolean);
}
// Deal buttons from a hail reply: [{deal,label,kind,id,price?}]. Anything malformed is dropped.
export function dealOffers(message){
  const list=Array.isArray(message?.psiDeals)?message.psiDeals:[];
  return list.filter(offer=>offer&&typeof offer.deal==='string'&&/^[a-z]{3,16}$/.test(offer.deal)&&typeof offer.kind==='string'&&typeof offer.id==='string'&&text(offer.label))
    .slice(0,4).map(offer=>({deal:offer.deal,label:text(offer.label),kind:offer.kind,id:offer.id,...(Number.isFinite(offer.price)&&{price:offer.price})}));
}
// The line after a hail reply, e.g. "Original adaptation".
export const replyLabel=message=>text(message?.label);
