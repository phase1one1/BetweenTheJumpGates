import {standingOf,thresholds} from './faction-standing.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';

const first=2,heavy=4;
const ranks={
  [first]:{name:'naval qualification',standing:thresholds.ally},
  [heavy]:{name:'heavy command licence',standing:thresholds.distinguished},
};

const dealer=(systemId,faction,name,officer,yard,venue,qualifications,hulls)=>({
  systemId,faction,name,officer,yard,venue,qualifications,hulls,portId:systemId+'-port',vendor:'naval:'+faction,
});

export const navalDealers=Object.freeze([
  dealer('sol','earth','EarthForce','Commander Mae Calder','Io Transfer Point, Sol','Union Hall Seven',{
    [first]:{template:'convoy',title:'Bring the patrol home',freighter:'Patrol support tender',
      premise:'A patrol tender is limping home. Commander Calder needs an escort to get its crews through the gates.'},
    [heavy]:{template:'convoy',title:'Cover the withdrawal',freighter:'Withdrawal transport',
      premise:'Two commands have given the convoy different orders. Commander Calder asks you to stay with the transport until it reaches safety.'},
  },[[first,thresholds.ally,'olympus','artemis'],[heavy,thresholds.distinguished,'hyperion'],[heavy,100,'omega','nova']]),
  dealer('narn','narn','Narn','Keth’Var','Narn Relief Anchorage','The Open Table',{
    [first]:{template:'delivery',title:'Relief through the blockade',cargo:'Sealed relief stores',
      premise:'Keth’Var needs a pilot to carry sealed relief stores to an outlying berth. Keep the shipment on your ship until you dock.',
      resistancePremise:'Keth’Var is moving relief stores through the resistance network. Carry this sealed shipment to the receiving berth.'},
    [heavy]:{template:'convoy',title:'Cover the evacuation',freighter:'Evacuation transport',
      premise:'Keth’Var needs cover for a transport carrying families out of reach of the fighting.',
      resistancePremise:'Keth’Var is moving civilians out of occupied space. Cover the transport until it reaches the rendezvous.'},
  },[[first,thresholds.ally,'thentus'],[heavy,thresholds.distinguished,'dagkar','tloth'],[heavy,100,'gquan']]),
  dealer('centauri_prime','centauri','Centauri','Commodore Tavio Rell','Centauri Prime Shipyard','The Second Gallery',{
    [first]:{template:'convoy',title:'Escort the House delegation',freighter:'House delegation tender',
      premise:'A House delegation is travelling in a chartered tender. Commodore Rell wants the tender escorted all the way to its rendezvous.'},
    [heavy]:{template:'convoy',title:'Hold the House escort screen',freighter:'House dispatch tender',
      premise:'Commodore Rell needs a captain who will hold the escort screen when raiders try to draw ships out of position.'},
  },[[first,thresholds.ally,'maximus'],[heavy,thresholds.distinguished,'vorchan'],[heavy,100,'octurion']]),
  dealer('minbar','minbari','Minbari','Warleader Dureth','Minbar Shipyard','Civic Reception',{
    [first]:{template:'delivery',title:'Carry the relief stores',cargo:'Sealed relief stores',
      premise:'Warleader Dureth asks you to deliver sealed relief stores to a receiving berth serving displaced crews.'},
    [heavy]:{template:'convoy',title:'Relieve the watch',freighter:'Watch relief transport',
      premise:'Warleader Dureth asks you to escort replacement crews through the gates to a distant watch.'},
  },[[first,thresholds.ally,'torotha'],[heavy,thresholds.distinguished,'tinashi'],[heavy,100,'sharlin']]),
]);

const byPort=new Map(navalDealers.map(dealer=>[dealer.portId,dealer]));
const byVendor=new Map(navalDealers.map(dealer=>[dealer.vendor,dealer]));
export const navalDealer=portId=>byPort.get(portId);
export const navalLicenceLevel=(account,vendor)=>account?.missionLicenses?.[vendor]??0;
export const isNavalLicence=({vendor,level})=>byVendor.has(vendor)&&Object.hasOwn(ranks,level);

export function navalLicenceLabel({vendor,level}){
  const dealer=byVendor.get(vendor);
  return dealer&&ranks[level]?dealer.name+' '+ranks[level].name:'';
}

export function navalDealerEra(portId,{year=2258,flags={}}={}){
  const dealer=navalDealer(portId);
  if(!dealer)return;
  const authority=resolveSystemAuthority(dealer.systemId,{year,flags}).authorityFaction;
  const resistance=dealer.faction==='narn'&&authority!=='narn';
  const earthCivilWar=dealer.faction==='earth'&&year===2261&&!flags['canon.earthLiberated'];
  const issue=resistance?'Centauri occupation has suspended orders for new Narn naval ships.':
    earthCivilWar?'EarthGov has suspended naval orders at Sol during the civil war.':null;
  return {resistance,issue};
}

export function navalQualificationReason(definition,account){
  const level=definition.contract?.navalQualification;
  if(level===undefined)return '';
  const dealer=navalDealer(definition.contact.portId);
  if(!dealer||!Object.hasOwn(ranks,level))return 'This naval qualification is unavailable.';
  const held=navalLicenceLevel(account,dealer.vendor);
  if(held>=level)return 'You already hold this naval licence.';
  if(level===heavy&&held<first)return 'Earn the '+navalLicenceLabel({vendor:dealer.vendor,level:first})+' first.';
  return '';
}

export function navalOfferPath(sale,account){
  const dealer=navalDealer(sale.ports[0]);
  const held=navalLicenceLevel(account,sale.vendor);
  if(held>=sale.level)return '';
  const level=held<first?first:heavy;
  const qualification=dealer.qualifications[level];
  return 'Speak to '+dealer.officer+' in '+dealer.venue+' at '+dealer.yard+'. Complete “'+qualification.title+'” at '+signedStanding(ranks[level].standing)+' standing.';
}

const signedStanding=points=>(points>0?'+':'')+points;

export function navalSaleReason(pilot,sale,era){
  if(!sale.naval)return '';
  const dealer=navalDealer(sale.ports[0]);
  if(pilot.portId!==dealer.portId)return 'Order this hull at '+dealer.yard+'.';
  if(era?.issue)return era.issue;
  const points=standingOf(pilot.account,dealer.faction);
  if(points<sale.minStanding)return dealer.name+' standing +'+sale.minStanding+' required (now '+signedStanding(points)+').';
  return navalOfferPath(sale,pilot.account);
}

export function earnedMissionLicences(run,pilotKey){
  const definition=run.definitionSnapshot;
  if(definition?.contract?.navalQualification&&run.acceptedBy!==pilotKey)return [];
  return definition?.rewards?.licenses??[];
}
