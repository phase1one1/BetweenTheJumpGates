import test from 'node:test';
import assert from 'node:assert/strict';
import {routeLine,contractMeta,contractTerms,boardHead,renderContractDetail,plateOf,quietTag,warLine} from './contract-card.mjs';
import {createContractBoard,chooseRow} from './contract-board.mjs';
import {buildMissionSteps} from '../../packages/sim/mission-brief.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {contractTemplateOf} from '../../packages/sim/mission-art.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionSystemView,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {place,newRegion} from '../../packages/sim/mission-autoplay-support.mjs';

// A small DOM stand-in: enough for the card and board code (no Babylon, no CSS).
function node(tag){
  return {tag,children:[],dataset:{},attrs:{},className:'',textContent:'',parent:null,
    append(...kids){for(const kid of kids){if(typeof kid==='object')kid.parent=this;this.children.push(kid);}},
    prepend(...kids){for(const kid of kids)if(typeof kid==='object')kid.parent=this;this.children.unshift(...kids);},
    replaceChildren(...kids){this.children=[];this.append(...kids);},
    setAttribute(name,value){this.attrs[name]=String(value);},
    contains(other){for(let n=other;n;n=n.parent)if(n===this)return true;return false;},
    querySelectorAll(selector){const out=[];const want=/^\[(data-[a-z-]+)\]$/.exec(selector)?.[1];const walk=n=>{for(const kid of n.children){if(!kid.tag)continue;if(want&&kid.dataset[want.slice(5).replace(/-./g,m=>m[1].toUpperCase())]!==undefined)out.push(kid);walk(kid);}};walk(this);return out;},
    focus(){doc.activeElement=this;}};
}
const doc={activeElement:null,createElement:node,createTextNode:text=>({text}),listeners:{},addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}};
const textOf=n=>n.text!==undefined?n.text:(n.textContent||'')+(n.children??[]).map(textOf).join(' ');
const walk=(n,fn)=>{fn(n);for(const kid of n.children??[])if(typeof kid==='object')walk(kid,fn);};
const all=(n,pred)=>{const out=[];walk(n,x=>{if(pred(x))out.push(x);});return out;};

function boardRows(year=2258,epoch=0){
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;pilot.account.contractLevel=3;// may take an operation
  const definitions=[...missionDefinitions,...generateMissionContracts('contracts-test',year,epoch,{flags:{}})];
  advanceMissionSystem(region,0,definitions);
  place(region,pilot,'epsilon',{portId:'station'});
  return missionSystemView(region,pilot,definitions).contracts;
}
function context(extra={}){
  const taken=[];
  return {taken,banner:(box,file)=>{const frame=node('div');frame.className='mission-art';frame.dataset.art=file;frame.append(node('img'));box.prepend(frame);return frame;},
    actionButton:(root,action,row)=>{const b=node('button');b.textContent=action.label||action.action;b.disabled=action.enabled===false;root.append(b);taken.push([action,row.id]);},
    disclosure:(root,id,label)=>{const d=node('details');const s=node('summary');s.textContent=label;d.append(s);d.id=id;root.append(d);return d;},
    reward:row=>'Pays '+(row.rewards?.credits??0)+' cr. Rare gear 8 %.',collection:target=>{const p=node('p');p.textContent='Collection terms.';target.append(p);},
    pickLevel(){},offerCard:(root,row)=>{const c=node('article');c.textContent='opening '+row.id;root.append(c);},...extra};
}
const normal=text=>text.replace(/\s+/g,' ');

test('escort steps fold into one route line per ship',()=>{
  let escorts=0;
  for(const year of [2258,2259])for(let epoch=0;epoch<4;epoch++)for(const def of generateMissionContracts('contracts-test',year,epoch,{flags:{}})){
    const steps=buildMissionSteps(def),keeps=steps.filter(step=>/^Keep .+ safe until it reaches /.test(step));
    const line=routeLine(steps);
    assert.ok(line,def.id+' has an empty route');
    if(!keeps.length)continue;
    escorts++;
    if(keeps.length>=2){
      assert.ok(line.split(' · ').length<steps.length,def.id+' did not fold the escort legs: '+line);
      const folded=line.split(' · ').find(part=>part.startsWith('Escort '));
      assert.ok(folded,def.id+' has no folded escort: '+line);
      if(/ → /.test(folded))assert.match(folded,/^Escort .+: .+ → .+/);
    }else assert.match(line,/Escort .+ to .+/);
  }
  assert.ok(escorts>0,'no escort contract found to check');
});

test('the terminal rows give short standing lines, a short meta line and a board head',()=>{
  const rows=boardRows();
  assert.ok(rows.length>=3);
  for(const row of rows){
    const terms=Object.fromEntries(contractTerms(row));
    assert.ok(terms.Success&&terms.Failure,row.id);
    assert.match(row.contract.changes[0],/^.+ standing: \+1, or −1 if you fail\.$/,row.id);
    assert.ok(!/^Helps /.test(row.contract.changes.join(' ')),row.id);
    assert.ok(terms.Route,row.id+' has no route');
    const meta=contractMeta(row.contract,contractTemplateOf(row.id));
    assert.match(meta,/^(Supply|[A-Z][a-z]+ · (No jump|\d+ jumps?)) · (Level \d+|No combat|No fight in the job)$/,row.id);
    assert.ok(!/light opposition/i.test(meta),row.id);
    assert.match(boardHead(row.contract),/^Posted by /);
  }
});

test('every contract template renders a detail that keeps everything the old card said',()=>{
  globalThis.document=doc;
  const seen=new Set();
  for(const year of [2258,2259])for(let epoch=0;epoch<4;epoch++){
    for(const row of boardRows(year,epoch)){
      const template=contractTemplateOf(row.id);seen.add(template);
      const host=node('div'),ctx=context();
      renderContractDetail(host,row,{...ctx,reward:ctx.reward(row),collection:target=>ctx.collection(target,row)});
      const text=normal(textOf(host)),brief=row.brief,contract=row.contract;
      assert.ok(text.includes(row.title),row.id);
      for(const part of [brief?.job,row.premise,brief?.success,brief?.failure,contract.effect,...(contract.changes||[]),contract.topic?.title,contract.topic?.text,routeLineOf(row),...(row.needs||[]),'Collection terms.','Rare gear 8 %'])
        if(part)assert.ok(text.includes(normal(part)),row.id+' lost: '+part);
      if(contract.threat)assert.ok(text.includes(contract.threat),row.id);
      if(contract.bounty)assert.ok(text.includes('Wanted')&&text.includes(contract.bounty.hook),row.id);
      if(contract.war>0)assert.match(text,/War level/,row.id);
      assert.ok(!(/No combat/.test(text)&&/light opposition/i.test(text)),row.id+' says no combat with light opposition');
      assert.ok(!/light opposition/i.test(text),row.id+' shows the empty default risk');
      // The disclosure holds the long text; the action bar sits outside it and is the last block.
      const details=all(host,n=>n.tag==='details');assert.equal(details.length,1,row.id);
      const bar=all(host,n=>/contract-detail-bar/.test(n.className));assert.equal(bar.length,1,row.id);
      assert.ok(all(bar[0],n=>n.tag==='button').length>=1,row.id+' has no action in the bar');
      assert.ok(!bar[0].parent.children.slice(bar[0].parent.children.indexOf(bar[0])+1).length,row.id+' action bar is not last');
      // Plates: a template with a plate gets a banner box; one without gets none, and never an image.
      const arts=all(host,n=>/mission-art/.test(n.className)),images=all(host,n=>n.tag==='img');
      if(plateOf(row))assert.equal(arts.length,1,row.id);
      else{assert.equal(arts.length,0,row.id+' ('+template+')');assert.equal(images.length,0,row.id);}
    }
  }
  delete globalThis.document;
  assert.ok(seen.size>=4,'only saw '+[...seen]);
});
function routeLineOf(row){return routeLine(row.steps||[]);}

test('the board keeps the chosen contract across redraws, falls back to the first, and keeps focus on its list button',()=>{
  const rows=boardRows();
  assert.ok(rows.length>=3);
  globalThis.document=doc;
  try{
    const board=createContractBoard(context());
    let root=node('div');
    board.render(root,rows);
    const items=()=>all(root,n=>n.tag==='button'&&n.dataset.contractItem!==undefined);
    assert.equal(items().length,rows.length);
    assert.equal(board.selected,rows[0].id);
    assert.equal(items().filter(n=>n.attrs['aria-pressed']==='true').length,1);
    const pick=items()[2];pick.onclick();
    assert.equal(board.selected,rows[2].id);
    assert.deepEqual(items().map(n=>n.attrs['aria-pressed']),rows.map((_,i)=>i===2?'true':'false'));
    // the detail was redrawn, the list buttons were not
    assert.equal(items()[2],pick);
    assert.ok(textOf(all(root,n=>/contract-detail-host/.test(n.className))[0]).includes(rows[2].title));
    // a redraw (new root, fresh rows) keeps the choice, and gives focus back after the desk dropped it
    pick.focus();for(const fn of doc.listeners.focusin)fn({target:pick});
    doc.activeElement=null;
    root=node('div');board.render(root,rows.map(row=>({...row})));board.restoreFocus(root);
    assert.equal(board.selected,rows[2].id);
    assert.equal(doc.activeElement?.dataset.contractItem,rows[2].id);
    // the chosen contract goes: back to the first one
    root=node('div');board.render(root,rows.filter(row=>row.id!==rows[2].id));
    assert.equal(board.selected,rows[0].id);
    assert.equal(chooseRow(rows,'nope'),rows[0]);
    // empty board draws nothing
    root=node('div');board.render(root,[]);assert.equal(root.children.length,0);
  }finally{delete globalThis.document;}
});

test('an opening scene on the board is drawn by the offer card in the detail panel',()=>{
  const rows=boardRows().map((row,i)=>i===0?{...row,opening:{choice:{id:'x'}}}:row);
  globalThis.document=doc;
  try{
    const ctx=context(),board=createContractBoard(ctx),root=node('div');
    board.render(root,rows);
    assert.ok(textOf(root).includes('opening '+rows[0].id));
    assert.equal(ctx.taken.length,0);
  }finally{delete globalThis.document;}
});

test('a blocked contract is flagged in the list and its Accept stays disabled',()=>{
  const rows=boardRows().map((row,i)=>i===1?{...row,blockedReason:'Dock at the berth to accept.',actions:[{id:'a',action:'accept',label:'Accept and track',enabled:false,reason:'Dock at the berth to accept.'}]}:row);
  globalThis.document=doc;
  try{
    const board=createContractBoard(context()),root=node('div');
    board.render(root,rows);
    const flags=all(root,n=>/contract-item-flag/.test(n.className));
    assert.equal(flags.length,1);
    all(root,n=>n.tag==='button'&&n.dataset.contractItem===rows[1].id)[0].onclick();
    const accept=all(root,n=>n.tag==='button'&&n.textContent==='Accept and track');
    assert.equal(accept.length,1);assert.equal(accept[0].disabled,true);
  }finally{delete globalThis.document;}
});

test('a job without a fight says so truthfully in a war zone, and claims no raised opposition',()=>{
  const quiet={war:2,threat:null,jumps:1},fight={war:2,threat:'Two raiders',level:4,jumps:1};
  assert.equal(quietTag({war:0}),'No combat');assert.equal(quietTag(quiet),'No fight in the job');
  assert.match(warLine(quiet),/pay is raised/);assert.match(warLine(quiet),/may attack you/);assert.doesNotMatch(warLine(quiet),/opposition|level, pay/);
  assert.match(warLine(fight),/level, pay and opposition are raised/);
});
