import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignReplayUi,hasTerminalCampaignReplay,replayUiKey} from './campaign-replay-ui.mjs';

class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.hidden=false;this.open=false;this._text='';}
  append(child){this.children.push(child);child.parent=this;}
  before(child){const index=this.parent.children.indexOf(this);this.parent.children.splice(index,0,child);child.parent=this.parent;}
  set textContent(value){this._text=value;this.children=[];}
  get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
  setAttribute(){}
  replaceChildren(){this.children=[];}
  showModal(){this.open=true;}
  focus(){this.focused=true;}
  close(){this.open=false;}
  remove(){this.parent.children=this.parent.children.filter(child=>child!==this);}
  querySelector(selector){return this.find(node=>selector==='#'+node.id);}
  find(predicate){for(const child of this.children){if(predicate(child))return child;const nested=child.find(predicate);if(nested)return nested;}return null;}
}
function setup({banner}={}){
  const body=new Element('body');globalThis.document={body,createElement:tag=>new Element(tag)};
  const sent=[];let refreshes=0,terminalRoot,ui;
  ui=createCampaignReplayUi({send:(...args)=>sent.push(args),refresh:()=>{refreshes++;if(terminalRoot){terminalRoot.replaceChildren();ui.renderTerminal(terminalRoot);}},pause:()=>{},banner});
  return {body,ui,sent,set terminalRoot(value){terminalRoot=value;},get refreshes(){return refreshes;}};
}
test('library groups completed missions, requires docking, and starts the chosen run',()=>{
  const {ui,sent}=setup();ui.openJournal();assert.deepEqual(sent,[['library']]);
  ui.receive({action:'library',ok:true,library:[{runId:'r1',chapter:1,title:'First',canApply:false,reason:'Shared missions are practice only.'},{runId:'r2',chapter:2,title:'Second',canApply:true}]});
  const root=new Element('div');ui.renderLibrary(root,{docked:false});assert.match(root.textContent,/Chapter 1.*First.*Outcome locked.*practice only.*Chapter 2.*Second/);
  assert.equal(root.find(n=>n.textContent==='Replay Mission').disabled,true);
  const docked=new Element('div');ui.renderLibrary(docked,{docked:true});
  const lockedStart=docked.find(n=>n.dataset.replayRun==='r1').find(n=>n.textContent==='Replay Mission');assert.equal(lockedStart.disabled,undefined);lockedStart.onclick();
  assert.deepEqual(sent.at(-1),['start',{runId:'r1'}]);
  docked.find(n=>n.dataset.replayRun==='r2').find(n=>n.textContent==='Replay Mission').onclick();
  assert.deepEqual(sent.at(-1),['start',{runId:'r2'}]);
});
test('resolved global outcomes without a pilot run show history without a replay action',()=>{
  const {ui,sent}=setup();ui.openJournal();ui.receive({action:'library',ok:true,library:[{missionId:'ch2-geometry',chapter:2,title:'Geometry of Shadows',replayable:false,canApply:false,reason:'The chapter is resolved, but its outcome is unavailable.',official:null},{missionId:'ch3-ship-of-tears',chapter:3,title:'Ship of Tears',replayable:false,canApply:false,reason:'The chapter is resolved, but its outcome is unavailable.',official:{choices:[],optional:[],epilogue:''}}]});
  const root=new Element('div');ui.renderLibrary(root,{docked:true});
  assert.match(root.textContent,/Geometry of Shadows.*resolved, but its outcome is unavailable/);
  assert.match(root.textContent,/Official outcome · Outcome unavailable/);
  assert.equal(root.find(n=>n.textContent==='Replay Mission'),null);assert.deepEqual(sent,[['library']]);
});
test('debrief compares outcomes, auto-publishes the authoritative result, and never displays flag keys',()=>{
  const {ui,body,sent}=setup();ui.enter();ui.update({missionSystem:{active:{status:'success'}}});ui.update({missionSystem:{active:{status:'success'}}});
  assert.deepEqual(sent,[['preview']]);
  ui.receive({action:'preview',ok:true,applied:true,status:'failure',prior:{status:'success',choices:[{label:'Original'}]},choices:[{label:'Replacement'}],optional:[{label:'Scan',status:'complete'}],changedFlags:[{name:'secret.flag'}]});
  const dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.match(dialog.textContent,/Previous outcome.*Success.*Original.*Official outcome.*Failure.*Replacement.*Scan/);assert.match(dialog.textContent,/now the official outcome/i);assert.doesNotMatch(dialog.textContent,/secret.flag/);assert.equal(dialog.find(n=>n.id==='campaignReplayApply'),null);assert.equal(sent.length,1);
});
test('each replay column uses its own earned art and unknown art leaves a text-only record',()=>{
  const illustrated=[];
  const {ui}=setup({banner:(section,file)=>{illustrated.push([section.children[0].textContent,file]);}});
  const result={action:'preview',ok:true,missionId:'ch3-severed-dreams',status:'failure',art:'failure:ward-lost'};
  ui.receive({...result,prior:{status:'success',art:'home'}});
  assert.deepEqual(illustrated,[
    ['Official outcome · Success','ch3-severed-dreams/outcome-home.webp'],
    ['Replay outcome · Failure','_failure/ch3-ward-lost.webp'],
  ]);
  illustrated.length=0;
  ui.receive({...result,prior:{status:'success',art:'unknown'}});
  assert.deepEqual(illustrated,[['Replay outcome · Failure','_failure/ch3-ward-lost.webp']]);
  illustrated.length=0;
  ui.receive({...result,missionId:'ch4-into-the-fire',art:'failure:coriana-rescue',prior:{status:'success',art:'vorlon'}});
  assert.deepEqual(illustrated,[
    ['Official outcome · Success','ch4-into-the-fire/outcome-vorlon.webp'],
    ['Replay outcome · Failure','ch4-into-the-fire/outcome-rescue.webp'],
  ]);
});
test('practice-only refusal and saved official outcome remain readable',()=>{
  const {ui,body}=setup();ui.openJournal();ui.receive({action:'library',ok:true,library:[{runId:'r',chapter:1,title:'First',revised:true,official:{status:'failure',choices:[{label:'Revised'}]}}]});
  const root=new Element('div');ui.renderLibrary(root,{docked:true});assert.match(root.textContent,/Official revised outcome.*Failure.*Revised/);
  ui.enter();ui.receive({action:'preview',ok:true,canApply:false,status:'success',reason:'A later mission has been accepted.',prior:{},choices:[]});
  const dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.match(dialog.textContent,/Outcome locked.*later mission/);assert.equal(dialog.find(n=>n.id==='campaignReplayApply'),null);
  ui.reset();assert.equal(dialog.open,false);
});

test('abandonment and storage errors stay practice reports, and applied outcomes stay official',()=>{
  const {ui,body}=setup();ui.enter();
  ui.receive({action:'preview',ok:true,canApply:true,status:'failure',reason:'The replay was abandoned; the official outcome is unchanged.',prior:{},choices:[]});
  let dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.doesNotMatch(dialog.textContent,/Outcome locked/);assert.match(dialog.textContent,/Official outcome unchanged.*abandoned/);
  ui.receive({action:'preview',ok:false,reason:'Campaign storage could not be updated; the official outcome was not updated.'});
  dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.doesNotMatch(dialog.textContent,/Outcome locked/);assert.match(dialog.textContent,/storage could not be updated/);
  ui.receive({action:'preview',ok:true,canApply:false,status:'failure',applied:true,reason:'Already applied.',prior:{status:'success'},choices:[]});
  dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.match(dialog.textContent,/now the official outcome/i);assert.doesNotMatch(dialog.textContent,/Outcome locked/);
});

test('eligible library rows explain that a failed replay becomes official',()=>{
  const {ui}=setup();ui.openJournal();ui.receive({action:'library',ok:true,library:[{runId:'r',chapter:1,title:'First',canApply:true,official:{status:'success',choices:[]}}]});
  const root=new Element('div');ui.renderLibrary(root,{docked:true});assert.match(root.textContent,/This replay becomes the official outcome, even if you fail/i);
});
test('replay screen key changes for visible messages and remains stable across unrelated ticks',()=>{
  const base={active:false,requested:true,library:[],reason:'',preview:null,docked:true};
  assert.equal(replayUiKey(base),replayUiKey({...base,tick:100}));
  assert.notEqual(replayUiKey(base),replayUiKey({...base,library:[{runId:'r',title:'A'}]}));
  assert.notEqual(replayUiKey(base),replayUiKey({...base,reason:'Unavailable'}));
});

test('terminal v2 replay is detected from the active outcome fallback',()=>{
  const state={campaignReplay:{active:true},missionSystem:{active:{chapter:3,status:'failure'}}};
  assert.equal(hasTerminalCampaignReplay(state),true);
  assert.equal(hasTerminalCampaignReplay({...state,missionSystem:{active:{chapter:3,status:'active'}}}),false);
  assert.equal(hasTerminalCampaignReplay({...state,campaignReplay:{active:false}}),false);
});

test('campaign library refreshes only when authoritative world revision changes',()=>{
  const {ui,sent}=setup();ui.openJournal();ui.openJournal();
  assert.deepEqual(sent,[['library']]);
  ui.receive({action:'library',ok:true,library:[]});
  ui.update({missionSystem:{worldRevision:4}});ui.update({missionSystem:{worldRevision:4}});ui.update({missionSystem:{worldRevision:5}});
  assert.deepEqual(sent,[['library'],['library']]);
});

test('preview changes the replay UI key and refreshes a terminal Campaign card already open',()=>{
  const h=setup(),{ui,body,sent}=h;ui.enter();
  const base={active:true,requested:false,library:null,reason:'',preview:null,docked:false};
  const before=replayUiKey(base);
  const campaign=new Element('div');h.terminalRoot=campaign;ui.renderTerminal(campaign);
  assert.match(campaign.textContent,/Completed replay.*Preparing your replay debrief/);
  ui.update({missionSystem:{active:{status:'success'}}});assert.deepEqual(sent,[['preview']]);
  const preview={action:'preview',ok:true,applied:true,status:'success',prior:{status:'failure'},choices:[]};
  ui.receive(preview);
  assert.notEqual(replayUiKey({...base,preview}),before);
  const review=campaign.find(n=>n.textContent==='Review debrief');assert.ok(review);
  assert.equal(review.id,'campaignReplayReview');
  const dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.equal(dialog.open,true);
  dialog.close(); // Escape dismisses the native dialog; Campaign remains open.
  review.onclick();assert.equal(dialog.open,true);
  const library=new Element('div');ui.renderLibrary(library,{docked:true});
  assert.equal(library.find(n=>n.textContent==='Replay Mission'),null);
});

test('campaign library blocks replay while the pilot must finish work or deliver cargo',()=>{
  const {ui}=setup();ui.openJournal();ui.receive({action:'library',ok:true,library:[{runId:'r',chapter:1,title:'First'}]});
  const root=new Element('div');ui.renderLibrary(root,{docked:true},{startBlockedReason:'finish the active operation before starting a replay.'});
  const start=root.find(n=>n.textContent==='Replay Mission');assert.equal(start.disabled,true);assert.match(root.textContent,/finish the active operation/);
});

test('an interrupted replay explains the return and points to the official outcome',()=>{
  const {ui,body}=setup();ui.connectionLost();const dialog=body.find(n=>n.id==='campaignReplayInterrupted');
  assert.equal(dialog.open,true);assert.match(dialog.textContent,/connection ended.*returned to your campaign berth.*official outcome/i);
  dialog.find(n=>n.id==='campaignReplayInterruptedClose').onclick();assert.equal(dialog.open,false);
});

test('replay cancellation uses the normal return action and Campaign can reopen a dismissed debrief',()=>{
  const h=setup(),{ui,body,sent}=h;ui.enter();
  assert.equal(body.find(n=>n.id==='campaignReplayBanner'),null);
  ui.cancel();assert.deepEqual(sent,[['return']]);
  const campaign=new Element('div');h.terminalRoot=campaign;ui.renderTerminal(campaign);
  ui.receive({action:'preview',ok:true,applied:true,status:'success',prior:{status:'failure'},choices:[]});
  const dialog=body.find(n=>n.id==='campaignReplayDebrief');assert.equal(dialog.open,true);
  dialog.close();
  campaign.find(n=>n.textContent==='Review debrief').onclick();
  assert.equal(dialog.open,true);
});
