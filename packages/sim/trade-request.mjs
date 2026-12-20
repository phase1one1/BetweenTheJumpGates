// Docked player-trade requests: the rules and the bookkeeping, with no network or room code.
//
// One captain asks another captain, who is docked at the same station, to open a trade. The target answers Accept or Decline.
//  - A request that nobody answers expires after tradeRequestTtlMs and does not block anything.
//  - A requester has at most one outgoing request. A target has at most one incoming request.
//  - A decline blocks that requester from asking that target again until the requester next lands (dock event).
//  - A block is kept per (requester, target). It lives in memory only and is cleared when either captain disconnects.
// The server owns an instance; the client only ever sees a view().

export const tradeRequestTtlMs=30000;

export const tradeRequestReasons=Object.freeze({
  self:'You cannot trade with yourself.',
  unknown:'That captain is not available.',
  restricted:'Trading is closed here.',
  system:'That captain is in another system.',
  'requester-flight':'Dock at a station to request a trade.',
  'target-flight':'In flight · can trade when docked at the same station',
  berth:'Docked at another station · can trade when docked at the same station',
  blocked:'Declined · you can ask again after your next landing',
  pending:'Finish your pending trade request first.',
  'target-busy':'That captain is answering another request.',
  occupied:'That captain is already in a trade.',
  'requester-occupied':'Finish or cancel your current trade first.',
});

const docked=p=>!!p.docked && !p.jump;

// a and b are plain descriptors: {id,name,systemId,docked,jump,portId,restricted}. Returns null when a trade request is allowed
// by location alone, otherwise a reason code. Block, pending and occupied checks belong to the book.
export function tradeLocationReason(a,b) {
  if(!a || !b)return 'unknown';
  if(a.id===b.id)return 'self';
  if(a.restricted || b.restricted)return 'restricted';
  if(a.systemId!==b.systemId)return 'system';
  if(!docked(a))return 'requester-flight';
  if(!docked(b))return 'target-flight';
  if(!a.portId || a.portId!==b.portId)return 'berth';
  return null;
}

export function createTradeRequestBook({now=Date.now,ttlMs=tradeRequestTtlMs}={}) {
  let counter=0;
  const requests=new Map();   // request id -> {id,from,to,fromName,toName,portId,expires}
  const blocks=new Map();     // requester id -> Set of target ids that declined them

  const outgoing=id=>[...requests.values()].find(r=>r.from===id);
  const incoming=id=>[...requests.values()].find(r=>r.to===id);
  const involving=id=>[...requests.values()].filter(r=>r.from===id || r.to===id);
  const drop=request=>{requests.delete(request.id);return request;};
  const blocked=(from,to)=>blocks.get(from)?.has(to)===true;

  return {
    blocked,
    outgoing,incoming,
    // occupied(id) is supplied by the caller: a captain who is already in a trade, an invitation or a merchant exchange.
    request(a,b,{occupied=()=>false}={}) {
      const location=tradeLocationReason(a,b);
      if(location)return {ok:false,code:location,reason:tradeRequestReasons[location]};
      const refuse=code=>({ok:false,code,reason:tradeRequestReasons[code]});
      if(blocked(a.id,b.id))return refuse('blocked');
      if(outgoing(a.id))return refuse('pending');
      if(incoming(b.id))return refuse('target-busy');
      if(occupied(a.id))return refuse('requester-occupied');
      if(occupied(b.id))return refuse('occupied');
      const request={id:'tr-'+(++counter)+'-'+Math.floor(now()).toString(36),from:a.id,to:b.id,fromName:a.name,toName:b.name,portId:a.portId,expires:now()+ttlMs};
      requests.set(request.id,request);
      return {ok:true,request};
    },
    // The target accepts. Every other pending request that involves either captain is withdrawn so nobody is left waiting.
    accept(actorId,requestId) {
      const request=requests.get(requestId);
      if(!request || request.to!==actorId || now()>=request.expires)return null;
      for(const other of involving(request.from))drop(other);
      for(const other of involving(request.to))drop(other);
      return request;
    },
    // The target declines. The requester may not ask this captain again until their next dock event.
    decline(actorId,requestId) {
      const request=requests.get(requestId);
      if(!request || request.to!==actorId)return null;
      drop(request);
      if(!blocks.has(request.from))blocks.set(request.from,new Set());
      blocks.get(request.from).add(request.to);
      return request;
    },
    // The requester withdraws. No block: they chose to stop.
    cancel(actorId) {
      const request=outgoing(actorId);
      return request?drop(request):null;
    },
    // Unanswered requests lapse without a block.
    expire() {
      const lapsed=[...requests.values()].filter(r=>now()>=r.expires);
      lapsed.forEach(drop);
      return lapsed;
    },
    // describe(id) returns the current descriptor, or null for a captain who is gone. Requests whose parties moved are withdrawn.
    revalidate(describe) {
      const dropped=[];
      for(const request of [...requests.values()]) {
        const a=describe(request.from),b=describe(request.to);
        const code=!a || !b?'unknown':tradeLocationReason(a,b) ?? (a.portId!==request.portId?'berth':null);
        if(code)dropped.push({request:drop(request),code});
      }
      return dropped;
    },
    // The requester landed (docked again): their blocks end.
    landed(id) {blocks.delete(id);},
    // A captain disconnected: their requests end, and every block that names them as requester or target is cleared.
    leave(id) {
      const ended=involving(id).map(drop);
      blocks.delete(id);
      for(const set of blocks.values())set.delete(id);
      return ended;
    },
    view(id) {
      const out=outgoing(id),inn=incoming(id),declined=[...blocks.get(id)??[]];
      if(!out && !inn && !declined.length)return undefined;
      return {
        ...(out && {outgoing:{id:out.id,to:out.to,name:out.toName,expires:out.expires}}),
        ...(inn && {incoming:{id:inn.id,from:inn.from,name:inn.fromName,portId:inn.portId,expires:inn.expires}}),
        blocked:declined,
      };
    },
  };
}
