// A short-lived report is a radio observation, not another persisted clash.
// Only the most recent report per world is useful. Losing it on reload is safe.
const reports=new WeakMap();

export function noteBattleEnd(world,entry,now){
  if(entry.reason==='stand down'||world.clash?.authored)return;
  reports.set(world,{entry,until:now+90000,year:world.campaignYear});
}

export function recentBattle(world,now){
  const report=reports.get(world);
  if(report && report.year===world.campaignYear && now<report.until)return report.entry;
}
