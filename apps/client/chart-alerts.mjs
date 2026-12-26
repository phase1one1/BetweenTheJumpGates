import {routeLengthMilli,MILLI} from '../../packages/sim/hyperspace.mjs';
import {factionLabel} from './influence-chart.mjs';
import {routeExposure} from './chart-routes.mjs';
import {supplyDispatchText} from '../../packages/sim/supply-dispatch.mjs';

const distance=path=>(routeLengthMilli(path)/MILLI).toFixed(1)+' LU';
export function courseAdvice({path,fast,safer,names,stances,avoiding}){
  const {via,arrival}=routeExposure(path,stances),messages=[];
  if(via.length){
    const first=via[0];
    messages.push('First hostile drop-out · '+names[first]+' — '+stances[first].reason+'. Stay in hyperspace to pass through.');
  }
  if(arrival)messages.push('Hostile arrival at '+names[arrival]+'. Changing lanes cannot avoid its patrols.');
  const count=idPath=>routeExposure(idPath,stances).via.length;
  let action='';
  if(avoiding)action='Shortest · '+distance(fast);
  else if(safer.length&&count(safer)<count(fast)){
    action='Avoid '+(count(fast)-count(safer))+' hostile '+(count(fast)-count(safer)===1?'exit':'exits')+' · '+distance(safer);
  }else if(via.length)messages.push('No route has fewer hostile exits.');
  return {action,warning:messages.join(' '),distance:path.length>1?distance(path):''};
}

export function chartReports(row){
  const lines=[],report=row?.report,changes=row?.changes;
  if(row?.berthDenied)lines.push('Docking refused · Hail port control anywhere in the system to negotiate one landing. Offers start at 100 cr. Babylon 5 offers a recovery survey.');
  if(report){
    const traffic=report.strength?report.strength+' naval '+(report.strength===1?'escort':'escorts')+' on station':
      report.patrol?'navy ships on station':'no navy ships reported';
    if(report.battle)lines.push('Live fleet engagement · Intervention may change your standing with both sides.');
    if(report.market)lines.push(report.market);
    lines.push(factionLabel(report.navy)+' dispatch · '+traffic+(report.raiders?' · Raider activity reported.':'.'));
  }
  if(changes){
    if(changes.contribution)lines.push('Your contribution · '+changes.contribution+'.');
    const items=[];
    if(changes.security)items.push(changes.security>0?'More patrols expected':'More raiders expected');
    for(const {name,pct} of changes.prices)items.push(name+' '+(pct>0?'+':'')+pct+'%');
    lines.push('Local changes · '+items.join(' · ')+(changes.next===undefined?'. Lasts until the year ends.':'. Next change in '+changes.next+' contract '+(changes.next===1?'cycle':'cycles')+
      (changes.minutes?' or '+changes.minutes+' min, whichever comes first.':'.')));
  }
  return lines;
}

export function chartSupplyText(supply){
  const {quote}=supply;
  return supplyDispatchText(supply)+(quote?' · '+quote.portName+' bids '+quote.bid+' cr per lot':'');
}
