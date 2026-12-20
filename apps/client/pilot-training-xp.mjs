import {PILOT_TRAINING_MAX_LEVEL,pilotTrainingLevel,pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';

export function trainingXpProgress(xp){
  if(!Number.isFinite(xp))return null;
  const bounded=Math.max(0,Math.min(xp,pilotTrainingXpForLevel(PILOT_TRAINING_MAX_LEVEL)));
  const level=pilotTrainingLevel(bounded);
  if(level===PILOT_TRAINING_MAX_LEVEL)return {level,next:null,progress:1};
  const current=pilotTrainingXpForLevel(level),next=pilotTrainingXpForLevel(level+1);
  return {level,next:level+1,progress:(bounded-current)/(next-current)};
}

const presented=new WeakMap();
export function updateTrainingXp(root,xp){
  const state=trainingXpProgress(xp);
  if(!state){root.hidden=true;presented.delete(root);return;}
  const signature=`${state.level}:${state.progress}`;
  if(!root.hidden&&presented.get(root)===signature)return;
  root.hidden=false;presented.set(root,signature);
  const percent=Math.round(state.progress*100);
  root.children[0].textContent=`LVL ${state.level}`;
  root.children[1].firstElementChild.style.width=`${state.progress*100}%`;
  root.children[2].textContent=state.next===null?'MAX':`LVL ${state.next}`;
  root.setAttribute('aria-valuenow',String(percent));
  root.setAttribute('aria-valuetext',state.next===null?`Level ${state.level}, maximum level`:`Level ${state.level}, ${percent}% toward level ${state.next}`);
}

// One bounded sequence per burst of level gains. Inputs are authoritative pilot
// snapshots; landing, reconnecting or switching pilots establishes a baseline.
export function createTrainingXpController(root,{flightPoints,dockBadge,cue=()=>{},schedule=setTimeout,cancel=clearTimeout}={}){
  let pilotId,previousXp,eligible=false,phase='',timer,targetXp,startLevel;
  const points=root.children[3],fill=root.children[1].firstElementChild;
  function clear(){if(timer!==undefined)cancel(timer);timer=undefined;if(phase){phase='';delete root.dataset.phase;points.textContent='';presented.delete(root);}}
  function draw(xp){presented.delete(root);updateTrainingXp(root,xp);}
  function setPoints(){const gained=trainingXpProgress(targetXp).level-startLevel;points.textContent=`+${gained} skill ${gained===1?'point':'points'}`;}
  function showPoints(){
    draw(targetXp);setPoints();
    if(phase==='points'){delete root.dataset.phase;void points.offsetWidth;}
    root.dataset.phase=phase='points';
    if(timer!==undefined)cancel(timer);
    timer=schedule(()=>{timer=undefined;phase='';delete root.dataset.phase;points.textContent='';},1000);
  }
  function begin(xp,level){
    targetXp=xp;startLevel=level;root.dataset.phase=phase='filling';fill.style.width='100%';
    timer=schedule(()=>{timer=undefined;root.dataset.phase=phase='hold';setPoints();cue();timer=schedule(()=>{timer=undefined;showPoints();},300);},150);
  }
  // Spending a point changes no XP. Keep this independent of the level-up animation.
  let lastBalance;
  function showBalance(pilot,level){
    let points=0;
    if(level&&pilot.training.editable!==false){
      points=level-1;
      const ranks=pilot.training.ranks;
      for(const id in ranks)points-=ranks[id];
    }
    const balance=points>0?(pilot.docked?-points:points):0;
    if(balance===lastBalance)return;
    lastBalance=balance;
    const label=points+' skill point'+(points===1?'':'s');
    if(flightPoints){
      flightPoints.hidden=balance<=0;
      flightPoints.firstElementChild.textContent=balance>0?label:'';
    }
    if(dockBadge){
      dockBadge.hidden=balance>=0;
      dockBadge.textContent=balance<0?String(points):'';
      dockBadge.title=balance<0?label+' available':'';
      dockBadge.setAttribute('aria-label',dockBadge.title);
    }
  }
  function update(pilot){
    const xp=pilot?.training?.xp,progress=trainingXpProgress(xp),id=pilot?.id;
    showBalance(pilot,progress?.level);
    const flying=!!id&&!!progress&&!pilot.docked&&!pilot.jump&&!pilot.hyper&&!pilot.disabled&&!(pilot.trainingRecoverySeconds>0)&&pilot.training?.editable!==false;
    if(!flying||!eligible||id!==pilotId||xp<previousXp){clear();updateTrainingXp(root,xp);}
    else if(phase&&xp!==targetXp){
      const previous=trainingXpProgress(targetXp);targetXp=xp;
      if(phase==='points'){
        if(progress.level>previous.level)showPoints();
        else if(progress.progress!==previous.progress)draw(targetXp);
      }else if(phase==='hold'&&progress.level>previous.level)setPoints();
    }else if(phase){
      // An unchanged snapshot must not restart the cue or its timers.
    }else if(progress.level>trainingXpProgress(previousXp).level)begin(xp,trainingXpProgress(previousXp).level);
    else updateTrainingXp(root,xp);
    pilotId=id;previousXp=xp;eligible=flying;
  }
  return {update,close(){clear();showBalance();eligible=false;pilotId=previousXp=undefined;root.hidden=true;presented.delete(root);}};
}
