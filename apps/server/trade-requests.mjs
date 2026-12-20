import {locate} from '../../packages/sim/regional.mjs';
import {createTradeRequestBook,tradeRequestReasons} from '../../packages/sim/trade-request.mjs';

const noticeMs=10000;

// Server authority for docked trade requests. The client sends {action:'request',id:<captain id>}, {action:'accept'|'decline',id:<request id>}
// or {action:'cancel'}; everything is validated here against live pilot positions. Nothing is saved: requests and blocks are in memory.
export function createTradeRequests(region,exchange,{now=Date.now}={}) {
  const book=createTradeRequestBook({now});
  const landings=new Map();   // captain id -> last seen pilot.dockCount
  const notices=new Map();    // captain id -> {text,until}
  const seat=id=>{const world=locate(region,id),pilot=world?.pilots.get(id);return pilot&&{world,pilot};};
  const describe=id=>{
    const s=seat(id);
    if(!s)return null;
    const {world,pilot}=s;
    return {id,name:pilot.name,systemId:world.systemId,docked:!!pilot.docked,jump:!!pilot.jump,portId:pilot.portId??null,restricted:!!world.tradeRestricted};
  };
  const tell=(id,text)=>{notices.set(id,{text,until:now()+noticeMs});};
  const occupied=id=>!!exchange.view(id);

  function order(id,message) {
    if(!message || typeof message!=='object' || typeof message.action!=='string')return;
    const ref=typeof message.id==='string' && message.id.length<=128?message.id:undefined;
    if(message.action==='request') {
      if(!ref)return;
      const a=describe(id),b=describe(ref);
      const result=book.request(a,b,{occupied});
      if(!result.ok)return tell(id,b?.name && result.code!=='unknown'?b.name+': '+result.reason:result.reason);
      return tell(id,'Request sent to '+b.name+'. Waiting for an answer.');
    }
    if(message.action==='cancel') {
      const request=book.cancel(id);
      if(request)tell(id,'Request to '+request.toName+' withdrawn.');
      return;
    }
    if(!ref)return;
    if(message.action==='decline') {
      const request=book.decline(id,ref);
      if(request)tell(request.from,request.toName+' declined your trade request. You can ask again after your next landing.');
      return;
    }
    if(message.action==='accept') {
      const request=book.accept(id,ref);
      if(!request)return tell(id,'That request is no longer open.');
      // Re-check the berth at the moment of acceptance: either captain may have left since the popup opened.
      const a=describe(request.from),b=describe(request.to);
      const code=!a || !b?'unknown':a.systemId!==b.systemId || !a.docked || !b.docked || a.portId!==b.portId || a.restricted || b.restricted?'berth':null;
      if(code){tell(request.from,request.toName+' is no longer at your berth. Request cancelled.');return tell(id,request.fromName+' is no longer at your berth.');}
      const opened=exchange.open(request.from,request.to);
      if(!opened.ok){tell(request.from,opened.line);return tell(id,opened.line);}
      // The trade window is the answer now; drop the "waiting" note so it cannot linger beside an open trade.
      notices.delete(request.from);notices.delete(request.to);
    }
  }

  return {
    order,
    // Called once per server tick. Detects landings, lapses unanswered requests and withdraws requests whose captains moved.
    tick() {
      for(const world of region.values())for(const pilot of world.pilots.values()) {
        const count=pilot.dockCount??0;
        if(landings.get(pilot.id)!==count){landings.set(pilot.id,count);book.landed(pilot.id);notices.delete(pilot.id);}
      }
      for(const request of book.expire())tell(request.from,request.toName+' did not answer in time.');
      for(const {request,code} of book.revalidate(describe)) {
        tell(request.from,code==='unknown'?request.toName+' left. Request cancelled.':request.toName+' is no longer at your berth. Request cancelled.');
      }
      for(const [id,notice] of notices)if(notice.until<=now())notices.delete(id);
    },
    leave(id) {
      for(const request of book.leave(id)) {
        const other=request.from===id?request.to:request.from;
        tell(other,(request.from===id?request.fromName:request.toName)+' disconnected. Request cancelled.');
      }
      landings.delete(id);notices.delete(id);
    },
    view(id) {
      const base=book.view(id),notice=notices.get(id)?.text;
      if(!base && !notice)return undefined;
      return {...base,...(notice && {notice})};
    },
    book,reasons:tradeRequestReasons,
  };
}
