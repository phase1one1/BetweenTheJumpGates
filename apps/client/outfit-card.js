// The compact outfit stat card. Markup only; outfit-card-model.mjs decides what it says.
// Class-scoped div and span only: flight.css styles bare h4, p, small and strong globally.
import './outfit-card.css';
import {fmt} from './outfit-card-details.mjs';

const make=(parent,tag,className,text)=>{
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text!==undefined)element.textContent=text;
  parent?.append(element);
  return element;
};

// options.art: ()=>Node thumbnail. options.about: false leaves the About toggle out (hover cards).
// options.statView: {trained,keepOpen,toggle(open)} adds the "With pilot skills" switch beside "Show detailed stats".
// Returns {root,slot,actions,notes,price,note}. Callers put their buttons into `actions`, a sentence about those buttons into `notes`,
// and the ammunition row or the mount picker into `slot`.
function renderComparison(root,model,cmp,view) {
  const box=make(root,'div','oc-cmp '+view);
  if(cmp.problem) {
    const alert=make(box,'div','oc-alert');
    make(alert,'strong',undefined,cmp.problem.title);
    alert.append(cmp.problem.text);
  }
  if(cmp.header) {
    const head=make(box,'div','oc-cmp-h');
    if(cmp.isNew)head.textContent=cmp.header;
    else {
      head.append('vs ');
      make(head,'b',undefined,model.counterName);
      head.append(' (fitted)');
    }
  }
  const lines=[...cmp.rows,...cmp.ship];
  if(lines.length) {
    const list=make(box,'ul','oc-dlist');
    for(const row of lines) {
      const li=make(list,'li');
      make(li,'span','oc-k',row.label);
      const value=make(li,'span','oc-v',row.text+' ');
      if(!row.delta)continue;
      const delta=make(value,'span',undefined,'('+row.delta+')');
      delta.dataset.dir=row.dir;
    }
  }
  if(cmp.fit) {
    const fit=make(box,'div','oc-fitline');
    make(fit,'span',undefined,'Fitting');
    const value=make(fit,'span','oc-fitvalue',cmp.fit.text);
    if(cmp.fit.over>0)value.dataset.over='true';
    const bar=make(box,'div','oc-bar');
    const cap=cmp.fit.capacity||1,base=Math.min(cmp.fit.before,cmp.fit.after);
    const basePct=Math.min(100,base/cap*100),extra=Math.min(100-basePct,Math.abs(cmp.fit.after-cmp.fit.before)/cap*100);
    const used=make(bar,'i');used.style.width=basePct+'%';
    const change=make(bar,'i');
    change.dataset.kind=cmp.fit.after<cmp.fit.before?'free':cmp.fit.over>0?'over':'add';
    change.style.left=basePct+'%';change.style.width=extra+'%';
  }
}

export function renderOutfitCard(parent,model,{art,about=true,fieldGuide,foot:showFoot=true,statView}={}) {
  const root=make(parent,'div','oc');
  root.dataset.grade=model.grade;
  root.dataset.itemId=model.id??'';
  if(model.installed)root.dataset.installed='true';
  const head=make(root,'div','oc-head');
  if(art){
    const frame=make(head,'span','oc-art');
    const image=art();
    if(image)frame.append(image);
  }
  const id=make(head,'div','oc-id');
  make(id,'div','oc-name',model.name).title=model.name;
  const type=make(id,'div','oc-type');
  // The slot is left out when it only repeats the type (a drive in the Drive slot).
  const repeats=model.slot&&model.slot.toLowerCase()===model.type.toLowerCase().replace(/^(rare|elite unique|unique) /,'');
  // A plain weapon's type is clear from its mount: "Chin mount · 320 kg".
  make(type,'span','oc-type-text',[model.weapon&&model.grade==='regular'?'':model.type,model.boostLabel,repeats?'':model.slot,model.massText].filter(Boolean).join(' · '));
  if(model.installed)make(type,'span','oc-badge','Fitted');
  if(model.ident)make(root,'div','oc-ident',model.ident);

  if(model.stats.length) {
    const core=make(root,'div','oc-core');
    core.style.setProperty('--n',String(model.stats.length));
    for(const [index,row] of model.stats.entries()) {
      const cell=make(core,'div','oc-stat');
      cell.dataset.stat=row.key;
      const value=make(cell,'div','oc-value');
      make(value,'span','oc-num oc-fitted-value',row.num);
      make(value,'span','oc-num oc-skilled-value',model.skillStats?.[index]?.num??row.num);
      if(row.unit)make(value,'span','oc-unit',row.unit);
      make(cell,'div','oc-label',row.label);
      if(row.delta){
        const delta=make(cell,'div','oc-delta oc-fitted-value',row.delta.text);
        delta.dataset.dir=row.delta.direction;
        delta.title='Compared with '+model.counterName;
      }
      const trained=model.skillStats?.[index]?.delta;
      if(trained){const delta=make(cell,'div','oc-delta oc-skilled-value',trained.text);delta.dataset.dir=trained.direction;delta.title='Compared with '+model.counterName+' with pilot skills';}
    }
  }
  if(model.capacitor){
    const line=make(root,'div','oc-capacitor');
    make(line,'span','oc-k','Capacitor lasts');
    make(line,'span','oc-v oc-fitted-value',model.capacitor.fitted);
    make(line,'span','oc-v oc-skilled-value',model.capacitor.trained);
  }
  if(model.training){
    const section=make(root,'div','oc-skill-preview');
    make(section,'div','oc-skill-heading','Pilot skills · fitted → effective');
    if(model.training.unavailable)make(section,'div','oc-note',model.training.unavailable);
    else if(!model.training.rows.length)make(section,'div','oc-note','No trained skills change this item.');
    for(const row of model.training.rows){
      const line=make(section,'div','oc-skill-row');
      const delta=row.effective-row.fitted,decimals=row.unit.includes('rad')?3:2;
      make(line,'div','oc-skill-value',`${row.label}: ${fmt(row.effective,decimals)}${row.unit} (fitted ${fmt(row.fitted,decimals)}${row.unit}; ${delta>0?'+':'−'}${fmt(Math.abs(delta),decimals)}${row.unit})`);
      make(line,'div','oc-skill-source',[row.skills,row.condition].filter(Boolean).join(' · '));
    }
    make(section,'div','oc-note','Fitted baseline uses the selected ship and power allocation; temporary damage and active effects are shown only when named.');
  }
  // Item boosts precede the tradeoff and signature so they can be read together.
  if(model.boosts?.length) {
    const list=make(root,'ul','oc-boosts');
    list.setAttribute('aria-label','Boosts');
    for(const text of model.boosts)make(list,'li',undefined,text);
  }
  if(model.tradeoff)make(root,'div','oc-tradeoff','Tradeoff · '+model.tradeoff);
  if(model.signature)make(root,'div','oc-signature',model.signature);
  if(model.skillInteraction)make(root,'div','oc-skill-interaction','Pilot skills · '+model.skillInteraction);
  if(model.props.length) {
    const list=make(root,'ul','oc-props');
    for(const text of model.props)make(list,'li',undefined,text);
  }
  if(model.comparison)renderComparison(root,model,model.comparison,'oc-fitted-value');
  if(model.skillComparison)renderComparison(root,model,model.skillComparison,'oc-skilled-value');
  if(model.reqs.length) {
    const reqs=make(root,'div','oc-reqs');
    reqs.setAttribute('aria-label','Requirements');
    for(const req of model.reqs) {
      const chip=make(reqs,'span','oc-req',(req.met?'':'✗ ')+req.text);
      chip.dataset.met=String(req.met);
      if(req.reason)chip.title=req.reason;
    }
    const unmet=model.reqs.find(req=>!req.met&&req.reason);
    if(unmet)make(root,'div','oc-unmet',unmet.reason);
  }
  const slot=make(root,'div','oc-slot');
  // Secondary numbers: collapsed, grouped, two columns. A new card always starts closed.
  const moreRow=make(model.details?.length||statView?root:undefined,'div','oc-more-row');
  let more;
  if(model.details?.length) {
    more=make(moreRow,'details','oc-more');more.open=!!statView?.keepOpen;
    const summary=make(more,'summary',undefined,more.open?'Hide detailed stats':'Show detailed stats');
    more.addEventListener('toggle',()=>{summary.textContent=more.open?'Hide detailed stats':'Show detailed stats';});
    const list=make(more,'dl','oc-details');
    for(const group of model.details) {
      make(list,'div','oc-det-h',group.title);
      for(const [label,value] of group.rows) {
        const row=make(list,'div','oc-det');
        make(row,'dt',undefined,label);
        make(row,'dd',undefined,value);
      }
    }
  }
  if(statView) {
    const view=make(moreRow,'button','oc-stat-view','With pilot skills');
    view.type='button';view.dataset.action='stat-view';view.setAttribute('aria-pressed',String(statView.trained));
    view.title='Show the figures with your pilot’s trained skills';
    view.onclick=()=>statView.toggle(!!more?.open);
  }
  const foot=make(showFoot?root:undefined,'div','oc-foot');
  const price=model.price===undefined?undefined:make(foot,'span','oc-price',model.price);
  const actions=make(foot,'div','oc-actions');
  actions.setAttribute('role','group');
  actions.setAttribute('aria-label','Actions for '+model.name);
  const notes=make(foot,'div','oc-notes');
  let note;
  if(about) {
    const details=make(root,'details','oc-about');
    make(details,'summary',undefined,'About');
    const body=make(details,'div','oc-about-body');
    const meta=[model.about.origin,model.about.acquisition].filter(Boolean).join(' · ');
    if(meta)make(body,'div','oc-about-meta',meta);
    if(model.about.quote)make(body,'div','oc-quote','“'+model.about.quote.text+'” — '+model.about.quote.by);
    if(model.about.description)make(body,'div','oc-about-text',model.about.description);
    if(fieldGuide) {
      const link=make(body,'a','oc-guide','Equipment field guide ↗');
      link.href=fieldGuide;link.target='_blank';link.rel='noopener';
    }
    note=body;
  }
  return {root,slot,foot,actions,notes,price,note};
}
