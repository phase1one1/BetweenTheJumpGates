// A contract as a pilot of one level sees and flies it. When a named captain leads the pack at that level (combat-rank-scaling.mjs), the
// bounty text replaces the title, the reason and the job, and the hail of the raiders' leader is the captain's own. With the pilot's account
// (`contract.rivals`, rivals.mjs) a captain who once got away can lead it instead, and one who is gone never does. The board and the run both use this.
import {bountyAt,contractOpposition,DRIVEN_OFF_PAY} from './combat-rank-scaling.mjs';
import {captainAgain,contractRow,fillText,otherCaptain,varietyContent} from './contract-variety.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {looseRivals,rivalNamed,rivalsOf} from './rivals.mjs';
import {seedPick,seedRoll} from './seed-roll.mjs';
import {perDefinition} from './derived-cache.mjs';

export const RAIDER_TAUNT='raider-taunt';// the hail the captain takes over
export const RIVAL_RETURN=.4;// how many of the contracts that can carry a captain bring back one who got away
/** The job line of a card, with the place it happens. */
export const jobLine=(job,site)=>{const text=job+(site?' Site: '+site.name+'.':'');return text.length>160?text.slice(0,159)+'…':text;};
const withTaunt=(nodes,text)=>Object.fromEntries(Object.entries(nodes).map(([id,node])=>[id,node.hails?.some(hail=>hail.id===RAIDER_TAUNT)
  ?{...node,hails:node.hails.map(hail=>hail.id===RAIDER_TAUNT?{...hail,text}:hail)}:node]));

function rivalFor(definition,level,account){
  const {rivals,captain,epoch}=definition.contract;
  if(!rivals||!captain)return null;
  const open=looseRivals(account).filter(row=>row.contractId!==definition.id&&(row.epoch??-1)<epoch);// not on the board of the same day
  return open.find(row=>row.name===captain.name&&bountyAt(definition,level))??(open.length&&seedRoll(definition.id+':rival')<RIVAL_RETURN?seedPick(open,definition.id+':which'):null);
}
function returnOf(definition,rival){
  const info=definition.contract,last=systemNames[rival.systemId]??rival.systemId,work=systemNames[info.workSystemId]??info.workSystemId,here=systemNames[definition.contact.systemId]??definition.contact.systemId;
  const row=contractRow(varietyContent.premises.rival,{key:definition.id,epoch:info.epoch}),fill=text=>fillText(text,{captain:rival.name,ship:rival.ship,last,work,here});
  const taunt=captainAgain(rival.name,last)??info.captain.taunt;
  const {bounty,...contract}=info;
  return {...definition,title:fill(row.title),premise:fill(row.premise),brief:{...definition.brief,job:jobLine(fill(row.job),info.site)},nodes:withTaunt(definition.nodes,taunt),
    contract:{...contract,captainLed:true,sureGear:true,returning:{systemId:rival.systemId,meetings:rival.meetings??1},
      captain:{name:rival.name,ship:rival.ship,hook:'Escaped from you at '+last+'. The escort is better this time.',taunt}}};
}
// A captain this pilot has already finished is not posted again: somebody else has taken the pack over.
function withoutGone(definition,account){
  const {captain,bounty}=definition.contract;
  if(rivalNamed(account,captain?.name)?.state!=='gone')return definition;
  const next=otherCaptain(definition.id,rivalsOf(account).map(row=>row.name)),{captain:_gone,bounty:_words,...rest}=definition.contract;
  if(!next)return {...definition,contract:rest};
  const swap=text=>text.replaceAll(captain.name,next.name);
  return {...definition,contract:{...definition.contract,captain:next,...(bounty&&{bounty:{...bounty,title:swap(bounty.title),premise:swap(bounty.premise),job:swap(bounty.job)}})}};
}
export const contractEdition=(definition,level,account)=>!definition?.contract||definition.contract.returning?definition:editionFor(definition,level,account);
// Of the account only the rivals are read, so every pilot with the same rivals sees the same edition.
const editionFor=perDefinition((definition,level,account)=>{
  if(definition.contract.rivals){
    const rival=rivalFor(definition,level,account);
    if(rival)return returnOf(definition,rival);
    definition=withoutGone(definition,account);
    // A pack a captain leads says what the job pays if the captain gets away.
    if(contractOpposition(definition,level)[0]?.captain)definition={...definition,brief:{...definition.brief,success:definition.brief.success+' If the captain escapes, the job pays '+Math.round(DRIVEN_OFF_PAY*100)+'%.'}};
  }
  if(!definition.contract.bounty||!bountyAt(definition,level))return definition;
  const {title,premise,job,topic}=definition.contract.bounty,{captain}=definition.contract;
  return {...definition,title,premise,...(topic&&{contract:{...definition.contract,topic}}),brief:{...definition.brief,job},nodes:withTaunt(definition.nodes,captain.taunt)};
},(level,account)=>level+':'+JSON.stringify(rivalsOf(account)));
