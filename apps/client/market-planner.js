import {canLoad,loadRows,loadTotals,neededGoods,parseQuantity,sellsThere,topCards} from './market-view.mjs';
import {commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {button,credits,el,plural,quantityInput,signedCredits} from './market-dom.js';

const time=new Intl.DateTimeFormat(undefined,{timeStyle:'short'});
const dayTime=new Intl.DateTimeFormat(undefined,{dateStyle:'short',timeStyle:'short'});
function seen(at){
  const when=new Date(at);
  return when.toDateString()===new Date().toDateString()?'today, '+time.format(when):dayTime.format(when);
}
// A port in this system needs no jump.
const distance=hops=>hops?plural(hops,'jump'):'this system';
const names=(items,rows)=>items.map(i=>i.quantity+' '+(rows.find(r=>r.id===i.commodityId)?.name??i.commodityId).toLowerCase()).join(', ');

const headings=(parent,plain)=>{
  const head=el(el(parent,'thead'),'tr');
  for(const [text,hide] of [['Goods'],['Costs here'],['Sells there',plain],['Quantity'],['Profit',plain],['']]){
    if(!hide)el(head,'th',text);
  }
};

// "Load for the next port": the destination, what to buy for it and what it leaves for crew pay.
// ctx: {port,pilot,send,rows,selection,ranked,chosen,reserve,state,redraw}
export function marketPlanner(parent,ctx){
  const {pilot,send,rows,selection,ranked,chosen,reserve,redraw}=ctx;
  const panel=el(parent,'section',undefined,'market-load');
  panel.dataset.resultAnchor='load';
  const head=el(panel,'div',undefined,'market-head');
  el(head,'h2','Load for the next port');
  const plain=!chosen;
  if(ranked.length){
    const select=el(head,'select');
    select.setAttribute('aria-label','Trade destination');
    select.dataset.marketFocus='destination';
    for(const entry of ranked){
      const option=el(select,'option',entry.record.name+' ('+signedCredits(entry.plan.net)+')');
      option.value=entry.record.portId;
      option.selected=entry===chosen;
    }
    select.onchange=()=>{selection.destination=select.value;selection.pinned=true;selection.buyQty.clear();redraw();};
    const cards=el(panel,'div',undefined,'market-ports');
    for(const entry of topCards(ranked,chosen)){
      const card=button(cards,undefined);
      card.dataset.marketFocus='port-'+entry.record.portId;
      card.dataset.port=entry.record.portId;
      card.setAttribute('aria-pressed',String(entry===chosen));
      el(card,'b',entry.record.name);
      el(card,'em',signedCredits(entry.plan.net),entry.plan.net>0?'':'bad');
      const small=el(card,'small',distance(entry.hops)+', ');
      el(small,'span',entry.fastFacts.risk,entry.fastFacts.hostile||entry.fastFacts.raiders?'bad':'');
      card.onclick=()=>{selection.destination=entry.record.portId;selection.pinned=true;selection.buyQty.clear();redraw();};
    }
  }else el(panel,'p','Visit another trading post to compare prices and plan a return load.',undefined).className='market-hint';

  if(chosen){
    const {plan,record}=chosen;
    const route=el(panel,'p',undefined,'market-route');
    route.append('Round trip profit'+(plan.hire?' after '+credits(plan.hire)+' crew pay':'')+'. Bring back: '+(names(plan.back.items,rows)||'nothing worth hauling')+'. Prices seen '+seen(record.observedAt)+'.');
    if(chosen.safe)route.append(' Safer route: '+distance(chosen.safeFacts.hops)+', '+chosen.safeFacts.risk+'.');
    if(plan.out.cashLimited||plan.back.cashLimited)route.append(' Available credits limit this load.');
  }

  const {needed,pays,loses}=loadRows({pilot,rows,chosen,typed:selection.buyQty,needed:neededGoods(ctx.state?.missionSystem)});
  const entries=[...needed,...pays,...loses];
  const refs=new Map();
  const buyRow=(body,entry)=>{
    const {row}=entry,tr=el(body,'tr');
    tr.dataset.commodity=row.id;
    const name=el(tr,'td',row.name);
    el(name,'small',row.stock+' in stock'+(row.hold>1?' · takes '+row.hold+' spaces':''));
    // What the next lot really costs: an overstocked port sells below its list price.
    el(tr,'td',credits(entry.buyOne??row.buy));
    if(!plain)el(tr,'td',sellsThere(entry,credits));
    const input=quantityInput(el(tr,'td'),{focus:'buy-'+row.id,label:row.name+' to buy',value:entry.quantity});
    const gain=plain?undefined:el(tr,'td');
    const buy=button(el(tr,'td'),'Buy');
    refs.set(row.id,{entry,input,gain,buy});
    input.oninput=()=>{
      const text=input.value.replace(/[^\d]/g,'');
      if(text!==input.value)input.value=text;
      selection.buyQty.set(row.id,text);
      selection.pinned=true;
      refresh();
    };
  };
  const table=(items,id)=>{
    const t=el(panel,'table',undefined,'market-table');
    if(id)t.dataset.table=id;
    headings(t,plain);
    const body=el(t,'tbody');
    for(const entry of items)buyRow(body,entry);
    return t;
  };
  if(needed.length){
    el(panel,'p','Your mission needs this:',undefined).className='market-hint';
    table(needed,'needed');
  }
  if(pays.length||plain)table(pays,'pays');
  else el(panel,'p','Nothing here earns a profit at '+chosen.record.name+'.',undefined).className='market-hint';
  if(loses.length){
    const fold=el(panel,'details');
    fold.open=selection.foldLoses??false;
    fold.ontoggle=()=>{if(fold.isConnected)selection.foldLoses=fold.open;};
    el(fold,'summary',loses.length+' more good'+(loses.length===1?'':'s')+' that lose money at '+chosen.record.name).dataset.marketFocus='loses';
    const t=el(fold,'table',undefined,'market-table');
    headings(t,plain);
    const body=el(t,'tbody');
    for(const entry of loses)buyRow(body,entry);
  }

  const foot=el(panel,'div',undefined,'market-foot');
  const after=el(foot,'p',undefined,'market-after');
  after.setAttribute('role','status');
  const all=button(foot,'Buy all','main');
  all.dataset.marketFocus='loadall';
  el(panel,'p',undefined,'market-result-slot').dataset.resultSlot='load';

  function refresh(){
    for(const {entry,input,gain,buy} of refs.values()){
      const quantity=parseQuantity(input.value),{row}=entry;
      const cost=quantity>0?commodityTotal(row,'buy',quantity):null;
      const revenue=entry.there&&quantity>0?commodityTotal(entry.there,'sell',quantity):null;
      const item={cost,profit:cost!==null&&revenue!==null?revenue-cost:null};
      entry.quantity=quantity;entry.cost=item.cost;entry.profit=item.profit;
      buy.textContent=item.cost!==null?'Buy '+quantity+' · '+credits(item.cost):'Buy';
      buy.disabled=item.cost===null||item.cost>pilot.account.credits||!canLoad(pilot,row,quantity,item.cost);
      buy.onclick=()=>{
        selection.pinned=true;
        send({action:'buyCommodity',portId:ctx.port.id,commodityId:row.id,quantity,stock:row.stock,quoteTotal:item.cost});
      };
      if(gain){
        gain.textContent=item.profit===null?'':signedCredits(item.profit);
        gain.className=item.profit>0?'good':'bad';
      }
    }
    const totals=loadTotals({pilot,entries,reserve:reserve.reserve});
    after.className='market-after';
    after.replaceChildren();
    const money=reserve.reserve>0;
    if(totals.status==='none')after.textContent='Nothing selected.';
    else if(totals.status==='invalid'){after.className+=' warn';after.textContent='Some quantities are more than the port has or will take.';}
    else if(totals.status==='short'){after.className+=' warn';after.textContent='You are '+credits(-totals.left)+' short for this load.';}
    else if(totals.status==='nofit'){after.className+=' warn';after.textContent='These lots do not fit your holds.';}
    else if(totals.status==='reserve'){after.className+=' warn';after.textContent='This spends '+credits(-totals.spare)+' of your crew pay. A crew you cannot pay leaves and sells its cargo.';}
    else{
      after.append('Leaves ');
      el(after,'b',credits(totals.left));
      after.append(money?': '+credits(reserve.reserve)+' for crew pay, '+credits(totals.spare)+' spare.':'.');
    }
    all.textContent=totals.lots?'Buy all '+totals.lots+' lots · '+credits(totals.cost):'Buy all';
    all.disabled=!totals.lots||totals.status==='short'||totals.status==='nofit'||totals.status==='invalid';
    all.onclick=()=>{selection.pinned=true;send({...totals.order,portId:ctx.port.id});};
  }
  refresh();
  return panel;
}
