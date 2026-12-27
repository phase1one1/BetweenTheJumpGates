// Offer-card brief: what the player must do, how it succeeds or fails and which kinds of risk to expect, derived
// from the mission configuration. Pure helpers shared by the validator, the mission view, the quest guide and tests.
import {systemNames} from './galaxy-sortie.mjs';
import {createRegion} from './regional.mjs';
import {missionEdges as nextOf} from './mission-edges.mjs';
import {sceneOf} from './mission-offers.mjs';
import {missionRewardOdds,rewardFamilies} from './loot-sources.mjs';
import {poolKindsText} from './reward-pool.mjs';
import {combatRanks} from './pilot-record.mjs';
import {navalLicenceLabel} from './naval-commissions.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};

// Flip to true once every authored mission carries a brief: the validator then rejects a definition without one.
export const BRIEF_REQUIRED=true;
export const briefLimits=Object.freeze({job:160,success:160,failure:160,recommend:80,maxRisks:6});
export const riskLabels=Object.freeze({
  'armed-opposition':'Armed opposition possible','lasting-choices':'Choices with lasting consequences','faction-standing':'Faction standing at stake',
  'cargo-inspection':'Cargo inspection','war-lane':'Contested space','time-pressure':'Time pressure','escort-at-risk':'Escort can be lost',
  'legal-exposure':'Legal exposure','psi-attention':'Psi Corps attention'
});
export const riskTags=Object.freeze(Object.keys(riskLabels));
export const FURTHER_ORDERS='Further orders as it unfolds';
const terminals=new Set(['success','failure']);
const plain=(value,limit)=>typeof value==='string'&&value.length>0&&value.length<=limit&&value===value.trim()&&!/\p{Cc}/u.test(value);

// Format problems of one brief. An absent brief is a separate matter (BRIEF_REQUIRED).
export function briefProblems(brief){
  if(!brief||typeof brief!=='object'||Array.isArray(brief))return ['brief must be an object'];
  const problems=[],allowed=['job','success','failure','risks','recommend'];
  for(const key of Object.keys(brief))if(!allowed.includes(key))problems.push('unsupported brief field '+key);
  for(const field of ['job','success','failure'])if(!plain(brief[field],briefLimits[field]))problems.push('brief.'+field+' must be trimmed text of 1-'+briefLimits[field]+' characters');
  if(brief.recommend!==undefined&&!plain(brief.recommend,briefLimits.recommend))problems.push('brief.recommend must be trimmed text of 1-'+briefLimits.recommend+' characters');
  if(!Array.isArray(brief.risks)||brief.risks.length>briefLimits.maxRisks||new Set(brief.risks).size!==brief.risks.length||brief.risks.some(tag=>!riskTags.includes(tag)))problems.push('brief.risks must be a list of distinct known risk tags');
  return problems;
}
export const briefTexts=brief=>brief?[brief.job,brief.success,brief.failure,brief.recommend].filter(value=>typeof value==='string'):[];
export const riskTexts=brief=>(brief?.risks??[]).map(tag=>riskLabels[tag]).filter(Boolean);

// ---- names -------------------------------------------------------------------------------------------------------
let portTable;
function portName(systemId,portId){
  portTable??=new Map([...createRegion()].map(([id,world])=>[id,new Map(world.sites.map(site=>[site.id,site.name]))]));
  // Site names carry a role suffix after a middle dot ("Gorash VII Civilian Anchorage · Shift engineer"); steps use the place alone.
  return (portTable.get(systemId)?.get(portId)??portId).split(' · ')[0];
}
const systemName=id=>systemNames[id]??id;
const effectsOf=node=>[...node.enter??[],...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[])];
function spawnTable(definition){
  const groups=new Map();
  for(const node of Object.values(definition.nodes))for(const effect of effectsOf(node))if(effect.type==='spawn'||effect.type==='transit'){
    const entry=groups.get(effect.group)??{systemId:effect.systemId,ships:[],hostile:false};
    if(effect.type==='spawn'){entry.ships.push(...effect.ships.map(ship=>ship.name).filter(Boolean));entry.hostile||=effect.hostile===true||Boolean(effect.attackGroup)&&effect.hostile!==false;}// a friendly support spawn (hostile:false) is not hostile
    groups.set(effect.group,entry);
  }
  return groups;
}
function cargoTable(definition){
  const lots=new Map();
  for(const node of Object.values(definition.nodes))for(const effect of effectsOf(node))if(effect.type==='cargo'&&!lots.has(effect.id))lots.set(effect.id,effect);
  return lots;
}

// ---- steps -------------------------------------------------------------------------------------------------------
// Plain-text steps for the offer card: the main path from `start` through its objectives up to and including the first
// choice. Nothing past that choice is named. Targets of destroy/disable objectives are never named.
export function buildMissionSteps(definition,{limit=8}={}){
  const groups=spawnTable(definition),cargo=cargoTable(definition),steps=[];
  let here=definition.contact?.systemId;
  const place=systemId=>!systemId?'the marked point':systemId===here?'the marked point in '+systemName(systemId):systemName(systemId);
  const berth=(systemId,portId)=>{const name=portName(systemId,portId);return systemId&&systemId!==here?name+' ('+systemName(systemId)+')':name;};
  const cargoName=id=>cargo.get(id)?.name??'the cargo';
  function describe(item){
    switch(item.type){
      case 'travel':{const systemId=item.systemId??groups.get(item.group)?.systemId,text='Fly to '+place(systemId);if(systemId)here=systemId;return [text];}
      case 'dock':{const text='Dock at '+berth(item.systemId,item.portId)+(item.orLeave?' or leave the system':'');here=item.systemId??here;return [text];}
      case 'deliver':{const text='Deliver '+cargoName(item.cargo)+' to '+berth(item.systemId,item.portId);here=item.systemId??here;return [text];}
      case 'smuggle':{const text=!item.portId?'Bring '+cargoName(item.cargo)+' to '+place(item.systemId)+(item.mustAvoidDetection?' without being detected':''):'Deliver '+cargoName(item.cargo)+' to '+berth(item.systemId,item.portId)+(item.mustAvoidDetection?' without being detected':'');here=item.systemId??here;return [text];}
      case 'supply':{const text='Bring '+item.quantity+' '+(item.commodityId==='ore'?'bulk ore':commodities.goods[item.commodityId]?.name??'supplies')+' to '+berth(item.systemId,item.portId);here=item.systemId??here;return [text];}
      case 'escort':{const names=groups.get(item.group)?.ships??[],saved=definition.rewards?.perSurvivor,extra=saved?.group===item.group?names.length-1:0;// each ship counts, so the line names them all
        const spare=!extra&&names.length>item.minSurvivors&&names.length<4;// more of them than have to get there
        const ship=spare?'at least '+(item.minSurvivors===1?'one':item.minSurvivors)+' of '+names.slice(0,-1).join(', ')+' and '+names.at(-1):(names[0]??'your charge')+(extra>0?' and '+(extra===1?'one more ':extra+' more ')+(saved.noun??'ship')+(extra===1?'':'s'):''),text='Keep '+ship+' safe until it reaches '+place(item.systemId);here=item.systemId??here;return [text];}
      case 'recover':return ['Recover the shipment from the disabled carrier'];
      case 'destroy':case 'disable':case 'down':case 'board':return ['Deal with the threat at '+systemName(groups.get(item.group)?.systemId??here)];
      case 'scan':{const systemId=item.systemId??groups.get(item.group)?.systemId;return ['Observe the contact at '+systemName(systemId??here)];}
      case 'all':return item.objectives.flatMap(describe);
      case 'any':{const options=item.objectives.flatMap(describe);return options.length>1?['Complete any one of: '+options.join('; ')]:options;}
      default:return [];
    }
  }
  const visited=new Set();
  let id=definition.start,more=false;
  while(id&&!terminals.has(id)&&!visited.has(id)&&steps.length<limit){
    visited.add(id);
    const node=definition.nodes[id];
    if(node.objective.type==='choice'){
      // A debrief: the work is done and the pilot reports back, so the step names the place, not a decision.
      const debrief=id!==definition.start&&sceneOf(definition,id);
      if(debrief?.debrief&&(node.choices??[]).every(choice=>terminals.has(choice.next))){steps.push('Report back at '+berth(debrief.systemId,debrief.portId));id=undefined;break;}
      const who=node.speaker?.name??(id===definition.start?definition.contact?.name:undefined);
      const at=id===definition.start&&definition.contact?.portId?' at '+portName(definition.contact.systemId,definition.contact.portId):'';
      steps.push(who?'Talk to '+who+at+' and choose a course':'Choose a course of action');
      more=(node.choices??[]).some(choice=>!terminals.has(choice.next));
      id=undefined;break;
    }
    for(const text of describe(node.objective))if(steps.at(-1)!==text)steps.push(text);
    id=node.onSuccess;
  }
  if(id&&!terminals.has(id))more=true;
  if(more)steps.push(FURTHER_ORDERS);
  return steps;
}

// ---- requirements ------------------------------------------------------------------------------------------------
const standingNames={earth:'Earth',narn:'Narn',centauri:'Centauri',minbari:'Minbari',civilian:'civilian',drazi:'Drazi',ranger:'Ranger'};
export function missionNeeds(definition,{titleOf=id=>id}={}){
  const needs=definition.requirements??{},out=[];
  const min=needs.minYear,max=needs.maxYear;
  if(min!==undefined&&max!==undefined&&min===max)out.push('Only during '+min);
  else{if(min!==undefined&&min>2258)out.push('From '+min);if(max!==undefined&&max<2262)out.push('Until '+max);}
  for(const id of needs.completed??[])out.push('Finish earlier: '+titleOf(id));
  for(const id of needs.resolved??[])out.push('Resolve earlier: '+titleOf(id));
  if(Number.isInteger(needs.rank)&&needs.rank>0)out.push('Combat rank '+(combatRanks[needs.rank]?.name??needs.rank)+' or higher');
  if(needs.standing)out.push('Standing with '+(standingNames[needs.standing.faction]??needs.standing.faction)+' at '+needs.standing.min+' or higher');
  const hold=[...cargoTable(definition).values()].filter(lot=>!lot.register&&Number.isInteger(lot.quantity)).reduce((sum,lot)=>sum+lot.quantity,0);
  if(hold>0)out.push(hold+' free hold unit'+(hold===1?'':'s'));
  // Goods the pilot has to find: say so, with the space they take.
  for(const {objective:item} of Object.values(definition.nodes))if(item.type==='supply'){
    const units=item.quantity*(commodities.goods[item.commodityId]?.hold??1);
    out.push(units+' free hold unit'+(units===1?'':'s')+' for '+item.quantity+' '+(item.commodityId==='ore'?'bulk ore':commodities.goods[item.commodityId]?.name??'supplies')+', which you buy or bring yourself');
  }
  if(definition.brief?.recommend)out.push(definition.brief.recommend);
  return out;
}

// ---- reward line -------------------------------------------------------------------------------------------------
const licenseVendors={centauri_prime:'Centauri',narn:'Narn',minbar:'Minbari',zhabar:'Drazi'};
const permitNames={haven:'technomage haven authorization',vorlon:'Vorlon compact',shadow:'Shadow compact'};
export function rewardLine(rewards={}){
  const parts=[];
  if(Number.isFinite(rewards.credits)&&rewards.credits>0)parts.push(rewards.credits+' cr per pilot');
  if(rewards.perSurvivor?.credits>0)parts.push(rewards.perSurvivor.credits+' cr for each '+(rewards.perSurvivor.beyond?'extra ':'')+(rewards.perSurvivor.noun??'ship')+' saved');
  if(rewards.possibleGear)parts.push('possible gear: '+rewards.possibleGear);// generated combat contracts at a medium or capital tier ("Rare (35 %)")
  // rewards.pool (reward-pool.mjs): the kinds of prize on the mission's own list, never their names.
  const listed=rewards.pool&&(rewards.poolFrom?' from '+rewards.poolFrom:'')+': '+poolKindsText(rewards.pool);
  if(listed)parts.push(rewards.gear==='depends'&&!rewards.rewardFamily?'maybe one thing'+listed+', depending on what you do':'one thing'+listed+' (chance decides)');
  if(rewards.rewardFamily){
    const family=(rewardFamilies[rewards.rewardFamily]??rewards.rewardFamily).toLowerCase();
    const odds=rewards.odds??missionRewardOdds;
    const chance=['Rare','Unique'].filter(name=>odds[name]>0).join(' or ');
    // gear:'depends' (gear-offer.mjs): one way through the mission gives it. The card says that much and no more.
    parts.push(rewards.gear==='depends'?(listed?'or equipment'+(rewards.rewardFamily==='mixed'?'':' ('+family+')')+' of another kind instead':'maybe equipment ('+family+')')+', depending on what you do':family+(chance?' (chance of '+chance+')':''));
  }
  for(const permit of rewards.permits??[])parts.push(permitNames[permit]??permit);
  for(const license of rewards.licenses??[])parts.push(navalLicenceLabel(license)||((licenseVendors[license.vendor]??license.vendor)+' '+(license.level>=4?'advanced':'basic')+' hull licence'));
  return parts.join(' + ').replace(' + or equipment',', or equipment')||(rewards.credits===0?'No credit payment':'Reward set by the issuer');
}

// ---- generated contracts -----------------------------------------------------------------------------------------
// Templated brief from a generated definition's own parameters.
export function generatedBrief(definition){
  const steps=buildMissionSteps(definition);
  const lead=steps.filter(step=>step!==FURTHER_ORDERS)[0]??definition.title;
  const types=new Set(Object.values(definition.nodes).flatMap(node=>[node.objective.type]));
  const fight=types.has('destroy')||types.has('disable')||types.has('down')||types.has('board')||types.has('escort');
  const risks=[];
  if(fight)risks.push('armed-opposition');
  if(types.has('escort'))risks.push('escort-at-risk');
  if(Object.values(definition.nodes).some(node=>node.timeout))risks.push('time-pressure');
  return {
    job:lead.endsWith('.')?lead:lead+'.',
    success:'Complete the task and the contract pays '+(definition.rewards?.credits??0)+' cr.',
    failure:'The contract lapses unpaid.',
    risks,
    ...(fight&&{recommend:'Combat-capable ship recommended'})
  };
}

// ---- spoiler check -----------------------------------------------------------------------------------------------
// Names (ships, speakers, hostile groups) that first appear in a node after the start node. Brief and premise text must
// not contain them. The start node's own opening spawn, speaker, hails and voices are already known to the player.
export function laterNames(definition){
  const known=new Set(),later=new Set(),contact=definition.contact?.name;
  const hostile=spawnTable(definition);
  const add=(set,value)=>{if(typeof value==='string'&&value.trim().length>=4)set.add(value.trim());};
  const collect=(set,effects)=>{
    for(const effect of effects)if(effect.type==='spawn'){
      for(const ship of effect.ships)add(set,ship.name);
      if(hostile.get(effect.group)?.hostile)add(set,effect.group.replace(/[-_]+/g,' '));
    }
  };
  for(const [id,node] of Object.entries(definition.nodes)){
    const set=id===definition.start?known:later;
    collect(set,node.enter??[]);
    if(id===definition.start)collect(later,[...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[])]);
    else collect(later,effectsOf(node));
    add(set,node.speaker?.name);
    for(const hail of node.hails??[])add(set,hail.speaker);
    for(const voice of node.voices??[])add(set,voice.speaker);
  }
  // Somebody the opening scene's own words name is known too: a passenger may speak only once the flight has begun.
  const opening=definition.nodes[definition.start]?.text??'';
  for(const name of [...later])if(known.has(name)||opening.includes(name)||name===contact||contact?.includes(name))later.delete(name);
  return [...later];
}
const escapeRegex=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function spoilerProblems(definition){
  const texts=[definition.premise,...briefTexts(definition.brief)].filter(Boolean),found=[];
  for(const name of laterNames(definition)){
    const pattern=new RegExp('(?<![\\p{L}\\p{N}])'+escapeRegex(name)+'(?![\\p{L}\\p{N}])','iu');
    if(texts.some(text=>pattern.test(text)))found.push(name);
  }
  return found;
}

// Catalog audit: missing briefs, malformed briefs and spoilers. Used by tests and the report.
export function briefAudit(definitions){
  const missing=[],invalid=[],spoilers=[];
  for(const definition of definitions){
    if(!definition.brief)missing.push(definition.id);
    else{const problems=briefProblems(definition.brief);if(problems.length)invalid.push({id:definition.id,problems});}
    const names=spoilerProblems(definition);if(names.length)spoilers.push({id:definition.id,names});
  }
  return {total:definitions.length,missing,invalid,spoilers};
}
