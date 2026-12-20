import {formatAgo,formatHit,formatSummary} from './death-report.mjs';

// "What hit you": the last few hits that disabled or destroyed the ship, from the host's death report.
// Floats over the flight view while the ship is disabled or wrecked, and moves into the recovery
// dialog when that opens (a modal dialog covers everything else). The close button hides it for that defeat.
export function createDeathReport({dialog}) {
  const panel=document.getElementById('deathReport'),list=document.getElementById('deathReportHits'),
    summary=document.getElementById('deathReportSummary'),close=document.getElementById('deathReportClose');
  let dismissed=null,shown=null,signature='';
  close.onclick=()=>{dismissed=shown;panel.hidden=true;};
  return function updateDeathReport(pilot,report) {
    // The host sends a report only while the ship is disabled or wrecked (a disabled pilot's own flag is not always projected).
    if(!pilot || !report?.hits?.length){panel.hidden=true;shown=null;dismissed=null;return;}
    shown=(pilot.account?.shipGeneration ?? 0)+(pilot.trainingRecoverySeconds>0?':wrecked':':disabled');
    if(shown===dismissed){panel.hidden=true;return;}
    const next=JSON.stringify(report);
    if(next!==signature){
      signature=next;
      list.replaceChildren(...report.hits.map(hit=>{
        const item=document.createElement('li'),when=document.createElement('time');
        when.textContent=formatAgo(hit);
        item.append(when,document.createTextNode(formatHit(hit)));
        return item;
      }));
      summary.textContent=formatSummary(report);
    }
    const home=dialog.open ? dialog : document.body;
    if(panel.parentElement!==home){
      if(dialog.open)dialog.insertBefore(panel,document.getElementById('confirmRecovery'));else home.append(panel);
    }
    panel.hidden=false;
  };
}
