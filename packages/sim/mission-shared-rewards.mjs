import {locate,pilotSystemId} from './regional.mjs';
import {travelAuthorized} from './location-access.mjs';
import {withdrawRangerCommission} from './ship-shop.mjs';
import {applyCompactEnds} from './compact-break.mjs';
import {rangerWithdrawalText} from './compact-summary.mjs';
import {canStore,itemMass,storageRequirement} from './outfit-storage.mjs';
import {gradeOfOutfit,hardwareInstance} from './hardware-inventory.mjs';
import {applySignature} from './loot-items.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {settleContactRelationships} from './contact-relationships.mjs';
import {settlePsiMission} from './psi-heat.mjs';
import {memberBaseCredits,settleContractLevel} from './combat-rank-scaling.mjs';
import {recordContractWork} from './local-effects.mjs';
import {settleRival} from './rivals.mjs';
import {settleStanding} from './mission-standing-effects.mjs';
import {applyPull,isGeneratedMission,pullIsEmpty} from './pull.mjs';
import {buildMissionResult,storeMissionResult} from './mission-result.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {SCORE_RULES_VERSION,settleCoop,absentReason} from './contract-score.mjs';
import {awardTrainingXp} from './pilot-training-account.mjs';
import {settleChapterReset} from './pilot-training-resets.mjs';
import {ELITE_RARITY,eliteDesignOfItem} from './elite-uniques.mjs';
import {refreshEliteInstance} from './elite-instances.mjs';
import {earnedMissionLicences} from './naval-commissions.mjs';
import {CHAPTER_UNIQUE_PORT,settleChapterUnique} from './chapter-uniques.mjs';
import {applyGrants,grantMark} from './mission-grants.mjs';
import {applyRoads} from './mission-lanes.mjs';

const seat=pilot=>pilot.legalId || pilot.id;
const copy=value=>structuredClone(value);

// P5: the permits a pilot's own choices staged (effect `permit`), granted at a successful settlement. One compact at a time: a staged
// compact never replaces a different one. Returns the permits granted and any warning. Never throws.
// `pilot` (both settlement paths pass it): a Ranger granted the Shadow compact loses the White Star commission (withdrawRangerCommission).
export function applyPermitChanges(account,changes,pilot){
  const granted=[];let warning='';
  for(const change of changes??[]){
    if(change?.kind!=='permit')continue;
    const patrons=account.patrons??={};
    if(change.permit==='haven'){patrons.haven=true;granted.push('haven');}
    else if(['vorlon','shadow'].includes(change.permit)){
      if(!patrons.compact||patrons.compact===change.permit){patrons.compact=change.permit;granted.push(change.permit);}
      else warning=change.permit+' compact not granted: your existing '+patrons.compact+' compact remains.';
    }
  }
  if(granted.includes('shadow')&&pilot?.account===account){
    try{if(withdrawRangerCommission(pilot))warning=[warning,rangerWithdrawalText].filter(Boolean).join(' ');}
    catch(error){console.error('Ranger commission withdrawal failed:',error?.message??error);}
  }
  return {granted,warning};
}
// rewards.gearWhen: the equipment reward needs this predicate to hold when the run ends (world flags and the run's own record).
export function gearRewardDue(region,run){
  const when=run.definitionSnapshot?.rewards?.gearWhen;
  if(run.drivenOff)return false;// the captain got away with it (rivals.mjs)
  return !when||testMissionPredicate(when,region.missionGraph??{flags:{},completed:[]},run);
}
// rewards.pool: the mission's own list. Alone it follows gearWhen; beside a rewardFamily it is for the runs that earned no family gear.
export function poolRewardDue(region,run){
  const {pool,rewardFamily}=run.definitionSnapshot?.rewards??{};
  return !!pool&&run.stage==='success'&&!region.trainingReplay&&!run.drivenOff&&gearRewardDue(region,run)!==!!rewardFamily;
}
// The entry is chosen once, from the ship and gear the pilot has when the mission ends (a pilot who is away keeps both until they return),
// and stored. A list with nothing left pays its value with the mission's credits, so this runs before the cash is paid.
function settlePool(region,run,pilot,claim,slot){
  const drawn=claim.pool==='due'&&!claim.cashPaid&&region.missionRewardAdapter?.drawPool?.(run,slot.nonce,pilot);
  if(!drawn)return false;
  if(drawn.item){slot.item=copy(drawn.item);claim.itemStatus='pending';claim.pool='drawn';}
  else{claim.poolCredits=drawn.credits;claim.credits+=drawn.credits;claim.pool='paid';}
  return true;
}

// Apply the current catalog's base policy without changing the committed roll.
export function normalizeSharedRewardItem(original){
  if(!original)return null;
  const item=copy(original),fixed=item.sharedRewardRoll;
  if(markedElite(item)){
    if(!validEliteSeal(item))return null;
    const elite=refreshEliteInstance(item);
    if(elite && !Number.isFinite(elite.eliteCooldownSeconds))delete elite.eliteCooldownSeconds;
    return elite??null;
  }
  if(!fixed)return item;
  const grade=item.template==='hardware'&&gradeOfOutfit(item.outfitId);
  // The sealed boost list wins over anything rolled again. An older seal without one: a Rare reads as one boost, a Unique rolls from its id.
  if(grade)Object.assign(item,hardwareInstance(grade,fixed.id,fixed.affixes?{affixes:fixed.affixes}:item.affixes?{affixes:item.affixes}:{mode:grade.rarity==='Unique'?'roll':'legacy'}));
  else applySignature(item);
  const revisedBonus=item.rolledBonus;
  if(Object.hasOwn(fixed,'rolledBonus')&&Number.isFinite(item.stat)&&Number.isFinite(revisedBonus)&&Number.isFinite(fixed.rolledBonus))item.stat+=fixed.rolledBonus-revisedBonus;
  item.id=fixed.id;item.rarity=fixed.rarity;
  if(Object.hasOwn(fixed,'rolledBonus'))item.rolledBonus=fixed.rolledBonus;
  else delete item.rolledBonus;
  item.sharedRewardRoll=copy(fixed);
  return item;
}

const markedElite=item=>item?.rarity===ELITE_RARITY||item?.sharedRewardRoll?.rarity===ELITE_RARITY;
function validEliteSeal(item){
  const fixed=item.sharedRewardRoll;
  return !!eliteDesignOfItem(item)&&(!fixed||fixed.id===item.id&&fixed.rarity===ELITE_RARITY);
}

export function initializeSharedRewards(region,run){
  if(run.rewardV2)return false;
  const adapter=region.missionRewardAdapter;
  if(!adapter?.seed||!adapter?.nonce||!adapter?.draw)throw Error('Shared mission reward adapter unavailable.');
  run.rewardV2={version:2,seed:adapter.seed(),namespace:run.id,slots:{},frozen:null};
  return true;
}

export function admitSharedRewards(region,run,pilots){
  const data=run.rewardV2;if(!data||data.frozen||run.stage!=='active')return false;
  const adapter=region.missionRewardAdapter;if(!adapter?.nonce||!adapter?.draw)throw Error('Shared mission reward adapter unavailable.');
  let changed=false;
  for(const pilot of pilots){
    const key=seat(pilot);if(!key||Object.hasOwn(data.slots,key))continue;
    const nonce=adapter.nonce(),item=adapter.draw(run,nonce,pilot);
    data.slots[key]={nonce,compact:pilot.account.patrons?.compact??null,item:item?copy(item):null,actorBonus:0};changed=true;
  }
  return changed;
}

export function missionTrainingXp(region,run){
  if(region.trainingReplay||run.stage!=='success')return 0;
  const definition=run.definitionSnapshot;
  if(isGeneratedMission(definition))return 40;
  if(definition?.kind==='campaign'){
    const chapter=Number.isInteger(definition.chapter)?Math.max(1,Math.min(5,definition.chapter)):1;
    return 75+25*(chapter-1);
  }
  return definition?.kind==='arc'?60:0;
}

export function finalizeSharedRewards(region,run,finish){
  const data=run.rewardV2;if(!data||data.frozen)return false;
  if(!['success','failure'].includes(run.stage))throw Error('Shared reward outcome is not terminal.');
  if(!finish || !(finish.kind==='atCompletion'||finish.kind==='dock'&&finish.systemId&&finish.portId&&finish.fallback?.systemId&&finish.fallback?.portId))throw Error('Shared reward finish is invalid.');
  const claims={},gear=gearRewardDue(region,run),pool=poolRewardDue(region,run);
  // Co-op rules (runs started with scoreRules): presence decides who is paid; on a generated contract the top scorer alone rolls the gear.
  const keys=Object.keys(data.slots),coop=run.scoreRules===SCORE_RULES_VERSION?settleCoop(region,run,{keys,finish,clock:region.missionGraph?.clock??0}):null;
  const contract=run.definitionSnapshot?.kind==='contract';
  const xp=missionTrainingXp(region,run);
  for(const key of keys){
    const member=run.members.find(entry=>entry.id===key),bonus=data.slots[key].actorBonus??member?.bonusCredits??0,crew=run.sharedBonus??0;
    if(coop&&!coop.present.has(key)){
      claims[key]={credits:0,cashPaid:false,itemStatus:'none',worker:false,workerData:null,personalDone:false,permitsDone:[],finish:{kind:'atCompletion'},absent:absentReason(coop),...(contract&&{coop:coopView(coop,key,false)})};
      continue;
    }
    const amount=memberBaseCredits(run,member)+(run.stage==='success'?crew+bonus:Math.max(0,crew)+Math.max(0,bonus));
    if(!Number.isSafeInteger(amount)||amount<0)throw Error('Shared mission compensation is invalid.');
    const wins=!(coop&&contract)||coop.itemTo===key;
    claims[key]={credits:amount,cashPaid:false,xp,xpPaid:false,itemStatus:run.stage==='success'&&gear&&wins&&data.slots[key].item?'pending':'none',...(pool&&{pool:'due'}),...(coop&&contract&&{coop:coopView(coop,key,run.stage==='success'&&gear&&!!data.slots[coop.itemTo]?.item)}),
      worker:!!member,workerData:member?{reputation:copy(member.reputation??[]),consequences:copy(member.consequences??[]),consents:copy(member.consents??[]),pull:copy(run.pullEarned??null),pullGenerated:isGeneratedMission(run.definitionSnapshot)}:null,personalDone:false,permitsDone:[],finish:copy(finish)};
  }
  data.frozen={outcome:run.stage,choices:run.history.filter(event=>event.choice).map(event=>event.choice),claims};
  return true;
}

// The scores a pilot's result screen shows: the top score, the pilot's own, who rolled the gear.
function coopView(coop,key,gearGoesOut){
  const rows=Object.entries(coop.rows).filter(([id])=>coop.present.has(id)||coop.rows[id].score>0).map(([id,row])=>({id,...row})).sort((a,b)=>b.score-a.score);
  const top=rows[0]??null;
  return {top:top&&{name:top.name,score:top.score},you:coop.rows[key]?.score??0,scores:rows.map(row=>({name:row.name,score:row.score})),itemTo:gearGoesOut&&coop.itemTo?coop.rows[coop.itemTo].name:null,youGetItem:gearGoesOut&&coop.itemTo===key};
}

function usable(region,pilot,location){
  const world=region.get(location.systemId),site=world?.sites.find(entry=>entry.id===location.portId);
  return !!(world&&!world.dockingClosed&&site&&site.kind==='port'&&!site.destroyed&&travelAuthorized(region.missionGraph,pilot.account,world.permit));
}
function resolveFinish(region,pilot,claim){
  const finish=claim.finish;if(finish.kind!=='dock'||finish.fallbackReason)return false;
  if(usable(region,pilot,finish))return false;
  if(!usable(region,pilot,finish.fallback))return false;
  claim.finish={kind:'dock',systemId:finish.fallback.systemId,portId:finish.fallback.portId,
    fallback:copy(finish.fallback),fallbackReason:'Original collection berth is unavailable or inaccessible.'};
  return true;
}
function canCollect(region,pilot,finish){
  if(finish.kind==='atCompletion')return true;
  return usable(region,pilot,finish)&&pilot.docked&&pilot.portId===finish.portId&&locate(region,pilot.id)?.systemId===finish.systemId;
}
function personalReward(region,run,pilot,claim,changes){
  if(!claim.worker)return false;
  const member=run.members.find(entry=>entry.id===seat(pilot))??claim.workerData;
  const rewards=run.definitionSnapshot?.rewards??{},account=pilot.account;let changed=false;
  let receipt=account.missionReceipts?.find(entry=>entry.runId===run.id&&entry.policyVersion===2&&entry.worker===true);
  if(!claim.personalDone){
    const chapter=settleChapterReset(region,run,account);
    if(chapter)claim.skillResetChapter=chapter;
    const unique=settleChapterUnique(region,run,pilot);
    if(unique)claim.chapterUnique=copy(unique);
    if(run.stage==='success')for(const license of earnedMissionLicences(run,seat(pilot))){const licenses=account.missionLicenses??={};licenses[license.vendor]=Math.max(licenses[license.vendor]??0,license.level);}
    const applied=settleStanding(account,run,claim.workerData?.reputation);
    // Late item collection can rebuild the same receipt. Persist the actual
    // amounts in the existing rows, leaving before/after data transient.
    if(claim.workerData)claim.workerData.reputation=applied.map(({faction,amount})=>({faction,amount}));
    changes?.push(...applied);
    const relationships=settleContactRelationships(account,claim.workerData?.consequences,{
      runId:run.id,definition:run.definitionSnapshot,outcome:run.stage,trainingReplay:region.trainingReplay,chapter:region.missionGraph.year-2257,graph:region.missionGraph
    });
    if(relationships.length)claim.relationships=relationships;
    if(claim.worker){recordContractWork(account,run.definitionSnapshot,run.stage);claim.levelChange=settleContractLevel(account,run.definitionSnapshot,run.stage,run)??undefined;}
    settleRival(account,run);
    applyAccessChanges(account,claim.workerData?.consequences);
    settlePsiMission(account,claim.workerData?.consequences,{systemId:pilotSystemId(region,pilot),year:region.missionGraph?.year,flags:region.missionGraph?.flags,runId:run.id});
    // E1: every committed pilot (every worker) gets the run's pull, whoever chose the fork. The applied amount is the settlement result.
    claim.pullApplied=applyPull(account,claim.workerData?.pull,{year:region.missionGraph?.year,generated:claim.workerData?.pullGenerated===true});
    if(run.stage==='success'){
      const staged=applyPermitChanges(account,claim.workerData?.consequences,pilot);
      for(const permit of staged.granted)if(!claim.permitsDone.includes(permit))claim.permitsDone.push(permit);
      if(staged.warning)claim.warning=staged.warning;
      applyRoads(account,claim.workerData?.consequences);
      const given=applyGrants(pilot,claim.workerData?.consequences,{runId:run.id,title:run.title,region});
      if(given.length)claim.granted=given;
    }
    const ended=applyCompactEnds(pilot,claim.workerData?.consequences);// whatever the outcome: it was the pilot's act
    if(ended)claim.warning=[claim.warning,ended].filter(Boolean).join(' ');
    receipt={runId:run.id,missionId:run.definitionId,title:run.title,outcome:run.stage,credits:0,sharedCredits:claim.credits,...(!pullIsEmpty(claim.pullApplied)&&{pull:copy(claim.pullApplied)}),
      choices:copy(run.rewardV2.frozen.choices),...(run.epilogue&&{epilogue:run.epilogue}),...(claim.permitsDone.length&&{permitsGranted:copy(claim.permitsDone)}),...grantMark(claim.granted??[]),qualificationOnly:true,policyVersion:2,worker:true};
    (account.missionReceipts??=[]).push(receipt);claim.personalDone=true;changed=true;
  }
  if(run.stage==='success')for(const permit of rewards.permits??[]){
    if(claim.permitsDone.includes(permit)||!(member.consents??[]).includes(permit))continue;
    const patrons=account.patrons??={};
    if(permit==='haven')patrons.haven=true;
    else if(!patrons.compact||patrons.compact===permit)patrons.compact=permit;
    else{const warning=permit+' compact not granted: your existing '+patrons.compact+' compact remains.';if(claim.warning!==warning){claim.warning=warning;changed=true;}continue;}
    claim.permitsDone.push(permit);(receipt.permitsGranted??=[]).push(permit);delete claim.warning;changed=true;
  }
  return changed;
}

function personalNeedsUpdate(run,pilot,claim){
  if(!claim.worker)return false;
  if(!claim.personalDone)return true;
  if(run.stage!=='success')return false;
  const member=run.members.find(entry=>entry.id===seat(pilot))??claim.workerData;
  for(const permit of run.definitionSnapshot?.rewards?.permits??[]){
    if(claim.permitsDone.includes(permit)||!(member.consents??[]).includes(permit))continue;
    const compact=pilot.account.patrons?.compact;
    if(permit==='haven'||!compact||compact===permit)return true;
    if(claim.warning!==permit+' compact not granted: your existing '+compact+' compact remains.')return true;
  }
  return false;
}

// Read-only gate for callers which would otherwise checkpoint on every tick.
export function sharedClaimCollectible(region,run,pilot){
  if(run.compacted)return false;// a compacted run was fully settled before it was summarised
  const data=run.rewardV2,claim=data?.frozen?.claims[seat(pilot)],slot=data?.slots[seat(pilot)];
  if(!claim||!slot)return false;
  if(claim.absent)return !claim.cashPaid;
  if(claim.pool==='due'&&!claim.cashPaid)return true;
  const finish=claim.finish;
  if(finish.kind==='dock'&&!finish.fallbackReason&&!usable(region,pilot,finish)&&usable(region,pilot,finish.fallback))return true;
  if(claim.personalDone&&personalNeedsUpdate(run,pilot,claim))return true;
  if(!canCollect(region,pilot,finish))return false;
  if(!claim.cashPaid||(!claim.xpPaid && Number.isSafeInteger(claim.xp))||personalNeedsUpdate(run,pilot,claim))return true;
  if(markedElite(slot.item)&&!validEliteSeal(slot.item))return false;
  return claim.itemStatus==='pending'&&(pilot.account.items?.some(item=>item.id===slot.item?.id)||canStore(pilot,slot.item));
}

export function collectSharedRewards(region,run,pilot){
  if(run.compacted)return false;
  const data=run.rewardV2,key=seat(pilot),claim=data?.frozen?.claims[key],slot=data?.slots[key];
  if(!claim||!slot)return false;
  // Absent from the result system: the result screen and the reason, no credits, gear, reputation or pull.
  if(claim.absent){if(claim.cashPaid)return false;claim.cashPaid=true;syncMissionResult(region,run,pilot.account,key,claim,slot);return true;}
  let changed=settlePool(region,run,pilot,claim,slot);
  changed=resolveFinish(region,pilot,claim)||changed;
  if(!canCollect(region,pilot,claim.finish)){
    const personal=claim.personalDone?personalReward(region,run,pilot,claim):false;
    if(personal&&claim.cashPaid)syncMissionResult(region,run,pilot.account,key,claim,slot);
    return personal||changed;
  }
  const account=pilot.account;
  if(!claim.xpPaid && Number.isSafeInteger(claim.xp) && claim.xp>=0){
    claim.xpAwarded=awardTrainingXp(account,claim.xp);claim.xpPaid=true;changed=true;
  }
  if(!claim.cashPaid){
    if(!Number.isSafeInteger(account.credits)||!Number.isSafeInteger(account.credits+claim.credits))throw Error('Shared reward exceeds credit capacity.');
    account.credits+=claim.credits;
    (account.sharedMissionReceipts??=[]).push({runId:run.id,missionId:run.definitionId,title:run.title,outcome:run.stage,credits:claim.credits,...(run.epilogue&&{epilogue:run.epilogue}),policyVersion:2});
    claim.cashPaid=true;changed=true;
  }
  const changes=[];
  changed=personalReward(region,run,pilot,claim,changes)||changed;
  if(claim.itemStatus==='pending'){
    const item=normalizeSharedRewardItem(slot.item);
    if(item){
      if(account.items?.some(existing=>existing.id===item.id)){claim.itemStatus='delivered';changed=true;}
      else if(canStore(pilot,item)){
        (account.items??=[]).push(item);claim.itemStatus='delivered';account.lootReceipt=run.title+' · '+item.rarity+' '+item.name+' received.';
        account.lastLootDelivery=[{id:item.id,title:run.title}];changed=true;
      }
    }
  }
  if(changed)syncMissionResult(region,run,account,key,claim,slot,changes);
  return changed;
}
// E7: the pilot's structured result for a shared run. Rebuilt whenever a part of the claim settles (cash, personal outcome, equipment).
function syncMissionResult(region,run,account,key,claim,slot,changes){
  if(!claim.cashPaid)return;
  const item=claim.itemStatus!=='none'&&slot.item?normalizeSharedRewardItem(slot.item):null;
  const items=item?[{id:item.id,name:item.name,rarity:item.rarity,category:item.category,status:claim.itemStatus==='delivered'?'received':'pending',...(claim.finish.kind==='dock'&&{berth:claim.finish.portId}),...(claim.pool==='drawn'&&{prize:item})}]:[];
  items.push(...copy(claim.granted??[]));
  const unique=claim.chapterUnique;
  if(unique?.item){
    const waiting=account.rewardLedger?.pending.some(entry=>entry.item.id===unique.item.id);
    items.push({id:unique.item.id,name:unique.item.name,rarity:unique.item.rarity,category:unique.item.category,status:waiting?'waiting':'received',berth:CHAPTER_UNIQUE_PORT,prize:unique.item,chapter:unique.chapter});
  }
  const data=claim.workerData,success=run.stage==='success';
  const licenses=claim.worker&&claim.personalDone&&success?earnedMissionLicences(run,key):[];
  const effects=run.effectText?[run.effectText]:[];
  if(!changes?.length){
    const previous=account.missionResults?.find(row=>row.runId===run.id);
    for(const line of previous?.effects??[])if(typeof line==='string'&&line.startsWith('Standing · '))effects.push(line);
  }
  storeMissionResult(account,{...buildMissionResult({run,definition:run.definitionSnapshot,credits:claim.credits,items,licenses,permits:claim.permitsDone,permitWarning:claim.warning??'',
    reputation:claim.worker&&claim.personalDone?(changes?.length?changes:data?.reputation):[],pull:claim.pullApplied,consequences:claim.worker&&claim.personalDone?data?.consequences:[],contractLevel:claim.levelChange,effects,coop:claim.coop,absent:claim.absent,xp:claim.xpAwarded,skillResetChapter:claim.skillResetChapter,poolCredits:claim.poolCredits,chapterCredits:unique?.credits,recordPrize:unique?.held,account,graph:region.missionGraph}),...(claim.relationships?.length&&{relationships:copy(claim.relationships)})});
}

export function sharedClaimView(region,run,pilot){
  const data=run.rewardV2,claim=data?.frozen?.claims[seat(pilot)],slot=data?.slots[seat(pilot)];
  if(!claim||!slot)return null;
  const item=claim.itemStatus!=='none'?normalizeSharedRewardItem(slot.item):null;
  const member=claim.worker&&run.members.find(entry=>entry.id===seat(pilot));
  const pendingPermits=claim.worker&&run.stage==='success'?(run.definitionSnapshot?.rewards?.permits??[]).filter(permit=>!claim.permitsDone.includes(permit)):[];
  const collectionBlocked=claim.finish.kind==='dock'&&!usable(region,pilot,claim.finish)&&!usable(region,pilot,claim.finish.fallback??{});
  let requirement;
  if(!item&&claim.itemStatus==='pending'&&markedElite(slot.item))requirement='Stored Elite equipment failed validation. The claim remains pending for repair.';
  else if(!canCollect(region,pilot,claim.finish))requirement=claim.finish.kind==='dock'?collectionBlocked?'Both collection berths are unavailable or inaccessible.':'Collect automatically at the named berth.':undefined;
  else if(item&&claim.itemStatus==='pending'&&!canStore(pilot,item))requirement=storageRequirement(pilot,item);
  return {runId:run.id,title:run.title,status:run.stage,finish:copy(claim.finish),collectionBlocked,credits:{amount:claim.credits,paid:claim.cashPaid},
    item:{status:claim.itemStatus,...(item&&{name:item.name,rarity:item.rarity,outfitId:item.outfitId,baseOutfitId:item.baseOutfitId,template:item.template,category:item.category,massKg:itemMass(item)})},
    personal:{status:!claim.worker?'none':!claim.personalDone||pendingPermits.length?'pending':'settled',pendingPermits,...(claim.warning&&{warning:claim.warning}),...(claim.pullApplied&&!pullIsEmpty(claim.pullApplied)&&{pull:copy(claim.pullApplied)}),...(member&&{consents:copy(member.consents??[])})},...(requirement&&{requirement})};
}
