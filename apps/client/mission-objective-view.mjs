// What the flight mission panel says about the active node's time limit and objectives. The server decides (timeLeft, timerHeld and each
// objective row's line and status in missionSystem.active); this only words them.
import {setText} from './dom-text.mjs';
import {sceneWaitingText} from './mission-guidance.mjs';

export const CLOCK_WARNING_SECONDS=60;

export function clockText(seconds){
  const whole=Math.max(0,Math.ceil(Number.isFinite(seconds)?seconds:0));
  return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
}

// The countdown line, or null when the node has no time limit. A node can name its own clock (`clockLabel`: "Arrives in"). A clock that waits for arrival says so and does not warn.
export function clockView(row,charges,traffic){
  if(!row||!Number.isFinite(row.timeLeft)||!['active',undefined].includes(row.status))return null;
  if(row.timerHeld)return {text:'Time limit '+clockText(row.timeLeft)+' · starts when you '+(row.timerStarts==='flight'?'lift off':'arrive'),warning:false};
  const platforms=chargingPlatforms(row.runId,charges,traffic);
  if(platforms.length)return {text:(row.clockLabel??'Grid fires in')+' '+clockText(row.timeLeft),warning:row.timeLeft<=CLOCK_WARNING_SECONDS,platforms};
  return {text:(row.clockLabel??'Time left')+' '+clockText(row.timeLeft),warning:row.timeLeft<=CLOCK_WARNING_SECONDS};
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

const openRun=row=>!!row&&row.joined!==false&&!['success','failure'].includes(row.status);
const countsDown=row=>!!clockView(row)&&!row.timerHeld;
// The most pressing first: the shortest running clock, then those without one.
const byUrgency=(a,b)=>(countsDown(a)?a.timeLeft:Infinity)-(countsDown(b)?b.timeLeft:Infinity)||0;

// The alert banner. It speaks for the tracked mission. Another joined mission is only named, with its clock, unless under a minute is left or nothing is
// tracked: then its alert shows in full. `panelHidden`: the flight panel's own step and clock are out of sight
// (docked, or behind a dialog), so the banner carries the tracked mission's.
export function alertView(model,{panelHidden=false}={}){
  const tracked=openRun(model?.active)?model.active:null;
  const all=model?.policyVersion===2?(model.activeRuns??[]).filter(openRun):tracked?[tracked]:[];
  const away=row=>row.scene?.here?'':sceneWaitingText(row);// at the berth the scene itself is on screen
  const step=row=>[row.instruction||row.next,away(row)].filter(text=>typeof text==='string'&&text).join(row.instruction?' ':'. ');
  const message=row=>typeof row.alert==='string'&&row.alert||(row===own&&panelHidden&&(countsDown(row)||away(row))?step(row):'');
  const own=all.find(row=>row.runId===tracked?.runId);
  const waiting=all.filter(row=>row!==own&&(row.alert||countsDown(row))).sort(byUrgency);
  const lead=own?message(own)?own:undefined:waiting.find(row=>row.alert);
  const clock=lead&&(panelHidden||lead!==own)?clockView(lead):null;
  const others=waiting.filter(row=>row!==lead),next=others[0],soon=next&&clockView(next);
  return {
    text:lead?lead.title+' · '+message(lead):'',
    clock,
    also:next?['Also: '+next.title,soon?.warning&&next.alert,soon?.text,others.length>1&&others.length-1+' more in the Journal'].filter(Boolean).join(' · '):'',
    alsoWarning:!!soon?.warning
  };
}

const isOptional=item=>String(item.id).includes(':optional:');
function hudObjectives(row){
  if(row?.objectiveType==='choice')return [];
  return (row?.objectives??[]).filter(item=>!isOptional(item));
}
const optionalRows=row=>row?.objectiveType==='choice'||row?.joined===false?[]:(row?.objectives??[]).filter(isOptional);
// The ships an open optional objective is about: the HUD always names their markers in full, on screen and at its edge.
export const optionalTargets=row=>optionalRows(row).filter(item=>item.status==='active'&&item.targetId).map(item=>item.targetId);

// Where the pilot is in the area a step keeps it in (missionSystem.active.area, packages/sim/mission-area.mjs).
export function areaView(row){
  const inside=row?.area?.inside;
  if(!Number.isFinite(inside)||!['active',undefined].includes(row.status))return null;
  const place=row.area.label??'the area',away=Math.abs(inside)<1000?Math.abs(inside)+' m':(Math.abs(inside)/1000).toFixed(1)+' km';
  return inside<0?{text:'Outside '+place+' by '+away+' · go back',warning:true}:{text:'Inside '+place+' by '+away,warning:false};
}

// One grid gets the dedicated meter. Other objectives and older runs keep their text.
const gridObjective=rows=>rows.find(item=>item.showProgressOnHud && Number.isFinite(item.grid?.percent) && typeof item.grid.label==='string' && item.grid.label.trim());

export function checklistView(row){
  const rows=hudObjectives(row),meter=gridObjective(rows);
  const list=rows.filter(item=>item!==meter && !item.unlisted && (rows.length>1||item.showProgressOnHud||item.showLineOnHud))
    .map(item=>({done:item.status==='complete',text:item.showProgressOnHud?item.progress:[item.line||item.text,item.showLineOnHud&&item.note].filter(Boolean).join(' · ')}));
  // An optional objective is listed from the moment it opens, with its pay, and stays ticked or struck out until the step ends.
  for(const item of optionalRows(row))list.push({done:item.status==='complete',...(item.status==='failed'&&{lost:true}),text:item.text+(item.credits?' · '+item.credits+' cr':'')});
  // At the moment of defeat the panel says that there is a second try, and where (the button itself stays in the Journal).
  if(row?.actions?.some(action=>action.action==='retryStep'&&action.enabled!==false))list.unshift({done:false,note:true,text:'You can try again from the Journal (N)'});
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
