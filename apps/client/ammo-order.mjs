// Pure rule for the Outfitter ammunition inspector: how many rounds to offer by
// default. A full magazine when the pilot can pay for it, otherwise as many as
// the pilot can afford. The server (rearmQuote/serviceOrder) stays authoritative.
export function ammoOrderDefault({free,unitPrice,credits}) {
  const capacity=Math.max(0,Math.floor(free));
  if(capacity<1)return {quantity:0,max:0,reason:'Magazine full'};
  if(!(unitPrice>0))return {quantity:capacity,max:capacity};
  const affordable=Math.floor(Math.max(0,credits)/unitPrice);
  if(affordable<1)return {quantity:0,max:0,reason:'Not enough credits for one round'};
  const quantity=Math.min(capacity,affordable);
  return {quantity,max:quantity};
}
