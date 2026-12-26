// The distance between two sets of fights, measure by measure: the area between their distributions, in units of how much the people differ
// among themselves. The floor says how large it gets by luck alone: two draws from the people themselves, 95 of 100 times.
import {randomFrom} from '../session.mjs';

const values=(rows,take)=>rows.map(take).filter(Number.isFinite).sort((a,b)=>a-b),round=value=>Math.round(value*100)/100;
const at=(list,share)=>list[Math.min(list.length-1,Math.floor(share*list.length))];
/** The area between two distributions, read off at a hundred evenly spaced shares. */
export function area(a,b){if(!a.length||!b.length)return NaN;let sum=0;for(let i=0;i<100;i++)sum+=Math.abs(at(a,(i+.5)/100)-at(b,(i+.5)/100));return sum/100;}
const spread=list=>{const mean=list.reduce((sum,value)=>sum+value,0)/list.length;return Math.sqrt(list.reduce((sum,value)=>sum+(value-mean)**2,0)/list.length);};
export function distance(people,pilot,measures,draws=400){
  const random=randomFrom(4711),rows=[],totals=Array(draws).fill(0),marks=(list)=>[.25,.5,.75].map(share=>round(at(list,share)));
  for(const [measure,take] of Object.entries(measures)){
    const a=values(people,take),b=values(pilot,take);if(a.length<10||b.length<10)continue;
    // A thing people hardly differ in still needs a unit. Of a yes or no that all people share: the spread as if one of them had been the exception.
    const yesNo=a.every(value=>value===0||value===1),unit=Math.max(spread(a),Math.abs(at(a,.5))*.1,yesNo?Math.sqrt((a.length-1)/a.length**2):1e-3),luck=[];
    const draw=()=>Array.from(a,()=>a[Math.floor(random()*a.length)]).sort((x,y)=>x-y);
    for(let i=0;i<draws;i++){const one=area(draw(),draw())/unit;luck.push(one);totals[i]+=one;}
    const mean=list=>[round(list.reduce((sum,value)=>sum+value,0)/list.length)];
    rows.push({measure,people:yesNo?mean(a):marks(a),pilot:yesNo?mean(b):marks(b),distance:round(area(a,b)/unit),floor:round(at(luck.sort((x,y)=>x-y),.95))});
  }
  return {rows,total:round(rows.reduce((sum,row)=>sum+row.distance,0)/rows.length),floor:round(at(totals.sort((x,y)=>x-y),.95)/rows.length)};
}
