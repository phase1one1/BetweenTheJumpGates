// What the flight mission panel says about the active node's time limit and objectives. The server decides (timeLeft, timerHeld and each
// objective row's line and status in missionSystem.active); this only words them.
import {setText} from './dom-text.mjs';

export const CLOCK_WARNING_SECONDS=60;

export function clockText(seconds){
  const whole=Math.max(0,Math.ceil(Number.isFinite(seconds)?seconds:0));
  return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
}

// The countdown line, or null when the node has no time limit. A clock that waits for arrival says so and does not warn.
export function clockView(row,charges,traffic){
  if(!row||!Number.isFinite(row.timeLeft)||!['active',undefined].includes(row.status))return null;
  if(row.timerHeld)return {text:'Time limit '+clockText(row.timeLeft)+' · starts when you arrive',warning:false};
  const platforms=chargingPlatforms(row.runId,charges,traffic);
  if(platforms.length)return {text:'Grid fires in '+clockText(row.timeLeft),warning:row.timeLeft<=CLOCK_WARNING_SECONDS,platforms};
  return {text:'Time left '+clockText(row.timeLeft),warning:row.timeLeft<=CLOCK_WARNING_SECONDS};
}

// The deadline belongs to the objective. The beam animation can finish earlier.
// Charge membership includes disabled batteries that retain a stored charge.
function chargingPlatforms(runId,charges,traffic){
  if(!runId||!charges?.length||!traffic?.length)return [];
  const labels=new Map();
  for(const charge of charges){
    if(!charge.id?.startsWith(runId+':'))continue;
    for(const id of charge.ids??[]){
      const ship=traffic.find(item=>item.id===id);
      if(ship?.hullId!=='grid-satellite')continue;
      const label=ship.name?.split(' · ')[0].replace(/ (defence )?platform$/i,'')||'Platform';
      labels.set(label,(labels.get(label)??0)+1);
    }
  }
  return Array.from(labels,([label,n])=>n>1?label+' ×'+n:label);
}

function hudObjectives(row){
  if(row?.objectiveType==='choice')return [];
  return (row?.objectives??[]).filter(item=>!String(item.id).includes(':optional:'));
}

// One grid gets the dedicated meter. Other objectives and older runs keep their text.
const gridObjective=rows=>rows.find(item=>item.showProgressOnHud && Number.isFinite(item.grid?.percent) && typeof item.grid.label==='string' && item.grid.label.trim());

export function checklistView(row){
  const rows=hudObjectives(row),meter=gridObjective(rows);
  const list=rows.filter(item=>item!==meter && (rows.length>1||item.showProgressOnHud))
    .map(item=>({done:item.status==='complete',text:item.showProgressOnHud?item.progress:item.line||item.text}));
  if(row?.failureReason)list.unshift({failed:true,done:false,text:row.failureReason});
  return list;
}

export function defenseGridView(row){
  const grid=gridObjective(hudObjectives(row))?.grid;
  if(!grid)return null;
  // A fraction of a percent remaining is still a live grid.
  const percent=Math.max(0,Math.min(100,Math.ceil(grid.percent)));
  const state=percent===0?'failed':percent<=25?'critical':percent<=50?'warning':'steady';
  const earned=grid.bonusEarned===true;
  const bonus=percent && Number.isFinite(grid.bonusCredits) && grid.bonusCredits>0
    ?(earned?'Bonus earned':'Combat bonus')+' · '+grid.bonusCredits+' cr':'';
  return {label:grid.label,percent,state,bonus,earned,value:percent?percent+'%':'Failed · 0%'};
}

// A static meter, so grid damage never rebuilds the checklist or disturbs the clock.
export function drawDefenseGrid(root,row){
  if(!root)return;
  const view=defenseGridView(row);
  if(!view){if(!root.hidden)root.hidden=true;return;}
  const [label,bonus,value,track]=root.children;
  if(!root.hidden && value.textContent===view.value && label.textContent===view.label && bonus.textContent===view.bonus)return;
  root.hidden=false;
  root.dataset.state=view.state;
  setText(label,view.label);setText(bonus,view.bonus);setText(value,view.value);
  bonus.dataset.earned=String(view.earned);
  track.firstElementChild.style.width=view.percent+'%';
  root.setAttribute('aria-label',view.label);
  root.setAttribute('aria-valuenow',String(view.percent));
  root.setAttribute('aria-valuetext',[view.value,view.bonus].filter(Boolean).join(' · '));
}
