// Fleet battle HUD pieces (sim fleet-battle.mjs and target-designation.mjs, plan docs/plans/chapters/ch4-civil-war.md items 1 and 2).
// The server decides everything: snapshot `battle:{allies,enemies,allyFailBelow?}` (fractions 0..1), `designated:[{id,until}]` and `designationLock:{id,progress}`.
// This only words and shapes them.
const clamp=value=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));
const percent=new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:10});

// The strength bar: two fill widths in percent and a line of text, or null when there is no battle.
export function battleBarView(battle){
  if(!battle||!Number.isFinite(battle.allies)||!Number.isFinite(battle.enemies))return null;
  const allies=Math.round(clamp(battle.allies)*100),enemies=Math.round(clamp(battle.enemies)*100);
  const limit=battle.allyFailBelow;
  if(Number.isFinite(limit)&&limit>0&&limit<=1){
    const threshold=percent.format(limit),below=battle.allies<limit;
    const crosses=below!==(allies/100<limit);
    const strength=crosses?(below?'<':'≥')+threshold:allies+'%';
    return {allies:crosses?100*battle.allies:allies,enemies,limit:100*limit,
      text:'Our line '+strength+' (fail below '+threshold+') · Enemy '+enemies+'%',warning:allies<=40};
  }
  return {allies,enemies,text:'Our line '+allies+'% · Enemy '+enemies+'%',warning:allies<=40};
}

// Bracket and lock-ring cues for the contact HUD: [{entity,text,lock,progress}] for marked ships and the ship being locked.
export function designationCues(state){
  const out=[],traffic=state?.traffic??[];
  const find=id=>traffic.find(ship=>ship.id===id);
  for(const row of state?.designated??[]){
    const entity=find(row.id);
    if(entity)out.push({entity,lock:false,text:'MARKED · '+entity.name+' · '+Math.max(0,Math.ceil(row.until))+' s'});
  }
  const lock=state?.designationLock,locked=lock&&find(lock.id);
  if(locked&&!out.some(cue=>cue.entity===locked&&cue.lock))out.push({entity:locked,lock:true,progress:clamp(lock.progress),text:'Locking · '+Math.round(clamp(lock.progress)*100)+'%'});
  return out;
}

// DOM: the two-colour bar under the objective. Rebuilt never; only widths and text change, and only when they do.
export function drawBattleBar(root,battle){
  if(!root)return;
  const view=battleBarView(battle);
  root.hidden=!view;
  if(!view)return;
  const [ally,enemy,text]=[root.querySelector('[data-side=allies]'),root.querySelector('[data-side=enemies]'),root.querySelector('span')];
  if(ally&&ally.style.width!==view.allies+'%')ally.style.width=view.allies+'%';
  if(enemy&&enemy.style.width!==view.enemies+'%')enemy.style.width=view.enemies+'%';
  if(view.limit!==undefined){
    if(root.style.getPropertyValue('--ally-limit')!==view.limit+'%'){
      root.style.setProperty('--ally-limit',view.limit+'%');
      root.classList.add('has-limit');
    }
  }else if(root.classList.contains('has-limit')){
    root.classList.remove('has-limit');
    root.style.removeProperty('--ally-limit');
  }
  if(text&&text.textContent!==view.text){
    text.textContent=view.text;
    root.setAttribute('aria-label','Fleet strength · '+view.text);
  }
  root.dataset.warning=String(view.warning);
}

// The covered ward's strain bar (sim mission-cripple.mjs): snapshot `ward:{group,name,strain}`, strain 0..1 of what the node allows. Shown instead of a hull bar.
export function wardBarView(ward){
  if(Number.isFinite(ward?.hull))return {strain:ward.hull,text:ward.name+' · '+ward.hull+'% hull'+
    (ward.critical?' · critical at '+ward.critical+'%':'')+(ward.hit?' · under fire':''),warning:ward.hull<=50||!!ward.hit};
  if(!ward||!Number.isFinite(ward.strain))return null;
  const strain=Math.round(clamp(ward.strain)*100);
  return {strain,text:(typeof ward.name==='string'&&ward.name?ward.name:'Ward')+' · '+strain+'% strain',warning:strain>=50};
}
export function drawWardBar(root,ward){
  if(!root)return;
  const view=wardBarView(ward);
  root.hidden=!view;
  if(!view)return;
  const fill=root.querySelector('i'),text=root.querySelector('span');
  if(fill&&fill.style.width!==view.strain+'%')fill.style.width=view.strain+'%';
  if(text&&text.textContent!==view.text){
    text.textContent=view.text;
    root.setAttribute('aria-label',view.text);
    root.dataset.hull=String(Number.isFinite(ward.hull));
  }
  root.dataset.warning=String(view.warning);
}

// Compare the remaining share of each loss margin. A contextual fleet bar
// with no failure threshold never displaces a ship the player must protect.
export function meterPriority(grid,battle,ward){
  const margins=[];
  if(Number.isFinite(grid?.percent))margins.push(['defenseGrid',grid.percent/100]);
  if(Number.isFinite(ward?.strain))margins.push(['wardBar',1-ward.strain]);
  if(Number.isFinite(ward?.hull)){
    const floor=ward.critical??0;
    margins.push(['wardBar',(ward.hull-floor)/Math.max(1,100-floor)]);
  }
  if(Number.isFinite(battle?.allies)&&Number.isFinite(battle.enemies)){
    const limit=battle.allyFailBelow;
    margins.push(['battleBar',limit>0?(battle.allies-limit)/Math.max(1-limit,.001):2]);
  }
  return margins.sort((a,b)=>a[1]-b[1]).map(([id])=>id);
}

export function orderMeters(byId,grid,battle,ward){
  const ids=meterPriority(grid,battle,ward);
  for(const [index,id] of ids.entries()){
    const bar=byId(id);
    if(!bar)continue;
    const role=ids.length===1?'solo':index?'secondary':'primary';
    if(bar.dataset.priority!==role)bar.dataset.priority=role;
    if(index&&bar.previousElementSibling!==byId(ids[index-1]))byId(ids[index-1])?.after(bar);
  }
}
