import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {commodityAboard} from '../../packages/sim/market-cargo.mjs';
import {marketPlanner} from './market-planner.js';
import {marketStandingTerms,supplierStanding} from './vendor-terms.mjs';
import {supplyDispatchText} from '../../packages/sim/supply-dispatch.mjs';
import {button,captureMarketFocus,credits,el,plural,quantityInput,restoreMarketFocus} from './market-dom.js';
import {cargoRows,chooseDestination,holdSummary,oreRow,parseQuantity,rankDestinations,reserveFor,sellEverything,sellRow} from './market-view.mjs';

export {captureMarketFocus,restoreMarketFocus};
const selections = new WeakMap();

export function marketSupplyLines(supplies,rows){
  return (supplies??[]).flatMap(supply=>{
    const row=rows.find(row=>row.id===supply.id);
    if(!row)return [];
    const message=supplyDispatchText(supply);
    if(supply.status!=='shortage')return [message];
    const bid=commodityTotal(row,'sell',1);
    return [message+(bid===null?' · No bid here':' · Current bid '+bid+' cr per lot')];
  });
}

// The player's typed quantities, chosen port and open folds. They outlive every rebuild of the desk.
function selectionFor(desk,port,pilot){
  const previous=selections.get(desk);
  const selection=previous?.portId===port.id?previous:{portId:port.id,view:'goods',pinned:false,sellQty:new Map(),buyQty:new Map(),memo:{},lastOrder:pilot.account.lastOrder};
  // An order went through: the typed quantities were for the old holds and stock.
  if(selection.lastOrder!==pilot.account.lastOrder){selection.lastOrder=pilot.account.lastOrder;selection.sellQty.clear();selection.buyQty.clear();}
  selections.set(desk,selection);
  return selection;
}

// warLine (P5): optional text such as "Front-line shortage: medical supplies (+40%)", built by warMarketLine from state.warEconomy.
// missionPrices is the server's effective multiplier map, so the rows already show war-adjusted prices.
// hooks: {containers(parent,{reserve}):void when sealed containers are sold here, tradePanel(parent):void}.
export function marketDesk(desk,port,pilot,send,stock,missionPrices,zoneQuotes,warLine,state,hooks={}) {
  const rows = commodityRows(port.id,stock,missionPrices,zoneQuotes,state.commercialTerms);
  const selection=selectionFor(desk,port,pilot);
  const root=el(desk,'div',undefined,'market-screen');
  const redraw=()=>{
    const saved=captureMarketFocus();
    root.replaceChildren();
    build();
    restoreMarketFocus(root,saved);
  };

  function build(){
    const a=pilot.account;
    const ranked=rankDestinations({pilot,rows,port,intel:state.marketIntel,routes:state.routes,memo:selection.memo});
    const chosen=chooseDestination(selection,ranked);
    const reserve=reserveFor(pilot,chosen);
    const hasContainers=!!hooks.containers;
    if(!hasContainers)selection.view='goods';

    const title=el(root,'div',undefined,'market-title');
    el(title,'h3',port.services.market.name);
    if(state.commercialTerms)el(title,'small',supplierStanding(state.commercialTerms)+' · '+marketStandingTerms(state.commercialTerms));
    if(hasContainers){
      const views=el(title,'div',undefined,'market-views');
      for(const [view,label] of [['goods','Goods'],['containers','Sealed containers']]){
        const choice=button(views,label);
        choice.dataset.marketFocus='view-'+view;
        choice.setAttribute('aria-pressed',String(selection.view===view));
        choice.onclick=()=>{selection.view=view;redraw();};
      }
    }

    const holds=holdSummary(pilot);
    const free=a.credits-reserve.reserve;
    const money=el(root,'div',undefined,'market-money');
    const stat=(label,value,note,className)=>{
      const box=el(money,'div',undefined,className);
      el(box,'span',label);el(box,'b',value);
      if(note)el(box,'span',note);
      return box;
    };
    stat('Credits',credits(a.credits));
    if(reserve.crews)stat('Held for crew pay',credits(reserve.reserve),
      chosen?plural(reserve.days,'day')+' to '+chosen.record.name+', '+reserve.spareDays+' spare':plural(reserve.days,'day')+' for one jump, '+reserve.spareDays+' spare');
    stat('Free to spend',credits(free),undefined,'free'+(free<0?' bad':''));
    if(a.tradeEscrow?.credits)stat('Reserved in a trade',credits(a.tradeEscrow.credits));
    const hold=stat('Holds',holds.used+' / '+holds.total,undefined,'hold');
    const bar=el(hold,'span',undefined,'bar');
    el(bar,'i').style.width=Math.min(100,holds.total?100*holds.used/holds.total:0)+'%';

    if(selection.view==='containers'){
      hooks.containers(root,{reserve:reserve.reserve});
      return;
    }
    const supplies=state.marketIntel?.stance?.[port.systemId]?.supplies;
    for(const dispatch of marketSupplyLines(supplies,rows))el(root,'p',dispatch,'market-supply-line');
    if(warLine)el(root,'p',warLine,'market-war-line');
    if(a.hires?.some(h=>h.release))el(root,'p','Crews leaving duty are excluded from the load.',undefined).className='market-note';

    const cols=el(root,'div',undefined,'market-cols');
    const left=el(cols,'div',undefined,'market-left');
    sellPanel(left);
    hooks.tradePanel?.(left);
    marketPlanner(cols,{port,pilot,send,rows,selection,ranked,chosen,reserve,state,redraw});
  }

  function sellPanel(parent){
    const a=pilot.account;
    const panel=el(parent,'section',undefined,'market-sell');
    panel.dataset.resultAnchor='sell';
    const head=el(panel,'div',undefined,'market-head');
    el(head,'h2','Your cargo');
    const entries=cargoRows(pilot,rows,port.id);
    const ore=oreRow(pilot,port);
    const everything=sellEverything(pilot,rows,port);
    if(everything){
      const all=button(head,'Sell everything · '+credits(everything.total),'main');
      all.dataset.marketFocus='sellall';
      all.onclick=()=>send(everything.order);
    }
    const escrow=[['Pressure seals',a.tradeEscrow?.crates],['Ore',a.tradeEscrow?.ore]].filter(([,n])=>n>0);
    if(entries.length||ore||escrow.length){
      const table=el(panel,'table',undefined,'market-table market-cargo');
      const header=el(el(table,'thead'),'tr');
      for(const text of ['Aboard','Quantity',''])el(header,'th',text);
      const body=el(table,'tbody');
      const sellLine=(tr,{aboard,name,note,here})=>{
        const label=el(tr,'td');
        el(label,'b',String(aboard));label.append(' '+name);
        const small=el(label,'small');
        if(here>0)el(small,'em',here===aboard?'Bought here':here+' bought here','market-tag');
        if(note)small.append(note);
        return label;
      };
      for(const entry of entries){
        const tr=el(body,'tr');
        tr.dataset.commodity=entry.id;
        if(!entry.accepted){
          sellLine(tr,{aboard:entry.aboard,name:entry.name,here:entry.here,note:''});
          tr.className='mute';
          el(tr,'td',entry.row?'This port is full for now':'Not bought here').colSpan=2;
          continue;
        }
        const first=commodityTotal(entry.row,'sell',1);
        sellLine(tr,{aboard:entry.aboard,name:entry.name,here:entry.here,note:credits(first)+(entry.here?' each':' each at first')+(entry.accepted<entry.aboard?', takes '+entry.accepted+' now':'')});
        const input=quantityInput(el(tr,'td'),{focus:'sell-'+entry.id,label:entry.name+' to sell',value:sellRow(entry,selection.sellQty.get(entry.id)).quantity});
        const sell=button(el(tr,'td'),'Sell');
        const update=()=>{
          const {quantity,total}=sellRow(entry,input.value);
          sell.textContent=total?'Sell '+quantity+' · '+credits(total):'Sell';
          sell.disabled=!total;
          sell.onclick=()=>send({action:'sellCommodity',portId:port.id,commodityId:entry.id,quantity,stock:entry.row.stock,quoteTotal:total});
        };
        input.oninput=()=>{
          const text=input.value.replace(/[^\d]/g,'');
          if(text!==input.value)input.value=text;
          selection.sellQty.set(entry.id,text);
          update();
        };
        update();
      }
      if(ore){
        const tr=el(body,'tr');
        tr.dataset.commodity='ore';
        const label=el(tr,'td');
        el(label,'b',String(ore.aboard));label.append(' Ore');
        if(!ore.price){tr.className='mute';el(tr,'td','Not bought here').colSpan=2;}
        else{
          el(label,'small',credits(ore.price)+' each');
          const input=quantityInput(el(tr,'td'),{focus:'sell-ore',label:'Ore to sell',value:selection.sellQty.get('ore')??ore.aboard});
          const sell=button(el(tr,'td'),'Sell');
          oreSell(input,sell);
        }
      }
      for(const [name,count] of escrow){
        const tr=el(body,'tr',undefined,'mute');
        const label=el(tr,'td');
        el(label,'b',String(count));label.append(' '+name);
        el(tr,'td','Reserved in a player trade').colSpan=2;
      }
      if(a.hires?.length){
        const fold=el(panel,'details',undefined,'market-ships');
        fold.open=selection.foldShips??false;
        fold.ontoggle=()=>{if(fold.isConnected)selection.foldShips=fold.open;};
        el(fold,'summary','Show cargo by ship').dataset.marketFocus='ships';
        el(fold,'div','Captain · '+occupiedHold(a)+' / '+pilot.cargoCapacity);
        for(const hire of a.hires){
          const manifest=Object.entries(commodities.goods).flatMap(([id,good])=>{
            const quantity=commodityAboard(hire,id);
            return quantity?[quantity+' × '+good.name]:[];
          });
          el(fold,'div',[hire.name,occupiedHold(hire)+' / '+hire.capacity,...manifest].join(' · '));
        }
      }
    }else el(panel,'p','Your holds are empty. Pick a destination and load up.',undefined).className='market-hint';
    for(const [id,count] of Object.entries(a.recoveryCargo ?? {})){
      const good=commodities.goods[id];
      if(!good || !count)continue;
      const collect=button(panel,'Collect '+good.name.toLowerCase()+' · '+count+' held');
      collect.disabled=Math.max(0,pilot.cargoCapacity-occupiedHold(a))<good.hold;
      collect.onclick=()=>send({action:'recoverPrize',commodityId:id});
    }
    if (a.recoverySeals) {
      const collect = button(panel,'Collect prize-office crate · '+a.recoverySeals+' held');
      collect.disabled = Math.max(0,pilot.cargoCapacity-occupiedHold(a))===0;
      collect.onclick = ()=>send({action:'recoverPrize'});
    }
    el(panel,'p',undefined,'market-result-slot').dataset.resultSlot='sell';

    function oreSell(input,sell){
      const update=()=>{
        const quantity=parseQuantity(input.value);
        const ok=quantity>0&&quantity<=ore.aboard;
        const total=ok?quantity*ore.price:null;
        sell.textContent=ok?'Sell '+quantity+' · '+credits(total):'Sell';
        sell.disabled=!ok;
        sell.onclick=()=>send({action:'sellMarket',portId:port.id,lines:[],ore:quantity,oreTotal:total});
      };
      input.oninput=()=>{
        const text=input.value.replace(/[^\d]/g,'');
        if(text!==input.value)input.value=text;
        selection.sellQty.set('ore',text);
        update();
      };
      update();
    }
  }
  build();
}
