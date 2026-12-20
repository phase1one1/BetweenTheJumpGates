// Both prices come from this pilot's most recent observation at each berth.
export function bestRecordedSale(source,records,reachable){
  let best;
  for(const destination of records){
    if(destination.portId===source.portId || !reachable(destination.systemId))continue;
    for(const offer of source.market){
      if(!(offer.stock>0 && offer.ask>0))continue;
      const bid=destination.market.find(quote=>quote.id===offer.id)?.bid;
      const profit=bid-offer.ask;
      if(!(profit>0))continue;
      if(!best || profit>best.profit || (profit===best.profit && destination.systemId===source.systemId &&
        best.destination.systemId!==source.systemId)){
        best={destination,offer,bid,profit};
      }
    }
  }
  return best;
}
