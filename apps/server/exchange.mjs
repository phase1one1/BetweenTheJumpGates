import {storageChangeAllowed} from '../../packages/sim/outfit-storage.mjs';
import {tradeHelm,manualHelm} from '../../packages/sim/trade-rendezvous.mjs';
import {randomUUID} from 'node:crypto';
import {canReceiveHardware} from '../../packages/sim/hardware-inventory.mjs';
import {canTradeStoredItem} from '../../packages/sim/property-protection.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import market from '../../content/systems/commodities.json' with {type:'json'};
import {createMerchantExchange} from './merchant-exchange.mjs';
import {readBondedStorage,validBondedStorage,bondedStorageConfig as storageConfig} from '../../packages/sim/bonded-storage-state.mjs';

const amounts=['credits','crates','ore'];
const empty=()=>({credits:0,crates:0,ore:0,commodities:{},items:[],itemSources:{}});
const quantity=n=>Number.isSafeInteger(n) && n>=0;
const hasGoods=b=>b.crates>0 || b.ore>0 || b.items.length>0 || Object.keys(b.commodities).length>0;
const hasValue=b=>b.credits>0 || hasGoods(b);
// Bonded items move between guild custody accounts, so only ship items and cargo need a meeting.
const needsMeeting=b=>b.crates>0 || b.ore>0 || b.items.some(i=>(b.itemSources?.[i.id]??'ship')==='ship') || Object.keys(b.commodities).length>0;

function readBundle(raw,pilot) {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))return null;
  const lot=empty();
  for(const k of amounts){
    const n=raw[k]??0;
    if(!quantity(n) || n>(pilot.account[k]??0))return null;
    lot[k]=n;
  }
  const cargo=raw.commodities??{};
  if(typeof cargo!=='object' || Array.isArray(cargo))return null;
  for(const [id,n] of Object.entries(cargo)){
    if(!Object.hasOwn(market.goods,id) || id==='pressure-seals' || !quantity(n) || n>(pilot.account.commodityCargo?.[id]??0))return null;
    if(n)lot.commodities[id]=n;
  }
  if(raw.itemRefs!==undefined&&raw.itemIds!==undefined)return null;
  const refs=raw.itemRefs??(Array.isArray(raw.itemIds??[])?(raw.itemIds??[]).map(id=>({id,source:'ship'})):null);
  if(!Array.isArray(refs)||refs.length>64||refs.some(ref=>!ref||typeof ref!=='object'||Array.isArray(ref)||Object.keys(ref).some(k=>!['id','source'].includes(k))||typeof ref.id!=='string'||ref.id.length>180||!['ship','bonded'].includes(ref.source))||new Set(refs.map(ref=>ref.id)).size!==refs.length)return null;
  for(const {id,source} of refs){
    if(source==='bonded'&&!validBondedStorage(readBondedStorage(pilot.account)))return null;
    const item=(source==='bonded'?pilot.account.bondedStorage?.items:pilot.account.items)?.find(e=>e.id===id);
    if(!canTradeStoredItem(pilot,item,source))return null;
    lot.items.push(structuredClone(item));
    lot.itemSources[id]=source;
  }
  return lot;
}
function affordable(lot,pilot){
  const checked=readBundle({credits:lot.credits,crates:lot.crates,ore:lot.ore,commodities:lot.commodities,itemRefs:lot.items.map(i=>({id:i.id,source:lot.itemSources?.[i.id]??'ship'}))},pilot);
  return checked && JSON.stringify(checked.items)===JSON.stringify(lot.items);
}
const custodyFee=(bundle,destination)=>destination==='bonded'?(bundle.items??[]).filter(item=>(bundle.itemSources?.[item.id]??'ship')==='ship').length*storageConfig.custodyFeeCr:0;
function afterExchange(pilot,give,receive,destination='ship'){
  if(!['ship','bonded'].includes(destination)||!validBondedStorage(readBondedStorage(pilot.account)))return null;
  const a={...pilot.account,commodityCargo:{...pilot.account.commodityCargo}};
  for(const k of amounts){
    a[k]=(a[k]??0)-give[k]+receive[k];
    if(!quantity(a[k]))return null;
  }
  for(const [id,n] of Object.entries(give.commodities)){
    a.commodityCargo[id]=(a.commodityCargo[id]??0)-n;
    if(!quantity(a.commodityCargo[id]))return null;
  }
  for(const [id,n] of Object.entries(receive.commodities)){
    a.commodityCargo[id]=(a.commodityCargo[id]??0)+n;
    if(!quantity(a.commodityCargo[id]))return null;
  }
  const removed=new Set(give.items.filter(i=>(give.itemSources?.[i.id]??'ship')==='ship').map(i=>i.id));
  const bondedRemoved=new Set(give.items.filter(i=>give.itemSources?.[i.id]==='bonded').map(i=>i.id));
  a.items=[...(a.items??[]).filter(i=>!removed.has(i.id)),...(destination==='ship'?receive.items:[])];
  const prior=readBondedStorage(pilot.account),bankChanged=bondedRemoved.size>0||destination==='bonded'&&receive.items.length>0;
  if(bankChanged){
    const items=[...prior.items.filter(i=>!bondedRemoved.has(i.id)),...(destination==='bonded'?receive.items:[])];
    if(items.length>storageConfig.maxItems&&!(prior.items.length>storageConfig.maxItems&&items.length<=prior.items.length))return null;
    a.bondedStorage={...prior,items,revision:prior.revision+1};
  }
  a.credits-=custodyFee(receive,destination);if(!quantity(a.credits))return null;
  const owned=[...a.items,...readBondedStorage(a).items];
  if(new Set(owned.map(i=>i.id)).size!==owned.length || occupiedHold(a)>pilot.cargoCapacity || !storageChangeAllowed(pilot,a))return null;
  return a;
}
function together(a,b) {
  if(a.world!==b.world)return false;
  if(a.p.docked || b.p.docked)return a.p.docked && b.p.docked && a.p.portId===b.p.portId;
  return !a.p.jump && !b.p.jump && Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y,a.p.z-b.p.z)<=80 && a.p.speed<30 && b.p.speed<30;
}
// Restore reserves in saves written by the previous single-offer exchange.
export function releaseEscrow(account) {
  if(!account?.tradeEscrow)return;
  for(const key of amounts)account[key]=(account[key]??0)+(account.tradeEscrow[key]??0);
  if(account.tradeEscrow.item)(account.items??=[]).push(account.tradeEscrow.item);
  delete account.tradeEscrow;
  account.exchangeReceipt='Exchange closed. Your reserved funds and freight are available.';
}
export function createExchange(region,commit) {
  const offers=new Map();
  const seat=id=>{const world=locate(region,id);return world && {world,p:world.pilots.get(id)};};
  const merchants=createMerchantExchange(seat,commit,afterExchange);
  const close=(offer,msg)=>{
    for(const id of [offer.from,offer.to]){
      offers.delete(id);
      const pilot=seat(id)?.p;
      if(pilot){delete pilot.tradeHelm;pilot.account.exchangeReceipt=msg;}
    }
  };
  function pause(offer,message){
    delete offer.rendezvous;
    offer.approvals={};
    offer.revision++;
    for(const id of [offer.from,offer.to]){
      const pilot=seat(id)?.p;
      if(pilot){delete pilot.tradeHelm;pilot.account.exchangeReceipt=message;}
    }
  }
  function validate(offer,from,to){
    if(!affordable(offer.give,from.p) || !affordable(offer.ask,to.p))
      return pause(offer,'Inventory changed. Edit the offer before approving.');
    if(!offer.give.items.every(item=>canReceiveHardware(to.p,item)) || !offer.ask.items.every(item=>canReceiveHardware(from.p,item)))
      return pause(offer,'Patron equipment requires the receiving captain’s compact and the issuing homeworld berth.');
    const a=afterExchange(from.p,offer.give,offer.ask,offer.receiveTo?.[offer.from]??'ship'),b=afterExchange(to.p,offer.ask,offer.give,offer.receiveTo?.[offer.to]??'ship');
    if(!a || !b)return pause(offer,'Check salvage locker, cargo hold, Bonded Storage capacity and net credits for the quoted custody fees.');
    return [a,b];
  }
  function quoted(offer){
    if(offer?.kind!=='player')return offer;
    offer.custodyFees={
      [offer.from]:custodyFee(offer.ask,offer.receiveTo?.[offer.from]??'ship'),
      [offer.to]:custodyFee(offer.give,offer.receiveTo?.[offer.to]??'ship'),
    };
    offer.bondedBlocked='';
    return offer;
  }
  function settle(offer,from,to){
    const accounts=validate(offer,from,to);
    if(!accounts)return;
    const [nextFrom,nextTo]=accounts;
    const oldFrom=from.p.account,oldTo=to.p.account;
    from.p.account=nextFrom;to.p.account=nextTo;
    const receipt='Exchange completed with both captains.';
    nextFrom.exchangeReceipt=nextTo.exchangeReceipt=receipt;
    try{commit?.();}
    catch{
      from.p.account=oldFrom;to.p.account=oldTo;
      return pause(offer,'Trade could not be saved. Both captains must approve again.');
    }
    close(offer,receipt);
  }
  return {
    view:id=>quoted(offers.get(id)) ?? merchants.view(id),
    isItemOffered(id,itemId){const offer=offers.get(id);return offer?.kind==='player'&&Date.now()<offer.expires&&(id===offer.from?offer.give:offer.ask).items.some(item=>item.id===itemId);},
    leave(id){merchants.close(id,'Merchant contact lost.');const offer=offers.get(id);if(offer)close(offer,'Player trade cancelled.');},
    expire(){merchants.expire();for(const offer of offers.values())if(Date.now()>=offer.expires)close(offer,'Player trade expired.');},
    tick(){
      for(const [id,offer] of offers){
        if(id!==offer.from || !offer.rendezvous)continue;
        const a=seat(id),b=seat(offer.to);
        if(!a || !b || Date.now()>=offer.expires){close(offer,'Trade closed.');continue;}
        const pilots=[a.p,b.p];
        if(pilots.some(p=>p.disabled || p.trainingRecoverySeconds || p.shieldDelay>0) ||
          [a,b].some(({p,world})=>world.shots.some(shot=>shot.kind==='missile' && shot.lockId===p.id))){
          pause(offer,'Trade approach interrupted. Approve again when safe.');continue;
        }
        if(a.world!==b.world || pilots.some(p=>p.jump || p.docked)){
          if(offer.rendezvous==='flying'){pause(offer,'Flight plan changed. Approve again to resume.');continue;}
          if(together(a,b))settle(offer,a,b);
          continue;
        }
        if(pilots.some(p=>manualHelm(p.input))){
          pause(offer,'Manual flight resumed. Both pilots can approve again.');continue;
        }
        if(together(a,b) && pilots.every(p=>p.speed<0.05)){settle(offer,a,b);continue;}
        offer.rendezvous='flying';
        a.p.tradeHelm=tradeHelm(a.p,b.p);
        b.p.tradeHelm=tradeHelm(b.p,a.p);
      }
    },
    hail(id,kind,to){
      const self=seat(id);
      if(!self || offers.has(id) || merchants.view(id))return {ok:false,line:'Finish or cancel your current trade first.'};
      if(kind==='traffic')return merchants.hail(id,to);
      const other=kind==='pilots' && seat(to);
      if(!other || self.p===other.p || offers.has(to) || merchants.view(to))return {ok:false,line:'This captain is unavailable for trade.'};
      const invite={kind:'invitation',id:randomUUID(),revision:1,from:id,to,sender:self.p.name,recipient:other.p.name,expires:Date.now()+60000};
      offers.set(id,invite);offers.set(to,invite);
      return {ok:true,line:'Trade hail sent to '+other.p.name+'. Awaiting consent.'};
    },
    // Both captains already consented (docked trade request accepted): open the player trade directly, as accept-invite would.
    open(fromId,toId){
      const from=seat(fromId),to=seat(toId);
      if(!from || !to || from.p===to.p || offers.has(fromId) || offers.has(toId) || merchants.view(fromId) || merchants.view(toId))
        return {ok:false,line:'This captain is unavailable for trade.'};
      const offer={kind:'player',id:randomUUID(),revision:2,from:fromId,to:toId,sender:from.p.name,recipient:to.p.name,
        give:empty(),ask:empty(),receiveTo:{[fromId]:'ship',[toId]:'ship'},approvals:{},expires:Date.now()+120000};
      offers.set(fromId,offer);offers.set(toId,offer);
      to.p.account.exchangeReceipt='Trade opened with '+offer.sender+'.';
      from.p.account.exchangeReceipt=offer.recipient+' accepted the trade request.';
      return {ok:true};
    },
    order(id,request){
      const self=seat(id);
      if(!self || !Number.isSafeInteger(request?.seq) || request.seq<1 || request.seq<=(self.p.account.tradeSeq??0) || request.seq>(self.p.account.tradeSeq??0)+10000)return;
      self.p.account.tradeSeq=request.seq;
      const deny=msg=>{self.p.account.exchangeReceipt=msg;};
      if(merchants.view(id))return merchants.order(id,request);
      const offer=offers.get(id);
      if(offer && Date.now()>=offer.expires)return close(offer,'Player trade expired.');
      if(!offer || offer.id!==request.id)return;
      if(request.action==='cancel')return close(offer,'Player trade cancelled.');
      if(request.revision!==offer.revision)return deny('Offer changed. Review the current terms.');
      if(offer.kind==='invitation'){
        if(id!==offer.to)return;
        if(request.action==='decline-invite')return close(offer,self.p.name+' declined the trade invitation.');
        if(request.action==='accept-invite'){
          Object.assign(offer,{kind:'player',give:empty(),ask:empty(),receiveTo:{[offer.from]:'ship',[offer.to]:'ship'},approvals:{},revision:2,expires:Date.now()+120000});
          self.p.account.exchangeReceipt='Trade opened with '+offer.sender+'.';
          const from=seat(offer.from);
          if(from)from.p.account.exchangeReceipt=offer.recipient+' accepted the trade invitation.';
        }
        return;
      }
      if(request.action==='revise'){
        const lot=readBundle(request.give,self.p);
        const destination=request.receiveTo??offer.receiveTo?.[id]??'ship';
        if(!lot||!['ship','bonded'].includes(destination))return deny('Some offered items, inventory sources or funds are unavailable.');
        if(offer.rendezvous)pause(offer,'Offer changed. Review the new terms.');
        else offer.revision++;
        offer[id===offer.from?'give':'ask']=lot;
        (offer.receiveTo??={})[id]=destination;
        offer.approvals={};offer.expires=Date.now()+120000;
        quoted(offer);
        return;
      }
      if(request.action!=='approve' || offer.rendezvous)return;
      const from=seat(offer.from),to=seat(offer.to);
      if(!from || !to)return close(offer,'A captain left the trade.');
      if(!hasValue(offer.give) && !hasValue(offer.ask))return deny('Add an item or credits first.');
      offer.approvals[id]=true;
      if(!offer.approvals[offer.from] || !offer.approvals[offer.to])return;
      if((needsMeeting(offer.give)||needsMeeting(offer.ask)) && !together(from,to)){
        if(!validate(offer,from,to))return;
        offer.rendezvous='waiting';
        offer.expires=Date.now()+600000;
        return;
      }
      settle(offer,from,to);
    }
  };
}
