// Apply .tmp/station-envelope-check/fit.json (written by station-envelope-check.mjs --fit) to packages/sim/station-envelopes.mjs: extents rows for the given port ids, and HERO_BOXES for heroes with a builder.
//   node tools/validation/station-envelope-check.mjs --port a,b --fit; node tools/validation/station-envelope-apply.mjs a b
import fs from 'node:fs';
const ids=process.argv.slice(2),fit=JSON.parse(fs.readFileSync('.tmp/station-envelope-check/fit.json','utf8'));
const f='packages/sim/station-envelopes.mjs';let s=fs.readFileSync(f,'utf8');
for(const id of ids){const d=fit[id];if(!d)throw new Error('no fit '+id);
  const a=s.indexOf("'"+id+"':[");if(a<0)throw new Error('no row '+id);const b=s.indexOf(']',a);s=s.slice(0,a)+"'"+id+"':"+JSON.stringify(d.row)+s.slice(b+1);}
const heroIds=ids.filter(id=>fit[id].boxes);
const start=s.indexOf('export const HERO_BOXES=Object.freeze({'),end=s.indexOf('});',start);
const existing=Object.fromEntries([...s.slice(start,end).matchAll(/'([^']+)':(\[\[.*\]\]),?\n/g)].map(m=>[m[1],JSON.parse(m[2])]));
for(const id of heroIds)existing[id]=fit[id].boxes;
s=s.slice(0,start)+'export const HERO_BOXES=Object.freeze({\n'+Object.entries(existing).map(([k,v])=>"  '"+k+"':"+JSON.stringify(v)+',\n').join('')+s.slice(end);
fs.writeFileSync(f,s);
console.log(Object.entries(existing).map(([k,v])=>k+':'+v.length).join(' '));
