// Prints the headline problems from the aggregated report: rows outside the chapter bands, near-certain wins and losses, bot artefacts.
//   node tools/balance/findings.mjs
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..','..');
const report=JSON.parse(readFileSync(join(root,'docs','reviews','balance-pass-20261128.json'),'utf8'));
const pct=v=>v===null||v===undefined?'-':Math.round(v*100)+'%';
console.log('== duels: ship power (mean win rate vs the pirate ladder light/heavy: starfury, frazi) and vs frigate (thentus)');
const ships=[...new Set(report.duels.map(d=>d.ship))];
for(const ship of ships){
  const row=enemy=>report.duels.find(d=>d.ship===ship&&d.enemy===enemy);
  console.log(ship.padEnd(22),['starfury','frazi','sentri','nial','thentus','artemis','maximus','torotha','hyperion','gquan','octurion','sharlin'].map(e=>e+':'+pct(row(e)?.winRate)+'/'+(row(e)?.ttkRun.median?.toFixed(0)??'-')+'s').join(' '));
}
console.log('\n== contracts and missions with win < 70% or > 98% at n>=3, or left outside 25-90%');
for(const r of [...report.contracts,...report.missions]){
  if(r.n<3)continue;
  const odd=r.winRate<.7||r.winRate>.98&&(r.totalLeftWins.median??0)>.95||(r.totalLeftWins.median!==null&&r.totalLeftWins.median<.25);
  if(odd)console.log(r.key.padEnd(46),'n',r.n,'win',pct(r.winRate),'left',pct(r.totalLeftWins.median),'hit',pct(r.hitRate.median),'near',pct(r.nearDeathTotalRate),JSON.stringify(r.causes),r.wardsDestroyedRate?'wardDead '+pct(r.wardsDestroyedRate):'');
}
console.log('\n== friendly fire and hold fire (escort rows)');
for(const r of report.contracts.filter(r=>r.friendlyHitsSim!==null&&r.friendlyHitsSim!==undefined))if(r.friendlyHitsSim>0||r.holdFireSeconds>0)console.log(r.key.padEnd(46),'friendlyHits',r.friendlyHitsSim?.toFixed(1),'hold s',r.holdFireSeconds?.toFixed(1),'ward lost',pct(r.wardHullLost.mean),'friendly',pct(r.wardLostFriendly));
console.log('\n== hit rates by weapon');
for(const [id,m] of Object.entries(report.weapons.measured).sort((a,b)=>b[1].fired-a[1].fired).slice(0,25))console.log(id.padEnd(18),'fired',m.fired,'hit',pct(m.hitRate),'dmg/shot',m.damagePerShot?.toFixed(1));
