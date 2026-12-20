export const percent = (value,max=1) => Number.isFinite(value) && max>0 ? Math.max(0,Math.min(100,Math.round(value/max*100))) : null;
export const readout = value => value===null ? '—' : value+'%';

export function allocationShares(allocation) {
  const shares={};
  if(allocation){
    const parts=Object.entries(allocation).map(([key,value])=>{
      const exact=value*100,whole=Math.floor(exact);
      shares[key]=whole;
      return {key,remainder:exact-whole};
    }).sort((a,b)=>b.remainder-a.remainder);
    const missing=100-Object.values(shares).reduce((sum,value)=>sum+value,0);
    for(const part of parts.slice(0,Math.max(0,missing))) shares[part.key]++;
  }
  return shares;
}
