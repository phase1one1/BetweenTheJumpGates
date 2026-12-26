import {noteRedraw} from './redraw-watch.js';
import {FREE_RESET_LEVEL,freeReset,trainingRefusal} from '../../packages/sim/pilot-training-resets.mjs';
import {trainingHull} from '../../packages/sim/flight-content.mjs';
import {boardingOdds} from '../../packages/sim/boarding-odds.mjs';
import {COLD_DRIFT_SECONDS,DOGFIGHT_SECONDS,PILOT_TRAINING_ACTIVE_BONUSES,PILOT_TRAINING_MAX_LEVEL,PILOT_TRAINING_PREREQUISITE_RANK,pilotTrainingXpForLevel,trainedHoldCapacity} from '../../packages/sim/pilot-training.mjs';

const count=ranks=>Object.values(ranks).reduce((n,v)=>n+v,0);
const labels={beam:'Beam optics',gun:'Projectile guns',missile:'Missile systems',charge:'Capacitors',shield:'Shield power',drive:'Main drive',jets:'Thrusters',veteran:'Veteran pilot',active:'Active techniques',weapons:'Weapons engineering',reactor:'Reactor engineering',rocket:'Rocket engineering',piloting:'Piloting'};
const pretty=value=>labels[value]??String(value??'').replaceAll('_',' ').replaceAll('-',' ');
const reasons={level:'Level requirement not met',gate:'Level requirement not met',prerequisite:`Train the preceding skill to rank ${PILOT_TRAINING_PREREQUISITE_RANK} first`,specialty:'Only one finale per discipline',overspend:'No points available',rank:'Invalid rank',unknown:'Unknown skill'};
const errorText=error=>reasons[error.code]??String(error.code??'Invalid allocation').replaceAll('_',' ').replaceAll('-',' ');
export const pilotTrainingUiKey=pilot=>JSON.stringify([pilot?.training?.xp,pilot?.training?.resets,pilot?.training?.revision,pilot?.training?.ranks,pilot?.training?.editable,pilot?.training?.technique?.slot,pilot?.docked,pilot?.disabled,Number.isFinite(pilot?.hull)&&pilot.hull<=0,pilot?.trainingRecoverySeconds]);
export const trainingRestriction=pilot=>trainingRefusal(pilot,!!pilot?.training?.technique?.slot);

// Only a new server snapshot may change ranks, points or reset balance.
export function createTrainingEditor(adapter,submit){
  const skills=adapter?.catalogue??[];
  let ranks={},revision,level=1,xp=0,selected=skills[0]?.id,resets=0,free=false,confirming=false,pending=false,editable=true,message='',restriction='';
  function reset(){
    ranks={};revision=undefined;level=1;xp=resets=0;selected=skills[0]?.id;
    free=confirming=pending=false;editable=true;message=restriction='';
  }
  function sync(training,blocked='',pilot){
    if(!training||!adapter){reset();return;}
    if(editable!==(training.editable!==false))reset();
    editable=training.editable!==false;
    restriction=blocked;
    xp=training.xp??0;level=adapter.level(xp);resets=training.resets??0;
    // The price shown for a reset must not change under an open confirmation.
    if(free!==freeReset(pilot)){free=freeReset(pilot);confirming=false;}
    if(revision!==(training.revision??0)){
      ranks=Object.fromEntries(skills.map(s=>[s.id,training.ranks?.[s.id]??0]));
      revision=training.revision??0;
      pending=confirming=false;message='';
    }
    if(restriction||!free&&!resets)confirming=false;
  }
  const state=()=>({skills,ranks,revision,level,xp,selected,resets,free,confirming,pending,editable,message,restriction,ready:revision!==undefined,available:level-1-count(ranks)});
  function blocked(){
    if(revision===undefined)return 'Waiting for pilot training';
    if(!editable)return 'Training is read-only during replay';
    if(pending)return 'Waiting for training confirmation';
    return restriction||(!submit?'Training is unavailable':'');
  }
  function resetReason(){
    return blocked()||(!free&&!resets?(level<FREE_RESET_LEVEL?'Dock at a port to reset skills for free':'No banked reset. You earn one after chapter 3 and one after the campaign'):!count(ranks)?'No spent points to return':'');
  }
  function reason(id){
    const skill=skills.find(s=>s.id===id);if(!skill)return 'Unknown skill';
    const guard=blocked();if(guard)return guard;
    const value=ranks[id]??0;if(value>=5)return 'Mastered';
    const result=adapter.validate({...ranks,[id]:value+1},level);
    if(result.ok)return '';
    const error=result.errors.find(e=>e.id===id)??result.errors[0]??{};
    if(error.code==='prerequisite'){
      const previous=skills.find(p=>p.path===skill.path&&p.discipline===skill.discipline&&p.depth===skill.depth-1);
      return `Train ${previous?.name??'the preceding skill'} to rank ${PILOT_TRAINING_PREREQUISITE_RANK} first`;
    }
    if(error.code==='gate')return `Level ${skill.gate+value} required`;
    return errorText(error);
  }
  function request(action){
    pending=true;confirming=false;message='';
    submit({revision,...action});return true;
  }
  return {sync,state,reset,reason,resetReason,factors:adapter?.factors??[],
    select(id){selected=id;},
    train(skillId){return !confirming&&!reason(skillId)&&request({action:'train',skillId});},
    confirmReset(value){confirming=value&&!resetReason();},
    resetSkills(){return confirming&&!resetReason()&&request({action:'reset'});},
    result(result){
      if(!pending||result?.ok)return;
      pending=result?.revision>revision;
      message=result?.reason||'Training could not be changed. Try again.';
    }};
}

function add(parent,tag,text='',className=''){const el=document.createElement(tag);el.textContent=text;if(className)el.className=className;parent.append(el);return el;}
function button(parent,text,action,focus,disabledReason=''){
  const el=add(parent,'button',text);el.type='button';el.dataset.trainingFocus=focus;el.disabled=!!disabledReason;el.title=disabledReason;el.onclick=action;return el;
}
export function trainingRankValue(skill,rank,factors){
  if(!rank)return '—';
  if(skill.id==='active-2')return (DOGFIGHT_SECONDS[rank-1]??0)+' s';
  if(skill.id==='cold-1')return (COLD_DRIFT_SECONDS[rank-1]??0)+' s';
  if(skill.id==='transfer-1')return `${PILOT_TRAINING_ACTIVE_BONUSES.shieldTransferConversion[rank-1]??0} shield per charge`;
  if(skill.id==='active-1'){const factor=factors[rank]??0;return `${+(100*skill.maximum*factor).toFixed(2)}% speed · −${+(100*PILOT_TRAINING_ACTIVE_BONUSES.secondWindDrain*factor).toFixed(2)}% drain`;}
  if(skill.path==='breach')return `+${+(100*skill.maximum*(factors[rank]??0)).toFixed(2)} points`;
  if(skill.path==='prize')return `+${+(100*skill.maximum*(factors[rank]??0)).toFixed(2)}% relative`;
  if(skill.brakingMaximum)return `${+(100*skill.maximum*(factors[rank]??0)).toFixed(2)}% drift correction · ${+(100*skill.brakingMaximum*(factors[rank]??0)).toFixed(2)}% braking`;
  return +(100*(skill.maximum??0)*(factors[rank]??0)).toFixed(2)+'%';
}
const capacitySkill=skill=>skill.path==='cargo'||skill.path==='mass';
const boardingSkill=skill=>skill.path==='breach'||skill.path==='prize';
export function capacityPreview(hull,skill,ranks){
  if(!hull||!capacitySkill(skill))return '';
  const next=trainingHull(hull,ranks);
  return skill.path==='cargo'?next.cargoCrates+' crates':next.outfitMassKg+' kg';
}
export function escortCapacityPreview(hires,saved,draft){
  if(!hires?.length)return '';
  const total=ranks=>hires.reduce((sum,hire)=>sum+trainedHoldCapacity(hire.baseCapacity??hire.capacity,ranks),0);
  const current=total(saved),planned=total(draft);
  return 'Escorts · '+current+(current===planned?'':' → '+planned)+' crates';
}
export function renderTraining(parent,editor,redraw,{artUrl,hull,hires}={}){
  noteRedraw('pilot training');
  const s=editor.state(),wrap=add(parent,'section','','pilot-training');
  if(!s.skills.length){add(wrap,'p','Pilot training is unavailable.');return;}
  if(!s.ready){add(wrap,'p','Waiting for pilot training.');return;}
  const update=fn=>()=>{fn();redraw();};
  const skill=s.skills.find(x=>x.id===s.selected)??s.skills[0];
  const summary=add(wrap,'div','','pilot-training-summary');
  const stats=add(summary,'div','','pilot-training-stats');
  const spent=count(s.ranks);
  add(stats,'strong',`${s.available} skill point${s.available===1?'':'s'} available`,'pilot-training-points');
  stats.append(document.createTextNode(` · ${spent} spent · Level ${s.level} · ${s.level>=PILOT_TRAINING_MAX_LEVEL?`${s.xp} XP · maximum level`:`${s.xp} / ${pilotTrainingXpForLevel(s.level+1)} XP`}`));
  const actions=add(summary,'div','','pilot-training-actions');
  const banked=`${s.resets} skill reset${s.resets===1?'':'s'}`;
  if(s.free)add(actions,'strong',`Free reset while docked · below level ${FREE_RESET_LEVEL}`);
  if(!s.free||s.resets)add(actions,'strong',banked+' banked');
  if(s.confirming){
    add(wrap,'h3','Reset all skills?');
    add(wrap,'p',`${s.free?'Free while docked. Returns':'Use 1 skill reset to return'} ${spent} spent point${spent===1?'':'s'}. All ranks will be cleared. You keep your level and XP.`);
    button(wrap,'Cancel',update(()=>editor.confirmReset(false)),'back');
    button(wrap,'Confirm reset',update(()=>editor.resetSkills()),'confirm',editor.resetReason());
    return;
  }
  button(actions,'Reset all skills',update(()=>editor.confirmReset(true)),'reset',editor.resetReason());
  const notice=add(wrap,'p',!s.editable?'Training is read-only during replay.':s.message||s.restriction||(s.pending?'Waiting for training confirmation.':'Ranks take effect immediately. '+(s.level<FREE_RESET_LEVEL?`Until level ${FREE_RESET_LEVEL}, resetting is free at any port. After that you`:'A reset uses a banked one, anywhere. You')+' earn one after chapter 3 and one after the campaign.'),'pilot-training-notice');
  notice.setAttribute('role','status');
  const grid=add(wrap,'div','','pilot-training-grid'),sidebar=add(grid,'div','','pilot-training-areas'),paths=add(grid,'div','','pilot-training-paths'),detail=add(grid,'aside','','pilot-training-detail');
  for(const area of [...new Set(s.skills.map(x=>x.discipline))]){
    const first=s.skills.find(x=>x.discipline===area),points=s.skills.filter(x=>x.discipline===area).reduce((n,x)=>n+s.ranks[x.id],0);
    const b=button(sidebar,`${pretty(area)} · ${points} point${points===1?'':'s'}`,update(()=>editor.select(first.id)),'area-'+area);b.setAttribute('aria-pressed',String(skill.discipline===area));
  }
  // The independent capacity skills share a column, without a prerequisite arrow.
  const groups=Map.groupBy(s.skills.filter(x=>x.discipline===skill.discipline),x=>capacitySkill(x)?'Ship capacity':boardingSkill(x)?'Boarding operations':x.pathName??pretty(x.path));
  for(const [title,group] of groups){
    const column=add(paths,'div','','pilot-training-path');add(column,'h4',title);
    for(const x of group.sort((a,b)=>a.depth-b.depth)){
      const previous=s.skills.find(p=>p.path===x.path&&p.discipline===x.discipline&&p.depth===x.depth-1);
      if(previous){const link=add(column,'div','↓','pilot-training-link');link.setAttribute('aria-hidden','true');}
      const why=editor.reason(x.id);
      const node=add(column,'div','','pilot-training-node');node.dataset.state=s.ranks[x.id]>0?'learned':why?'locked':'available';
      const b=button(node,'',update(()=>editor.select(x.id)),'skill-'+x.id);b.setAttribute('aria-pressed',String(x.id===skill.id));
      b.setAttribute('aria-label',`${x.name}, rank ${s.ranks[x.id]} of 5, ${s.ranks[x.id]?'learned':why||'available'}`);
      const url=artUrl?.(x.id);if(url){const img=document.createElement('img');img.src=url;img.alt='';img.onerror=()=>img.remove();b.append(img);}
      else add(b,'span',x.name.split(/\s+/).map(word=>word[0]).slice(0,2).join(''),'pilot-training-fallback');
      const label=add(node,'div','','pilot-training-node-label');add(label,'span',x.name,'pilot-training-node-name');add(label,'span',`Rank ${s.ranks[x.id]} / 5`,'pilot-training-node-rank');
    }
  }
  add(detail,'small',`TIER ${skill.depth} · ${skill.active?'ACTIVE':'PASSIVE'}`);add(detail,'h4',skill.name);
  const plus=editor.reason(skill.id);
  const previous=s.skills.find(p=>p.path===skill.path&&p.discipline===skill.discipline&&p.depth===skill.depth-1);
  if(previous&&s.ranks[previous.id]<PILOT_TRAINING_PREREQUISITE_RANK&&!plus.includes(previous.name))
    add(detail,'p',`Requires ${previous.name} rank ${PILOT_TRAINING_PREREQUISITE_RANK}.`,'pilot-training-requirement');
  if(skill.description)add(detail,'p',skill.description);
  const next={...s.ranks,[skill.id]:Math.min(5,s.ranks[skill.id]+1)};
  if(boardingSkill(skill)){
    const key=skill.path==='breach'?'loot':'hijack',current=boardingOdds(.64,s.ranks,0,0)[key],projected=boardingOdds(.64,next,0,0)[key];
    const pct=n=>+(100*n).toFixed(2)+'%';
    add(detail,'strong',`Example · 64% base · equal class: ${pct(current)}${current!==projected?' → '+pct(projected):''}`,'pilot-capacity-current');
  }
  const capacity=capacityPreview(hull,skill,s.ranks);
  if(capacity){
    const projected=capacityPreview(hull,skill,next);
    add(detail,'strong',hull.name+' · '+capacity+(capacity!==projected?' → '+projected:''),'pilot-capacity-current');
  }
  if(skill.path==='cargo'&&hires?.length)add(detail,'strong',escortCapacityPreview(hires,s.ranks,next),'pilot-capacity-current');
  for(let n=1;n<=5;n++){
    if(capacity){
      const row=add(detail,'div','','pilot-capacity-rank');
      if(s.ranks[skill.id]===n)row.setAttribute('aria-current','true');
      add(row,'span','Rank '+n);
      add(row,'span','+'+trainingRankValue(skill,n,editor.factors));
      add(row,'span',capacityPreview(hull,skill,{...s.ranks,[skill.id]:n}));
      add(row,'small',`L${skill.gate+n-1}+`,'pilot-training-level');
    }else{
      const row=add(detail,'div',`Rank ${n} · ${trainingRankValue(skill,n,editor.factors)} `);
      if(s.ranks[skill.id]===n)row.setAttribute('aria-current','true');
      add(row,'small',`(L${skill.gate+n-1}+)`,'pilot-training-level');
    }
  }
  if(plus&&s.editable&&!s.restriction&&!s.pending)add(detail,'p',plus,'pilot-training-notice');
  button(detail,'Train +1',update(()=>editor.train(skill.id)),'plus',plus);
}
