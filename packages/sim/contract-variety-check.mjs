// Shape check for content/missions/contract-variety.json (run by content-validation.mjs). Returns [{file, path, message, severity}].
// Lengths are measured with the longest real names filled in, because the contract card cuts text that does not fit.
import {systemNames,systemProfiles} from './galaxy-sortie.mjs';
import {storyRowApplies} from './story-conditions.mjs';
import {contractFamilies,fillText} from './contract-variety.mjs';
import {goodsText} from './contract-supply.mjs';
import {siteWeights} from './contract-sites.mjs';

const file='content/missions/contract-variety.json';
export const varietyLimits={title:48,premise:200,job:105,cargo:28,topicTitle:40,topic:240,line:300,tauntWords:25,name:40};
const placeholders={shakedown:['here','work','gang','site'],lair:['here','work','gang','site'],bounty:['here','work','captain'],strike:['here','work','site'],
  convoy:['here','dest','ship'],delivery:['here','dest'],observation:['here','work','site'],supply:['here','goods','order'],favour:['here','work','gang','giver','site'],operation:['here','work','gang','captain'],defence:['here','work','place','gang'],rival:['here','work','captain','ship','last'],
  haulerCall:['ship'],defenceCall:['place'],defenceLost:['place'],defenceThanks:['place'],haulerThanks:['ship'],raiderTaunt:[],convoyCall:['ship','dest'],
  runnerBreaks:['port','gang'],runnerStopped:['port','gang'],runnerGone:['port','gang'],callerSignals:['port','ship','seconds'],callerSilenced:['port','ship'],callerAnswered:['ship'],
  heavyComing:['ship'],heavyWarning:['port','ship'],surrender:[],operationStart:['port','captain','gang','work'],operationHideout:['port','minutes','gang','work'],
  operationCaptain:['port','captain','minutes','gang','work'],siteThanks:['port','work'],operationThanks:['port','captain','gang','work'],again:['last']};
const lineKinds=Object.keys(placeholders).filter(kind=>!contractFamilies.includes(kind)&&kind!=='again');
const lineText=line=>typeof line==='string'?line:line?.text;
const longest=list=>list.reduce((a,b)=>b.length>a.length?b:a,'');
export function checkContractVariety(data,refs){
  const problems=[],add=(path,message)=>problems.push({file,path,message,severity:'error'});
  const text=(value,path,limit)=>{if(typeof value!=='string'||!value.trim()||value.length>limit){add(path,'must be text of 1-'+limit+' characters');return false;}return true;};
  const list=(value,path,least)=>{if(Array.isArray(value)&&value.length>=least)return value;add(path,'must be a list of at least '+least);return [];};
  const ids=(rows,path)=>{const seen=new Set();for(const row of rows){if(!text(row?.id,path+'.id',64))continue;if(seen.has(row.id))add(path+'.'+row.id,'duplicate id');seen.add(row.id);}};
  const cultures=new Set([...Object.values(systemProfiles).map(row=>row.culture),'league','neutral']),sites=new Set(Object.values(siteWeights).flatMap(Object.keys));
  const knownFlag=(flag,path)=>{if(!refs.canonFlags.has(flag))add(path,'unknown canon flag '+flag);};
  // Where, when and at which point of the story a row applies.
  const anchors=(row,path,family)=>{
    if(row.systems!==undefined){
      const keys=row.systems&&typeof row.systems==='object'&&!Array.isArray(row.systems)?Object.keys(row.systems):[];
      if(!keys.length)add(path+'.systems','must name here, work or dest systems');
      for(const key of keys){
        if(!['here','work','dest'].includes(key)||key==='dest'&&!['convoy','delivery'].includes(family)){add(path+'.systems.'+key,'does not exist for '+family);continue;}
        for(const id of list(row.systems[key],path+'.systems.'+key,1))if(!refs.systemIds.has(id))add(path+'.systems.'+key,'unknown system '+id);
      }
    }
    for(const key of ['requires','unless'])if(row[key]!==undefined)knownFlag(row[key],path+'.'+key);
    if(row.unlessAny!==undefined)for(const flag of list(row.unlessAny,path+'.unlessAny',1))knownFlag(flag,path+'.unlessAny');
    if(row.episode!==undefined){
      const [,season]=/^([1-5])x(?:0[1-9]|1\d|2[0-2]) \S/.exec(row.episode)??[];
      if(!season)add(path+'.episode','must look like "1x01 Title"');
      else if(row.minYear!==undefined&&row.maxYear!==undefined&&(2257+ +season<row.minYear||2257+ +season>row.maxYear))add(path+'.episode','season '+season+' is outside the years of the row');
    }
  };
  const limits=(row,path)=>{
    for(const key of ['minYear','maxYear'])if(row[key]!==undefined&&(!Number.isInteger(row[key])||row[key]<2258||row[key]>2262))add(path+'.'+key,'must be a year 2258-2262');
    for(const id of row.cultures??[])if(!cultures.has(id))add(path+'.cultures','unknown culture '+id);
    for(const id of row.sites??[])if(!sites.has(id))add(path+'.sites','unknown site '+id);
  };
  const topics=data?.topics??{};
  for(const [id,topic] of Object.entries(topics)){text(topic?.title,'topics.'+id+'.title',varietyLimits.topicTitle);text(topic?.text,'topics.'+id+'.text',varietyLimits.topic);}
  const knownTopic=(id,path)=>{if(!Object.hasOwn(topics,id))add(path,'unknown topic '+id);};
  // A card of any people, in any year, before and after the events of the story, can say what is going on.
  if(data?.topics!==undefined)for(const culture of [...cultures].filter(Boolean)){
    const path='topicByCulture.'+culture,entries=list(data.topicByCulture?.[culture],path,1);
    for(const entry of entries){knownTopic(entry.topic,path);limits(entry,path);anchors(entry,path,'');}
    for(let year=2258;year<=2262;year++)for(const flags of [{},Object.fromEntries([...refs.canonFlags].map(flag=>[flag,true]))])
      if(!entries.some(entry=>storyRowApplies(entry,{year,flags}))){add(path,'has no topic for some moment of '+year);break;}
  }
  const gangs=list(data?.gangs,'gangs',3),captains=list(data?.captains,'captains',3);
  ids(gangs,'gangs');ids(captains,'captains');
  for(const gang of gangs){const path='gangs.'+gang.id;text(gang.name,path+'.name',varietyLimits.name);limits(gang,path);for(const id of gang.systems??[])if(!refs.systemIds.has(id))add(path+'.systems','unknown system '+id);
    // Four raiders at most, and a second ambush takes other names.
    list(gang.calls,path+'.calls',5).forEach(name=>text(name,path+'.calls',varietyLimits.name));list(gang.frigates,path+'.frigates',2).forEach(name=>text(name,path+'.frigates',varietyLimits.name));}
  if(gangs.filter(gang=>!gang.systems&&!gang.cultures&&gang.minYear===undefined&&gang.maxYear===undefined).length<1)add('gangs','at least one gang must work anywhere, in any year');
  for(const captain of captains){const path='captains.'+captain.id;for(const key of ['name','ship'])text(captain[key],path+'.'+key,varietyLimits.name);text(captain.hook,path+'.hook',200);
    if(text(captain.taunt,path+'.taunt',varietyLimits.line)&&captain.taunt.split(/\s+/).length>varietyLimits.tauntWords)add(path+'.taunt','is longer than '+varietyLimits.tauntWords+' words');}
  const freighters=['cargo','bulk-freighter'].flatMap(hull=>list(data?.haulers?.[hull],'haulers.'+hull,3));
  for(const entry of freighters){text(typeof entry==='string'?entry:entry?.name,'haulers',varietyLimits.name);if(entry?.culture!==undefined&&!cultures.has(entry.culture))add('haulers','unknown culture '+entry.culture);}
  if(!data?.haulers?.cargo?.some(entry=>/^MV /.test(entry?.name??entry)))add('haulers.cargo','needs human names (MV ...) for the ships met in passing');
  const system=longest(Object.values(systemNames)),values={here:system,work:system,dest:system,last:system,port:system+' control',seconds:'75',minutes:'twenty minutes',site:'far side of the planet',place:'the settlement on Coriana VI',giver:'the duty officer',gang:longest(gangs.map(row=>row.name??'')),
    captain:longest(captains.map(row=>row.name??'')),ship:longest(freighters.map(entry=>typeof entry==='string'?entry:entry?.name??''))};
  const filled=(value,kind,path,limit,extra={})=>{
    if(!text(value,path,400))return;
    for(const [,name] of value.matchAll(/\{([^}]*)\}/g))if(!placeholders[kind].includes(name)){add(path,'has no value for {'+name+'}');return;}
    const length=fillText(value,{...values,...extra}).length;
    if(length>limit)add(path,'is '+length+' characters when filled, the limit is '+limit);
  };
  for(const family of contractFamilies){
    const rows=list(data?.premises?.[family],'premises.'+family,3);ids(rows,'premises.'+family);
    if(rows.filter(row=>!['cultures','minYear','maxYear','sites','goods','systems','requires','unless','unlessAny'].some(key=>row[key]!==undefined)).length<3)add('premises.'+family,'needs three rows without limits');
    for(const row of rows){
      const path='premises.'+family+'.'+row.id,goods=longest((row.goods??['drive-coolant','vree-sensor-glass']).map(goodsText));limits(row,path);anchors(row,path,family);if(row.topic!==undefined)knownTopic(row.topic,path+'.topic');
      for(const key of ['title','premise','job'])filled(row[key],family,path+'.'+key,varietyLimits[key],{goods,order:'2 units of '+goods});
      if(family==='delivery')text(row.cargo,path+'.cargo',varietyLimits.cargo);else if(row.cargo!==undefined)add(path+'.cargo','only deliveries carry cargo');
    }
  }
  for(const captain of captains)filled(captain.again,'again','captains.'+captain.id+'.again',varietyLimits.line);
  for(const kind of lineKinds){
    const path='lines.'+kind,lines=list(data?.lines?.[kind],path,2);
    if(!lines.some(line=>!line?.cultures&&!line?.gangs))add(path,'needs a line anyone can say');
    for(const line of lines){
      filled(lineText(line),kind,path,varietyLimits.line);
      for(const id of line?.cultures??[])if(!cultures.has(id))add(path,'unknown culture '+id);
      for(const id of line?.gangs??[])if(!gangs.some(gang=>gang.id===id))add(path,'unknown gang '+id);
    }
  }
  return problems;
}
