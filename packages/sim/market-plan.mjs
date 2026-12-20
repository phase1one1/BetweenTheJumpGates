import {commodityTotal} from './market-quotes.mjs';
import {commodityAboard,marketHolds,originOf} from './market-cargo.mjs';
import config from '../../content/systems/commodities.json' with {type:'json'};

// A previously observed bid alone cannot price the next unit of a large
// shipment. Skip incomplete observations from saves made before bulk quotes.
export const completeQuote=row=>[row.buy,row.sell,row.initialStock].every(n=>Number.isSafeInteger(n)&&n>0);
const intervalSeconds=120;

function candidates(from,to,regular){
  const groups=[];
  for(const row of from){
    const bid=to.find(r=>r.id===row.id);
    if(!bid || !completeQuote(row) || !completeQuote(bid))continue;
    const hold=config.goods[row.id].hold;
    const room=2*bid.initialStock-bid.stock;
    const quota=regular?Math.round(Math.min(row.initialStock,bid.initialStock)*intervalSeconds/600):row.stock;
    const choices=[];
    let last=0;
    for(let quantity=1;quantity<=Math.min(row.stock,room,quota);quantity++){
      const quoteTotal=commodityTotal(row,'buy',quantity);
      const profit=commodityTotal(bid,'sell',quantity)-quoteTotal;
      if(profit<=last)break; // marginal prices only get worse
      choices.push({commodityId:row.id,quantity,stock:row.stock,quoteTotal,profit,room,hold:quantity*hold});
      last=profit;
    }
    if(choices.length)groups.push({hold,choices});
  }
  return groups.sort((a,b)=>b.hold-a.hold);
}

// Current goods occupy one or two hold units. Pack pairs first so the
// leftover single slots on separate ships are never counted as one pair.
// For each hold size keep only the undominated cost/profit combinations.
function leg(from,to,space,cash,regular){
  const capacity=space.reduce((sum,free)=>sum+free,0);
  const paired=space.reduce((sum,free)=>sum+free-free%2,0);
  const groups=candidates(from,to,regular);
  const limited=groups.reduce((sum,g)=>sum+g.choices.at(-1).quoteTotal,0)>cash;
  let best={hold:0,cost:0,profit:0,items:[]};
  let states=[best];
  for(const {hold,choices} of groups){
    const buckets=[];
    const keep=state=>{
      const list=buckets[state.hold]??=[];
      if(list.some(s=>s.profit>=state.profit && (!limited || s.cost<=state.cost)))return;
      for(let i=list.length-1;i>=0;i--)if(list[i].profit<=state.profit && (!limited || list[i].cost>=state.cost))list.splice(i,1);
      list.push(state);
      if(state.profit>best.profit || (state.profit===best.profit && state.cost<best.cost))best=state;
    };
    for(const state of states){
      keep(state);
      for(const item of choices){
        const used=state.hold+item.hold,cost=state.cost+item.quoteTotal;
        if(used>(hold===2?paired:capacity) || cost>cash)break;
        keep({cost,hold:used,profit:state.profit+item.profit,items:[...state.items,item]});
      }
    }
    states=buckets.flat();
  }
  return {...best,cashLimited:limited && best.hold<capacity};
}

// A crew day ends on each jump, on landing, or after 15 minutes of flight,
// so a run needs its outbound duty days (1 + hops) plus one spare day.
// The reserve is held back from spending, never spent: it is not in `net`.
export function crewReserve(pilot,hops=0){
  const crews=(pilot.account.hires??[]).filter(h=>!h.release);
  const days=1+Math.max(0,hops);
  const rate=crews.reduce((sum,h)=>sum+(h.rate??0),0);
  const prepaid=crews.reduce((sum,h)=>sum+(h.remaining>0?h.rate??0:0),0);
  return {crews:crews.length,days,spareDays:1,rate,prepaid,reserve:Math.max(0,(days+1)*rate-prepaid)};
}

// Goods already aboard are sold at the destination first, so they use up
// its demand and lower its price. Goods bought at this very port (verified
// by the hold's marketOrigin) also count their profit towards the plan,
// valued at what they would cost here now. Goods from elsewhere only use demand.
export function destinationWithCargo(pilot,source,destination){
  const aboard=new Map(),here=new Map();
  for(const {owner} of marketHolds(pilot,false)){
    for(const id of Object.keys(config.goods)){
      const count=commodityAboard(owner,id);
      if(!(count>0))continue;
      aboard.set(id,(aboard.get(id)??0)+count);
      const origin=originOf(owner,id);
      if(origin?.quantity===count && origin.portId && origin.portId===pilot.portId)here.set(id,(here.get(id)??0)+count);
    }
  }
  const carried=[];
  const rows=destination.map(bid=>{
    const count=aboard.get(bid.id)??0;
    if(!count||!completeQuote(bid))return bid;
    const take=Math.min(count,Math.max(0,2*bid.initialStock-bid.stock));
    const adjusted={...bid,stock:bid.stock+take};
    const local=Math.min(here.get(bid.id)??0,take);
    const row=source.find(r=>r.id===bid.id);
    if(local&&row&&completeQuote(row)){
      // Elsewhere goods are sold first; the goods bought here take the last of the demand.
      const revenue=commodityTotal(bid,'sell',take)-(take>local?commodityTotal(bid,'sell',take-local):0);
      const cost=commodityTotal({...row,stock:row.stock+local},'buy',local);
      if(revenue!==null&&cost!==null)carried.push({commodityId:bid.id,quantity:local,revenue,cost,profit:revenue-cost});
    }
    return adjusted;
  });
  return {rows,aboard,carried,profit:carried.reduce((n,c)=>n+c.profit,0)};
}

// Reserve each leg's renewals before loading. The first paid day counts
// towards operating cost but never needs to be funded a second time.
export function marketPlan(pilot,source,destination,regular=false,hops=0){
  const free=marketHolds(pilot).filter(h=>!h.owner.release).map(h=>h.free);
  const {days,rate,prepaid,reserve,spareDays}=crewReserve(pilot,hops);
  const hire=2*days*rate;
  const cash=pilot.account.credits;
  const cargo=destinationWithCargo(pilot,source,destination);
  const out=leg(source,cargo.rows,free,Math.max(0,cash-reserve),regular);
  // Every shipped good has a positive margin. Its reverse cannot turn
  // profitable on this arrival because of the bid/ask spread on both ends.
  const back=leg(destination,source,free,Math.max(0,cash+out.profit+cargo.profit-hire+prepaid),regular);
  const capital=Math.max(out.cost+reserve,back.cost+hire-prepaid-out.profit-cargo.profit);
  const profit=out.profit+back.profit+cargo.profit;
  return {out,back,hire,prepaid,reserve,spareDays,outboundDays:days,carried:cargo.carried,days:days*2,capital,profit,net:profit-hire,intervalSeconds};
}
