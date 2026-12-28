// Shape checks for what a pilot meets on a hyperspace lane (content-validation.mjs hands in its report `r` and the reference sets).
import {captainTiers} from './npc-captains.mjs';

const isRange=value=>Array.isArray(value) && value.length===2 && value.every(Number.isFinite) && value[0]<=value[1];
const share=(r,value,path)=>{if(!Number.isFinite(value) || value<0 || value>1)r.error(path,'must be 0 to 1');};
const maxLine=180,maxLog=420;

/** The newer rules in hyperspace.json: the sure capital wreck, its salvage, calls for help and the lost survey ship. */
export function checkHyperspaceTrip(r,sites,refs) {
  r.number(sites.sensorLargeM,'sites.sensorLargeM',{positive:true});
  if(sites.sensorLargeM<sites.sensorM)r.error('sites.sensorLargeM','a large ship must be heard at least as far off as a small one');
  for(const [key,rule] of [['capitalTrip',sites.capitalTrip],['explorer',sites.explorer]]) {
    r.number(rule?.minLegs,'sites.'+key+'.minLegs',{positive:true});
    if(!isRange(rule?.offsetM))r.error('sites.'+key+'.offsetM','must be [low, high]');
  }
  share(r,sites.capitalTrip?.guard,'sites.capitalTrip.guard');share(r,sites.explorer?.chance,'sites.explorer.chance');
  for(const key of ['Regular','Rare','Unique'])r.number(sites.capitalOdds?.[key],'sites.capitalOdds.'+key);
  for(const [kind,chance] of Object.entries(sites.rare ?? {}))share(r,chance,'sites.rare.'+kind);
  if(Object.values(sites.rare ?? {}).reduce((sum,value)=>sum+value,0)>1)r.error('sites.rare','the chances add up to more than 1');
  for(const hull of r.array(sites.calls?.hulls,'sites.calls.hulls',{min:1}))r.ref(hull,refs.hullIds,'sites.calls.hulls','hull');
  r.ref(sites.explorer?.hullId,refs.hullIds,'sites.explorer.hullId','hull');
  for(const key of ['rescueCredits','trapGuards','trapArrivalM'])if(!isRange(sites.calls?.[key]))r.error('sites.calls.'+key,'must be [low, high]');
}

export function checkHyperspaceCompany(r,data,refs) {
  const {passing={},guide={},talk={}}=data;
  for(const key of ['everySeconds','aheadM','sideM','overtakenMps'])if(!isRange(passing[key]))r.error('passing.'+key,'must be [low, high]');
  for(const key of ['oncomingShare','greetShare'])share(r,passing[key],'passing.'+key);
  for(const [id,kind] of Object.entries(r.object(passing.kinds,'passing.kinds'))) {
    r.number(kind.weight,'passing.kinds.'+id+'.weight',{positive:true});r.array(kind.names,'passing.kinds.'+id+'.names',{min:1});
    for(const hull of r.array(kind.hulls,'passing.kinds.'+id+'.hulls',{min:1}))r.ref(hull,refs.hullIds,'passing.kinds.'+id,'hull');
  }
  share(r,guide.chance,'guide.chance');share(r,talk.radioChance,'talk.radioChance');
  for(const key of ['lostSeconds','speedMps','goneM'])r.number(guide[key],'guide.'+key,{positive:true});
  for(const key of ['firstSeconds','gapSeconds','againSeconds','minLeftSeconds'])r.number(talk[key],'talk.'+key,{positive:true});
  return r.problems;
}

export function checkHyperspaceVoices(r,data,refs) {
  const ids=new Set();
  const line=(text,path,max=maxLine)=>{r.string(text,path);if(String(text).length>max)r.error(path,'longer than '+max+' characters');};
  const row=(list,name,check)=>r.array(data[list],list,{min:1}).forEach((entry,index)=>{
    const path=list+'.'+(entry.id ?? index);
    r.string(entry.id,path+'.id');if(ids.has(entry.id))r.error(path,'id used twice');ids.add(entry.id);
    if(name)r.array(entry.years,path+'.years',{min:1});
    check(entry,path);
  });
  const lines=(entry,path)=>r.array(entry.lines,path+'.lines',{min:1}).forEach((item,index)=>{r.string(item.speaker,path+'.speaker');line(item.text,path+'.lines.'+index);});
  row('rides',false,(entry,path)=>{r.string(entry.mission,path+'.mission');lines(entry,path);});
  row('radio',true,lines);
  row('logs',true,(entry,path)=>{line(entry.text,path+'.text',maxLog);for(const hull of r.array(entry.hulls,path+'.hulls',{min:1}))r.ref(hull,refs.hullIds,path+'.hulls','hull');});
  row('passing',true,(entry,path)=>line(entry.text,path+'.text'));
  row('hunters',true,(entry,path)=>line(entry.text,path+'.text'));
  row('stranded',true,(entry,path)=>{for(const key of ['call','thanks','robbed'])line(entry[key],path+'.'+key);});
  row('traps',true,(entry,path)=>{for(const key of ['call','reveal'])line(entry[key],path+'.'+key);});
  for(const key of ['call','follow','home'])line(data.explorer?.[key],'explorer.'+key);
  line(data.guide?.text,'guide.text');
  return r.problems;
}

export function checkShadowPassers(r,data,refs) {
  r.ref(data.tier,new Set(Object.keys(captainTiers)),'tier','crew tier');
  for(const kind of ['scout','vessel']) {
    const row=r.object(data[kind],kind);
    r.ref(row.hullId,refs.hullIds,kind+'.hullId','hull');if(row.odds!==undefined)r.weights(row.odds,kind+'.odds');
  }
  for(const key of ['huntSeconds','loseM'])r.number(data[key],key,{positive:true});
  for(const key of ['beyondM','gainMps','topMps'])r.number(data.chase?.[key],'chase.'+key,{positive:true});
  for(const key of ['backOffMps','nearM'])r.number(data.watch?.[key],'watch.'+key,{positive:true});
  for(const key of ['delaySeconds','behindM','sideM','upM','overM','passMps','leaveMps2','awaySeconds'])r.number(data.flyover?.[key],'flyover.'+key,{positive:true});
  return r.problems;
}
