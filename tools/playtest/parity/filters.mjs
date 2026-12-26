// Which logged dogfights are left out, why, and what that does to the median share of health lost: node tools/playtest/parity/filters.mjs
// Only the fitting part is measured; of the held-out part it says how many are left. The rules were chosen after the pilot's gap was seen.
import {loggedFights,usable} from './fights.mjs';
import {brokenOff} from './whole.mjs';

const every=loggedFights(undefined,0),rows=loggedFights().filter(row=>row.kind==='dogfight');
const median=list=>{const sorted=list.map(row=>row.taken.total/row.healthStart).sort((a,b)=>a-b);return sorted.length?sorted[sorted.length>>1].toFixed(2):'-';};
let left=rows;const table=[];
function drop(name,out){const gone=left.filter(out);left=left.filter(row=>!out(row));table.push([name,gone,left]);}
for(const why of new Set(rows.map(row=>row.why).filter(Boolean)))drop(why,row=>row.why===why);
const broken=new Map(left.map(row=>[row,brokenOff(row,every.filter(other=>other.time!==row.time||other.ship!==row.ship))]));
for(const why of new Set([...broken.values()].filter(Boolean)))drop(why,row=>broken.get(row)===why);
const keep=list=>{const times=new Set(list.map(row=>row.time+row.ship));return row=>!times.has(row.time+row.ship);};
const whole=left;drop('more than two of the same ship and enemies in a session: the WIDER set',keep(usable()));
left=whole;for(const doubt of new Set(rows.map(row=>row.doubt).filter(Boolean)))drop('doubt: '+doubt,row=>row.doubt===doubt);
drop('the same cap of two: the STRICT set',keep(usable({strict:true})));
const fit=list=>list.filter(row=>row.part==='fit');
console.log(`| Filter, in order | Fitting fights removed | Their median health lost | Left | Median of those left | Held out, left |\n|---|---|---|---|---|---|\n| all dogfights of 8 seconds or more | | | ${fit(rows).length} | ${median(fit(rows))} | ${rows.filter(row=>row.part==='held').length} |`);
for(const [name,gone,rest] of table)console.log(`| ${name} | ${fit(gone).length} | ${median(fit(gone))} | ${fit(rest).length} | ${median(fit(rest))} | ${rest.filter(row=>row.part==='held').length} |`);
