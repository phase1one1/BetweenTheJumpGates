import {contactPrograms,seedContactConfidence,advanceContactConfidence,confidenceBand} from './contact-confidence.mjs';
import {accountConsequences,applyContactChanges,contactAvailable,contactById} from './consequences.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';

const validObject=value=>value&&typeof value==='object'&&!Array.isArray(value);
const maxStoryOutcomes=48;
const storyKey=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(id);
const recordOf=(account,id)=>account.consequences?.contacts?.[id];

export function migrateContactRelationships(account){
  if(!validObject(account))return;
  for(const [id,program] of Object.entries(contactPrograms)){
    const worked=account.contractsDone?.[program.issuer];
    if(!recordOf(account,id)&&Number.isSafeInteger(worked)&&worked>0)applyContactChanges(account,[{contactId:id}]);
    const record=recordOf(account,id);
    if(validObject(record)){
      record.confidence=seedContactConfidence(record,worked);
      if(record.routineConfidence!==undefined){
        const old=record.routineConfidence;
        record.routineConfidence=Object.fromEntries([1,2,3,4,5].filter(chapter=>Number.isInteger(old?.[chapter])&&old[chapter]>0).map(chapter=>[chapter,Math.min(24,old[chapter])]));
      }
      if(record.relationshipOutcomes!==undefined){
        record.relationshipOutcomes=Object.fromEntries(Object.entries(validObject(record.relationshipOutcomes)?record.relationshipOutcomes:{}).filter(([key,value])=>storyKey(key)&&value===true).slice(0,maxStoryOutcomes));
      }
    }
  }
}

export function confidenceOf(account,id){
  return seedContactConfidence(recordOf(account,id),account.contractsDone?.[contactPrograms[id]?.issuer]);
}

export function settleContactRelationships(account,changes,{runId,definition,outcome,trainingReplay,chapter,graph}={}){
  const before=new Map();
  for(const row of changes??[])if(Object.hasOwn(contactPrograms,row?.contactId))before.set(row.contactId,confidenceOf(account,row.contactId));
  applyContactChanges(account,changes,{runId});
  for(const [id,score] of before){
    const record=recordOf(account,id);
    if(record)record.confidence=score;
  }
  if(trainingReplay)return [];
  const contract=definition?.contract;
  if(!contract)return describeRelationshipChanges(account,applyStoryConfidence(account,changes,definition?.id),graph);
  if(outcome!=='success')return [];
  const found=Object.entries(contactPrograms).find(([id,program])=>program.portId===contract.port&&
    (contract.relationship===id||program.issuer===contract.issuer?.id));
  if(!found)return [];
  const [id]=found;
  const contacts=accountConsequences(account).contacts;
  if(!contacts[id])applyContactChanges(account,[{contactId:id}],{runId});
  const record=contacts[id];
  if(!record)return [];
  record.confidence=confidenceOf(account,id);
  if(contract.relationship===id)return describeRelationshipChanges(account,applyStoryConfidence(account,[{contactId:id,confidence:24}],specialistKey(id)),graph);
  if(contract.favour)return [];
  const oldBand=confidenceBand(record.confidence);
  const newBand=confidenceBand(advanceContactConfidence(record,{routine:true,chapter:contract.relationshipChapter??chapter}));
  return oldBand===newBand?[]:describeRelationshipChanges(account,[{contactId:id,name:contactById(id).name,before:oldBand,after:newBand}],graph);
}

export function applyStoryConfidence(account,changes,definitionId){
  if(!storyKey(definitionId))return [];
  const deltas=new Map();
  for(const change of changes??[]){
    if(!Object.hasOwn(contactPrograms,change?.contactId))continue;
    const delta=change.confidence??(change.remember==='+'?24:change.remember==='-'?-24:0);
    if(![24,-24,-40].includes(delta))continue;
    deltas.set(change.contactId,(deltas.get(change.contactId)??0)+delta);
  }
  const result=[];
  for(const [id,delta] of deltas){
    const record=recordOf(account,id);
    if(!validObject(record))continue;
    const outcomes=(record.relationshipOutcomes??={});
    if(Object.hasOwn(outcomes,definitionId)||Object.keys(outcomes).length>=maxStoryOutcomes)continue;
    outcomes[definitionId]=true;
    const before=confidenceOf(account,id);
    record.confidence=before;
    const after=advanceContactConfidence(record,{delta:Math.max(-120,Math.min(120,delta))});
    if(confidenceBand(before)!==confidenceBand(after))result.push({contactId:id,name:contactById(id).name,before:confidenceBand(before),after:confidenceBand(after)});
  }
  return result;
}

const specialistKey=id=>`specialist-${id.replaceAll('_','-')}`;
export function contactWorkBlock(account,id,year){
  if(!Object.hasOwn(contactPrograms,id)||year!==undefined&&!contactAvailable(id,year))return 'This contact is unavailable.';
  if(confidenceOf(account,id)<20)return 'Reach Recommended with '+contactById(id).name+'.';
  return '';
}

export function contactEndorsement(account,id,graph={}){
  const entry=Object.entries(contactPrograms).find(([,program])=>program.endorsement?.id===id);
  if(!entry)return undefined;
  const [contactId,program]=entry;
  const {id:offerId,kind,label,systemId,portId,faction,factionLabel,minStanding,issuerAuthority,vendor,level}=program.endorsement;
  const row={id:offerId,kind,label,contactId,systemId,portId};
  const withState=(state,reason)=>({...row,state,reason});
  if(kind==='license'&&(account.missionLicenses?.[vendor]??0)>=level)return withState('owned','You already hold this license.');
  if(graph.year!==undefined&&!contactAvailable(contactId,graph.year))return withState('unavailable','This contact is unavailable in the current year.');
  if(issuerAuthority&&resolveSystemAuthority(systemId,graph).authorityFaction!==issuerAuthority)return withState('unavailable','The local dealer cannot issue this license under the current authority.');
  if((account.localHeat?.[systemId]??0)>=2)return withState('unavailable','Local warrant: dealer services suspended.');
  if(confidenceOf(account,contactId)<45)return withState('requirements','Reach Trusted with '+contactById(contactId).name+'.');
  if((account.missionStanding?.[faction]??0)<minStanding)return withState('requirements',`Reach ${factionLabel} standing ${minStanding}.`);
  return withState('available',kind==='license'?'Apply at the authorized dealer.':'Eligible for private stock. Check the Outfitter for availability.');
}

export function contactRelationshipView(account,id,graph={}){
  if(!Object.hasOwn(contactPrograms,id))return undefined;
  const program=contactPrograms[id],score=confidenceOf(account,id),band=confidenceBand(score);
  const reason=contactWorkBlock(account,id,graph.year),specialistDone=recordOf(account,id)?.relationshipOutcomes?.[specialistKey(id)]===true;
  const progress=!specialistDone&&score<45
    ? (score+24>=45?'Complete this to reach Trusted with '+contactById(id).name+'.':'Complete this to earn confidence toward Trusted.')
    : 'Private work available at the venue.';
  const opportunities=[{id:`work-${id}`,kind:'work',label:program.work,state:reason?'requirements':'available',reason:reason||progress,systemId:program.systemId,portId:program.portId}];
  if(program.endorsement)opportunities.push(contactEndorsement(account,program.endorsement.id,graph));
  return {band,opportunities};
}

export function applyContactLicense(pilot,id,systemId,graph){
  const view=contactEndorsement(pilot.account,id,graph);
  if(view?.kind!=='license')return 'That endorsement is unavailable.';
  if(!pilot.docked||systemId!==view.systemId||pilot.portId!==view.portId)return 'Apply in person at the authorized dealer.';
  if(view.state!=='available')return view.reason;
  const {vendor,level}=contactPrograms[view.contactId].endorsement;
  (pilot.account.missionLicenses??={})[vendor]=level;
  return `${view.label} issued. The normal price and pilot level requirements still apply.`;
}

export function contactOutfitIds(pilot,systemId,graph){
  return Object.values(contactPrograms).flatMap(({endorsement:offer})=>
    offer?.kind==='outfit'&&offer.systemId===systemId&&offer.portId===pilot.portId&&contactEndorsement(pilot.account,offer.id,graph).state==='available'?[offer.outfitId]:[]);
}

export function describeRelationshipChanges(account,rows,graph){
  return rows.map(row=>{
    const view=contactRelationshipView(account,row.contactId,graph);
    const next=(row.after==='trusted'&&view?.opportunities.find(opportunity=>opportunity.kind!=='work'))||view?.opportunities[0];
    const text=row.after==='wary'?'Private work and sponsorship are withheld.':next?`${next.label}. ${next.reason}`:'';
    return {...row,text};
  });
}
