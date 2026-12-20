// Small statistics helpers for the balance harness (no dependencies).
export const finite=values=>values.filter(value=>typeof value==='number'&&Number.isFinite(value));
export const mean=values=>{const v=finite(values);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
export function quantile(values,q){
  const v=finite(values).sort((a,b)=>a-b);
  if(!v.length)return null;
  const at=(v.length-1)*q,low=Math.floor(at),high=Math.ceil(at);
  return v[low]+(v[high]-v[low])*(at-low);
}
export const median=values=>quantile(values,.5);
/** {n, mean, median, p10, p90} of the finite values (null fields when there are none). */
export function summarize(values){
  const v=finite(values);
  return {n:v.length,mean:mean(v),median:median(v),p10:quantile(v,.1),p90:quantile(v,.9)};
}
export const round=(value,digits=2)=>typeof value==='number'&&Number.isFinite(value)?Math.round(value*10**digits)/10**digits:value;
export const roundDeep=(value,digits=3)=>{
  if(typeof value==='number')return round(value,digits);
  if(Array.isArray(value))return value.map(item=>roundDeep(item,digits));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,roundDeep(item,digits)]));
  return value;
};
/** Adds `amount` to counter[key] (counter is a plain object). */
export const bump=(counter,key,amount=1)=>{counter[key]=(counter[key]??0)+amount;};
