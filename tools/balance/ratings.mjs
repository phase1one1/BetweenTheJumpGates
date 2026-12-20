// Ratings from the duels: node tools/balance/ratings.mjs [--file .tmp/balance/duels-average.jsonl ...] [--skill average]
// One Bradley-Terry strength per player fit (ships and outfitter variants) and per enemy hull, fitted by the MM algorithm over every 1v1 duel run.
// A run's score is margin-aware so ships that nearly always win still separate: a win scores 0.5 + 0.5 x (share of health left), a loss
// 0.5 x (1 - enemy health left). Ratings are on the Elo scale (400 log10 strength), mean of the player fits = 1500. Then rating = a + b ln(price)
// is fitted over the stock ships (story-only hulls exempt) and each fit gets the price that would put it on that curve.
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'..','..');
const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at>=0?args[at+1]:fallback;};
const skill=option('skill','average');
const files=args.filter((a,i)=>args[i-1]==='--file');
if(!files.length)files.push(join(root,'.tmp','balance','duels-average.jsonl'));

export function scoreOf(run){return run.won?.5+.5*Math.max(0,Math.min(1,run.totalLeft??0)):.5*(1-Math.max(0,Math.min(1,run.enemyLeft??1)));}
/** MM algorithm: games = [{a,b,score}] (score of a against b in 0..1). Returns Map(name -> strength), geometric mean 1. */
export function bradleyTerry(games,iterations=300){
  const names=[...new Set(games.flatMap(g=>[g.a,g.b]))],p=new Map(names.map(n=>[n,1])),wins=new Map(names.map(n=>[n,1e-3])),pairs=new Map();
  for(const g of games){
    wins.set(g.a,wins.get(g.a)+g.score);wins.set(g.b,wins.get(g.b)+1-g.score);
    const key=g.a<g.b?g.a+'|'+g.b:g.b+'|'+g.a;pairs.set(key,(pairs.get(key)??0)+1);
  }
  const opponents=new Map(names.map(n=>[n,[]]));
  for(const [key,count] of pairs){const [a,b]=key.split('|');opponents.get(a).push([b,count]);opponents.get(b).push([a,count]);}
  for(let step=0;step<iterations;step++){
    for(const n of names){
      let denominator=0;for(const [other,count] of opponents.get(n))denominator+=count/(p.get(n)+p.get(other));
      p.set(n,wins.get(n)/(denominator||1));
    }
    const mean=Math.exp([...p.values()].reduce((s,v)=>s+Math.log(v),0)/p.size);for(const n of names)p.set(n,p.get(n)/mean);
  }
  return p;
}
export function regress(points){// y = a + b x
  const n=points.length,mx=points.reduce((s,p)=>s+p[0],0)/n,my=points.reduce((s,p)=>s+p[1],0)/n;
  const b=points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/(points.reduce((s,p)=>s+(p[0]-mx)**2,0)||1);
  return {a:my-b*mx,b};
}

export function rate(lines,skillName){
  const games=[],meta=new Map();
  for(const line of lines){
    if(line.row?.skill!==skillName||line.row.group||line.row.type!=='duel'||line.error)continue;
    const fit=line.row.fit,enemy='enemy:'+line.row.enemy;
    games.push({a:fit,b:enemy,score:scoreOf(line)});
    if(!meta.has(fit))meta.set(fit,{fit,ship:line.row.ship,swap:line.row.swap,price:line.row.price,special:line.row.special,runs:0,wins:0,seconds:[]});
    const m=meta.get(fit);m.runs++;if(line.won){m.wins++;m.seconds.push(line.seconds);}
  }
  if(!games.length)return {rows:[],curve:null};
  const strength=bradleyTerry(games),elo=name=>400*Math.log10(strength.get(name));
  const rows=[...meta.values()].map(m=>({...m,rating:elo(m.fit),win:m.wins/m.runs,ttk:m.seconds.length?m.seconds.reduce((a,b)=>a+b,0)/m.seconds.length:null}));
  const offset=1500-rows.reduce((s,r)=>s+r.rating,0)/rows.length;
  for(const r of rows)r.rating+=offset;
  const enemies=[...strength.keys()].filter(n=>n.startsWith('enemy:')).map(n=>({hull:n.slice(6),rating:elo(n)+offset}));
  const stock=rows.filter(r=>!r.swap&&!r.special&&r.price>0);
  const curve=stock.length>=3?regress(stock.map(r=>[Math.log(r.price),r.rating])):null;
  if(curve&&curve.b<=0)curve.note='Strength falls as price rises over the stock ships (slope '+curve.b.toFixed(1)+'): price does not follow strength at all, so no fair price is defined. Use the rating column and rank order.';
  else if(curve)for(const r of rows){r.fairPrice=r.special?null:Math.exp((r.rating-curve.a)/curve.b);r.priceRatio=r.fairPrice?r.price/r.fairPrice:null;}
  return {rows:rows.sort((a,b)=>b.rating-a.rating),enemies:enemies.sort((a,b)=>b.rating-a.rating),curve};
}

if(process.argv[1]&&process.argv[1].endsWith('ratings.mjs')){
  const lines=files.filter(existsSync).flatMap(f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(t=>{try{return JSON.parse(t);}catch{return null;}}).filter(Boolean));
  const result=rate(lines,skill);
  const out=[];
  out.push('# Duel ratings ('+skill+' pilot model, '+lines.length+' runs)','');
  if(result.curve?.note)out.push(result.curve.note,'');
  else if(result.curve)out.push('Fitted curve over stock ships: rating = '+result.curve.a.toFixed(1)+' + '+result.curve.b.toFixed(1)+' ln(price). Price ratio above 1 means the ship costs more than its strength earns; below 1 it is a bargain. Story ships (special) are exempt.','');
  out.push('| fit | price | rating | win | mean win time s | fair price | price/fair |','|---|---:|---:|---:|---:|---:|---:|');
  for(const r of result.rows)out.push('| '+r.fit+(r.special?' (story)':'')+' | '+(r.price??'')+' | '+r.rating.toFixed(0)+' | '+Math.round(r.win*100)+'% | '+(r.ttk?.toFixed(1)??'')+' | '+(r.fairPrice?Math.round(r.fairPrice):'')+' | '+(r.priceRatio?r.priceRatio.toFixed(2):'')+' |');
  out.push('','Enemy hull ratings (same scale): '+(result.enemies??[]).map(e=>e.hull+' '+e.rating.toFixed(0)).join(', '));
  const dir=join(here,'reports');mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,'ratings-'+skill+'.md'),out.join('\n')+'\n');writeFileSync(join(dir,'ratings-'+skill+'.json'),JSON.stringify(result,null,1));
  console.log(out.join('\n'));
}
