// Builds docs/reviews/balance-pass-20261128.md from the hand-written text (tools/balance/report-text.md) and the tables generated from the JSON.
//   node tools/balance/assemble-report.mjs      (run aggregate.mjs first)
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..','..');
const r=JSON.parse(readFileSync(join(root,'docs','reviews','balance-pass-20261128.json'),'utf8'));
const p=v=>v==null?'-':String(Math.round(v*100));
const f=(v,d=0)=>v==null?'-':v.toFixed(d);

function duelGrid(){
  const ships=[...new Set(r.duels.map(d=>d.ship))],enemies=[...new Set(r.duels.map(d=>d.enemy))];
  const lines=['Cell: win % / median seconds to kill (wins) / median total health left % (wins). n = 6 seeds per cell.','','| ship \\ enemy | '+enemies.join(' | ')+' |','|---|'+enemies.map(()=>'---').join('|')+'|'];
  for(const ship of ships)lines.push('| '+ship+' | '+enemies.map(e=>{const d=r.duels.find(x=>x.ship===ship&&x.enemy===e);return d?`${p(d.winRate)} / ${f(d.ttkRun.median)} / ${p(d.totalLeftWins.median)}`:'-';}).join(' | ')+' |');
  return lines.join('\n');
}
function contractGrid(){
  const lines=['Cell per rank: win % (loss causes: pilo = pilot destroyed, time = timeout, ward = ward destroyed, obje = objective failed, with counts) / median total health left % over wins. T = typical ship, W = weakest, S = strongest. `.` = same ship as typical, not run. n = 4 seeds for T, 2 for W and S.','','| contract | rank 0 | rank 1 | rank 2 | rank 3 | rank 4 |','|---|---|---|---|---|---|'];
  for(const mission of [...new Set(r.contracts.map(c=>c.mission))]){
    const cells=[0,1,2,3,4].map(rank=>['typical','weakest','strongest'].map(role=>{
      const c=r.contracts.find(x=>x.mission===mission&&x.rank===rank&&x.role===role);
      if(!c)return role[0].toUpperCase()+' .';
      const causes=c.winRate<1?'['+Object.entries(c.causes).map(([a,b])=>a.slice(0,4)+b).join(',')+']':'';
      return `${role[0].toUpperCase()} ${p(c.winRate)}${causes}/${p(c.totalLeftWins.median)}`;
    }).join('<br>'));
    lines.push('| '+mission+' | '+cells.join(' | ')+' |');
  }
  return lines.join('\n');
}
function missionTable(){
  const lines=['| mission | ship (role) | n | win | total left (median, wins) | p10-p90 left | secs | pilot hit rate | taken / dealt | ward hull lost | causes |','|---|---|---|---|---|---|---|---|---|---|---|'];
  for(const m of r.missions)lines.push(`| ${m.mission} (ch ${m.chapter??'?'}) | ${m.loadout} (${m.role}) | ${m.n} | ${p(m.winRate)} | ${p(m.totalLeftWins.median)} | ${p(m.totalLeftWins.p10)}-${p(m.totalLeftWins.p90)} | ${f(m.seconds.median)} | ${p(m.hitRate.median)} | ${f(m.taken)} / ${f(m.dealt)} | ${m.wardHullLost.n?p(m.wardHullLost.mean)+(m.wardLostFriendly>0?' ('+p(m.wardLostFriendly)+' friendly)':''):'-'} | ${Object.entries(m.causes).map(([a,b])=>a+' '+b).join(', ')||'-'} |`);
  return lines.join('\n');
}
function weaponTable(){
  const lines=['DPS = damage x damage-type factor / cycle time (hull factor already includes armour passing through; shown separately for shield and hull) at 1000 m (damage falls off with range per flight-combat.mjs). Hit rate = measured over every harness run (beams: share of beam-ticks with an impact).','','| weapon | type | damage | cycle s | range / full-damage range | DPS shield | DPS hull | measured hit | measured damage per shot |','|---|---|---|---|---|---|---|---|---|'];
  for(const w of r.weapons.analytic){
    const m=r.weapons.measured[w.id];
    lines.push(`| ${w.id.replace(/Weapon$/,'')} | ${w.primitive} ${w.damageType} | ${w.damage} | ${w.cooldown} | ${w.range} / ${w.fullRange} | ${f(w.dpsShield.at1000,1)} | ${f(w.dpsHull.at1000,1)} | ${m?p(m.hitRate)+'%':'-'} | ${m?f(m.damagePerShot,1):'-'} |`);
  }
  return lines.join('\n');
}
function shipTables(){
  const lines=['| player ship | hull / armour / shield | total | price | ',' |---|---|---|---|'.slice(1)];
  for(const s of r.playerShips)lines.push(`| ${s.loadout}${s.special?' (story)':''} | ${s.hull} / ${s.armor} / ${s.shield} | ${s.health} | ${s.price} |`);
  lines.push('','| enemy hull | hull / armour / shield | total | gun | damage x cooldown x guns | raw DPS |','|---|---|---|---|---|---|');
  for(const e of r.enemyShips)lines.push(`| ${e.id} | ${e.hull} / ${e.armor} / ${e.shield} | ${e.health} | ${e.weapon} | ${e.damage} x ${e.cooldown} s x ${e.guns} | ${f(e.rawDps,1)} |`);
  return lines.join('\n');
}
let text=readFileSync(join(root,'tools','balance','report-text.md'),'utf8');
for(const [marker,content] of Object.entries({DUELS:duelGrid(),CONTRACTS:contractGrid(),MISSIONS:missionTable(),WEAPONS:weaponTable(),SHIPS:shipTables()}))text=text.replace('<!--'+marker+'-->',content);
writeFileSync(join(root,'docs','reviews','balance-pass-20261128.md'),text);
console.log('wrote docs/reviews/balance-pass-20261128.md ('+text.length+' chars)');
