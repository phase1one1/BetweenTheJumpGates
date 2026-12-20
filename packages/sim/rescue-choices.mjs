import {suppliers} from './faction-benefits.mjs';
import {standingOf} from './faction-standing.mjs';
import {transitOffer} from './encounter-transit.mjs';
import {seasonSupply} from './encounter-seasons.mjs';
import {rescueStanding} from './encounter-memory.mjs';
import {civilianIncident} from './civilian-incidents.mjs';

// One pilot settles the transfer. Each other defender can still claim their own fee.
export function rescueOffers(event,pilot,share,world,range){
  const {theme,rescue}=event;
  function offer(action,label,resolution,bonus,faction,standing){
    const credits=share+bonus;
    const amount=Math.min(standing,100-standingOf(pilot.account,faction));
    const handoff=action==='claim'?undefined:theme.kind;
    const payment=credits+' cr'+(standing?' · '+rescueStanding(faction,amount):'');
    return {action:'rescue-'+action,label,credits,faction,amount,resolution,handoff,payment,
      terms:handoff?'Radio handoff · '+payment:payment};
  }
  if(rescue.resolution || !['passenger','cargo'].includes(theme?.kind) || !Object.hasOwn(suppliers,theme.faction))
    return [offer('claim','Payment only','Freighter rescued',0,'civilian',1)];
  const civilian=civilianIncident(theme);
  if(civilian){
    const [label,resolution,standing,faction='civilian']=civilian.referral;
    const referral=offer('faction',label,resolution,0,faction,standing);
    if(civilian.supply){
      referral.localSupply=civilian.supply;
      referral.terms+=' · Cheaper local machine spares';
    }
    const [paidLabel,paidResolution,bonus]=civilian.paid;
    return [referral,offer('paid',paidLabel,paidResolution,bonus,'civilian',0),
      transitOffer(world,pilot,event,share,range)].filter(Boolean);
  }
  const cargo=theme.kind==='cargo',faction=theme.faction;
  const refer=(label,resolution,recipient=faction)=>offer('faction',label,resolution,0,recipient,1);
  const agency=suppliers[faction].name+' liaison';
  let referral=faction==='civilian'?refer(cargo?'Bonded storage':'Relief shuttle',
    cargo?'Port custody accepted the sealed cargo':'Relief shuttle confirmed safe passage'):
    refer(agency,agency+' accepted '+(cargo?'the consignment':'the transfer request'));
  let paid=offer('paid',cargo?'Private auction':'Charter flight',
    cargo?'Broker accepted the sealed lot for auction':'Passengers accepted a sponsored charter',50,'civilian',0);
  let discount;
  switch(theme.id){
    case 'displaced-passengers':
    case 'coriana-refugees':
    case 'telepath-asylum':
      referral=refer('Seek sanctuary','Minbari hosts offered sanctuary to the passengers','minbari');
      break;
    case 'proxima-defectors':
    case 'nightwatch-witness':
      referral=refer('Arrange extraction','Rangers confirmed a rendezvous outside Earth patrol lanes','ranger');
      break;
    case 'shipping-attacks':
    case 'raid-recorder':
      referral=refer('Share evidence','Rangers received a copy of the recording for analysis','ranger');
      paid=offer('paid','Insurer review','A claims adjuster bought a copy of the recording',50,'civilian',0);
      break;
    case 'sealed-research':
      referral=refer('Scan with Earth lab',
        'Lab scan found a jumpgate timing crystal. Its last entry places the missing ship off the beacon route','earth');
      break;
    case 'resistance-courier':
      referral=refer('Resistance relay','Narn couriers took the letters for private delivery','narn');
      paid=offer('paid','Sell hazard map only',
        'Centauri traffic control bought a hazard map. Family names and letters stayed private',30,'centauri',0);
      break;
    case 'league-relief':
      referral=refer('Field hospital',suppliers[faction].name+' medics accepted the shipment');
      discount='Cheaper medicine';
      paid=offer('paid','Export supplies','A private buyer arranged shipment offworld',50,'civilian',0);
      break;
    case 'border-medical':
      referral=refer('Free clinic','The clinic took the supplies for local patients','civilian');
      discount='Cheaper medicine';
      paid=offer('paid','Export supplies','A private buyer arranged shipment offworld',50,'civilian',0);
      break;
    case 'ragesh-seed':
      referral=refer('Seed bank','Centauri growers reserved the seed for next season','centauri');
      discount='Cheaper preserved food';
      break;
    case 'liberation-repairs':
      referral=refer('Rebuild housing','Narn engineers claimed the supplies for a housing block','narn');
      discount='Cheaper machine spares';
      break;
    case 'surrendered-crew':
      referral=refer('Repatriate crew','Earth Alliance transport confirmed passage home','earth');
      break;
  }
  if(discount){
    referral.localSupply=seasonSupply(theme);
    referral.terms+=' · '+discount;
  }
  return [referral,paid,transitOffer(world,pilot,event,share,range)].filter(Boolean);
}
