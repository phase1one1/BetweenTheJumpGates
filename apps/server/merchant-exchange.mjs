import {randomUUID} from 'node:crypto';
import {activeFleetContacts} from '../../packages/sim/faction-fleet.mjs';
import {holdMerchant,merchantAvailable,merchantRange,merchantStock,releaseMerchant} from '../../packages/sim/merchant-market.mjs';

const empty=()=>({credits:0,crates:0,ore:0,commodities:{},items:[]});
function goods(stock,n) {
  const lot=empty();
  if(stock.id==='pressure-seals')lot.crates=n;else lot.commodities[stock.id]=n;
  return lot;
}
const cash=n=>({...empty(),credits:n});

export function createMerchantExchange(seat,commit,afterExchange){
  const sessions=new Map(),reserved=new Map();
  function availability(self,world,craft) {
    if(!self || self.world!==world || self.p.docked || self.p.jump || self.p.disabled || self.p.trainingRecoverySeconds ||
      !activeFleetContacts(world).includes(craft))return 'Merchant contact lost.';
    const wave=world.fleetWaves.find(group=>group.members.includes(craft));
    if(!wave || !merchantAvailable(wave,craft))return 'The merchant is unable to trade while fighting, fleeing or in transit.';
    if(Math.hypot(self.p.x-craft.x,self.p.y-craft.y,self.p.z-craft.z)>merchantRange)return 'Approach within '+merchantRange+' m for cargo transfer.';
    if(self.p.speed>50)return 'Slow to 50 m/s or less for cargo transfer.';
    return '';
  }
  function close(id,message) {
    const session=sessions.get(id);
    if(!session)return;
    releaseMerchant(session.craft);
    reserved.delete(session.craft);sessions.delete(id);
    const self=seat(id);
    if(self)self.p.account.exchangeReceipt=message;
  }
  function ledger(stock){
    return {cargoCapacity:stock.capacity*stock.hold,account:{
      credits:stock.funds,crates:stock.id==='pressure-seals'?stock.stock:0,
      commodityCargo:stock.id==='pressure-seals'?{}:{[stock.id]:stock.stock},
    }};
  }
  function totals(self,view){
    const stock=view.merchant;
    return [afterExchange(self.p,view.give,view.ask),afterExchange(ledger(stock),view.ask,view.give)];
  }
  function resetQuote(view,stock){
    view.revision++;view.merchant=stock;view.give=empty();view.ask=empty();view.approvals={};
  }
  return {
    view:id=>sessions.get(id)?.view,
    close,
    expire(){for(const [id,{world,craft,view}] of sessions){
      const reason=availability(seat(id),world,craft);
      if(reason || Date.now()>=view.expires)close(id,reason || 'Merchant trade expired.');
    }},
    hail(id,target){
      const self=seat(id),world=self?.world;
      const craft=world && activeFleetContacts(world).find(c=>c.id===target);
      const reason=craft ? availability(self,world,craft) : 'This ship is unavailable for trade.';
      if(reason)return {ok:false,line:reason};
      if(reserved.has(craft))return {ok:false,line:'The merchant is transferring cargo for another pilot.'};
      const stock=merchantStock(world,craft);
      if(!stock)return {ok:false,line:'This ship has no commercial manifest for the local market.'};
      const view={kind:'merchant',id:randomUUID(),from:id,to:craft.id,sender:self.p.name,recipient:craft.name,
        revision:1,give:empty(),ask:empty(),approvals:{},merchant:stock,expires:Date.now()+120000};
      sessions.set(id,{world,craft,view});reserved.set(craft,id);holdMerchant(craft,view.expires);
      self.p.account.exchangeReceipt='';
      return {ok:true,line:'Holding position for cargo transfer. Review our manifest.'};
    },
    order(id,request){
      const session=sessions.get(id),self=seat(id);
      if(!session || !self)return;
      const {craft,world,view}=session;
      if(view.id!==request.id)return;
      if(request.action==='cancel')return close(id,'Merchant trade cancelled.');
      const fail=line=>{self.p.account.exchangeReceipt=line;};
      const reason=availability(self,world,craft);
      if(reason || Date.now()>=view.expires)return close(id,reason || 'Merchant trade expired.');
      if(request.revision!==view.revision)return fail('Quote changed. Review the current price.');
      const live=merchantStock(world,craft);
      if(!live)return close(id,'The merchant has withdrawn its manifest.');
      if(JSON.stringify(live)!==JSON.stringify(view.merchant)){
        resetQuote(view,live);return fail('The merchant’s stock or cash changed. Request a new quote.');
      }
      if(['quote-buy','quote-sell'].includes(request.action)){
        const n=request.quantity,buying=request.action==='quote-buy';
        if(!Number.isSafeInteger(n) || n<1 || n>live.capacity)return fail('Choose a whole number within the ship’s hold capacity.');
        const give=buying?cash(n*live.ask):goods(live,n),ask=buying?goods(live,n):cash(n*live.bid);
        const [player,merchant]=totals(self,{merchant:live,give,ask});
        if(!player || !merchant)return fail('Insufficient stock, credits or free cargo space for that quantity.');
        Object.assign(view,{give,ask,revision:view.revision+1,approvals:{[craft.id]:true},expires:Date.now()+120000});
        holdMerchant(craft,view.expires);return;
      }
      if(request.action!=='approve' || !view.approvals[craft.id])return;
      const [player,merchant]=totals(self,view);
      if(!player || !merchant){resetQuote(view,live);return fail('Inventory changed. Request a new quote.');}
      const original=self.p.account;
      self.p.account=player;craft.creditStock=merchant.credits;
      craft.cargoStock=live.id==='pressure-seals'?merchant.crates:merchant.commodityCargo[live.id];
      const receipt='Exchange completed with '+craft.name+'.';
      player.exchangeReceipt=receipt;
      try {commit?.();}catch{
        self.p.account=original;craft.cargoStock=live.stock;craft.creditStock=live.funds;
        return fail('Cargo transfer could not be saved. Review the quote and try again.');
      }
      close(id,receipt);
    },
  };
}
