import {factionLabel} from './influence-chart.mjs';

// A hostile mission ship is filed as 'pirate' for the law's purposes. When it flies for a government or a power, say whose it is.
const POWERS=new Set(['earth','centauri','narn','minbari','drazi','ranger','shadow','vorlon']);
export function hostileSide(entity){
  if(entity.legalRole==='pirate'&&entity.faction==='unknown')return 'Unknown · Hostile';
  if(entity.legalRole!=='pirate' || !POWERS.has(entity.faction))return undefined;
  if(entity.shrouded)return 'Hostile';
  return (entity.faction==='earth'?'Earthforce':factionLabel(entity.faction))+' · Hostile';
}

// Keep the contact finder local and bounded so distant traffic does not crowd flight controls.
export const CHAMPION_NOTICE_RANGE=12000;
export function visibleChampions(contacts,pilot){
  if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return [];
  return (contacts??[]).filter(({entity})=>(entity.captainTier==='champion'||entity.championKey)&&!entity.destroyed&&entity.hp!==0&&entity.hull!==0)
    .map(contact=>({...contact,meters:Math.hypot(contact.entity.x-pilot.x,contact.entity.y-pilot.y,contact.entity.z-pilot.z)}))
    .filter(contact=>Number.isFinite(contact.meters)&&contact.meters<=CHAMPION_NOTICE_RANGE)
    .sort((a,b)=>a.meters-b.meters||a.key.localeCompare(b.key));
}
// The navy whose mission the pilot is flying: its warships are no enemy, whoever holds the system (npc-engagement.mjs missionSide).
export const flyingFor=(account,entity)=>!!entity.faction&&account?.missionSide?.faction===entity.faction;
export function championRegistration(entity,account){
  if(entity.bountyContract)return 'Bounty hunter';
  if(entity.hostileNavy)return flyingFor(account,entity)?'Navy warship':'Hostile navy';
  const side=hostileSide(entity);
  if(side)return side;
  return ({civilian:'Protected',pirate:'Pirate',smuggler:'Smuggler'})[entity.legalRole] ?? (entity.championKey?'Pirate':'Unknown status');
}
// What the search for an enemy says: only that there is none, and only while that is true.
export const NO_HOSTILES='No hostile contacts';
export const hostileSearchStatus=(text,contacts)=>text===NO_HOSTILES&&(contacts??[]).some(item=>item.hostile&&!item.practice&&!item.entity.disabled)?'':text;
export function nextChampion(contacts,selectedKey){
  const index=contacts.findIndex(row=>row.key===selectedKey);
  return contacts.length?contacts[(index+1)%contacts.length]:undefined;
}
