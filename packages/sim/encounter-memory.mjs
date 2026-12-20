import {suppliers} from './faction-benefits.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {civilianLoad} from './civilian-incidents.mjs';

export {isSensitive} from './encounter-stories.mjs';

const faction=id=>Object.hasOwn(suppliers,id)?suppliers[id].name:undefined;
export const rescueStanding=(id,gain)=>(faction(id)??'Faction')+(gain?' +'+gain+' standing':' standing at cap');
export const rescueLoad=lot=>civilianLoad(lot.themeId)??(lot.kind==='cargo'?'Sealed cargo':'Passenger pod');
export const rescueLoadStatus=lot=>rescueLoad(lot)+' aboard · '+(lot.quantity??1)+' hold unit';
const place=id=>systemNames[id]??'the local system';
const adjective={narn:'Narn',centauri:'Centauri',earth:'EarthForce',minbari:'Minbari',
  drazi:'Drazi',ranger:'Ranger',civilian:'civilian'};
const force=id=>adjective[id]??'opposing';
// An editor frames a verified action. Neither side can announce a victory.
const voice={
  narn:{source:'Narn fleet report',credit:'Narn crews singled out',criticism:'Border watch identified'},
  centauri:{source:'Centauri fleet gazette',credit:'The Republic commended',criticism:'The Republic protested interference by'},
  earth:{source:'EarthForce dispatch',credit:'Fleet command credited',criticism:'EarthForce logged the intervention of'},
  minbari:{source:'Minbari fleet record',credit:'The crews expressed their gratitude to',criticism:'The fleet record lists'},
  drazi:{source:'Drazi fleet report',credit:'Drazi captains raised a salute to',criticism:'Drazi lookouts recognised'},
  ranger:{source:'Ranger report',credit:'Rangers acknowledged',criticism:'Ranger observers identified'}
};

// This is a private transmission: names and the side served are appropriate here.
export function fleetThanks(side,enemy,systemId,pilotName){
  const prefix={narn:'Our crews remember your courage',centauri:'The Republic notes your service',
    earth:'Fleet command acknowledges your support',minbari:'Our crews are grateful for your aid',
    drazi:'Our ships saw you stand with us',ranger:'Our crews remember your help'}[side]??'Our crews thank you for your support';
  return `${pilotName||'Captain'}. ${prefix} against ${force(enemy)} ships at ${place(systemId)}.`;
}

// Credit only those who aided the reader's own side. An opponent's pilots are
// never attributed to that side, and neutral readers get no partisan claim.
export function fleetBulletin(effect,readerFaction){
  const fleet=effect?.incident?.fleet;
  if(!Array.isArray(fleet)||!fleet.length)return;
  const own=fleet.filter(row=>row?.side===readerFaction&&faction(row.side)&&faction(row.enemy));
  const opposed=fleet.filter(row=>row?.enemy===readerFaction&&faction(row.side)&&faction(row.enemy));
  const names=rows=>rows.map(row=>row.name).filter(name=>typeof name==='string'&&name.trim()).slice(0,3).join(', ');
  const system=place(effect.systemId),side=own[0]??opposed[0]??fleet[0];
  if(!faction(side?.side)||!faction(side?.enemy))return;
  const headline=`${force(side.side)} and ${force(side.enemy)} ships engage at ${system}`;
  const editorial=voice[readerFaction];
  if(editorial&&(own.length||opposed.length)){
    const lines=[];
    if(own.length)lines.push(`${editorial.credit} ${names(own)||'independent pilots'} for coming to our aid.`);
    if(opposed.length)lines.push(`${editorial.criticism} ${names(opposed)||'independent pilots'} on the side of the opposing fleet.`);
    lines.push('Patrol activity has increased.');
    return {source:editorial.source,headline,body:lines.join(' ')};
  }
  const descriptions=fleet.filter(row=>faction(row?.side)&&faction(row?.enemy)).slice(0,3)
    .map(row=>`${typeof row.name==='string'&&row.name.trim()?row.name:'An independent pilot'} supported ${force(row.side)} ships`);
  return {source:'Regional dispatch',headline,
    body:descriptions.join('. ')+'. Patrol activity has increased.'};
}
