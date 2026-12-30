import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {addPilot,createWorld,interactionPoint} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';

// The radio controller imports its stylesheet for the browser build.
const hooks=registerHooks({load(url,context,next){
  if(url.endsWith('/operations.css'))return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}});
const {createOperations}=await import('./operations.js');
hooks.deregister();

class Element {
  childNodes=[];
  parts={};
  events={};
  dataset={};
  style={setProperty(){}};
  setAttribute(){}
  removeAttribute(){}
  before(){}
  after(node){this.next=node;}
  append(...nodes){this.childNodes.push(...nodes);}
  replaceChildren(...nodes){this.childNodes=nodes;this.value=undefined;}
  get value(){return this.selection ?? this.childNodes[0]?.childNodes?.[0]?.value ?? '';}
  set value(value){this.selection=value;}
  querySelector(selector){
    if(selector==='button:not(:disabled)')return this.childNodes.find(node=>node.type==='button' && !node.disabled);
    return this.parts[selector];
  }
  addEventListener(event,listener){(this.events[event]??=[]).push(listener);}
  dispatchEvent(event){for(const listener of this.events[event.type]??[])listener(event);}
  click(){this.onclick?.();}
  showModal(){this.open=true;}
  focus(){this.focused=true;}
  close(){this.open=false;for(const listener of this.events.close??[])listener();}
}

function cockpit(t,transmissionPreference){
  const elements=new Map(),prior={document:globalThis.document,Option:globalThis.Option};
  const get=id=>{
    if(!elements.has(id))elements.set(id,new Element());
    return elements.get(id);
  };
  for(const [id,parts] of Object.entries({
    distressHail:['strong','span','div'],distressTerms:['p'],
    duelNotice:['span','button'],flightComms:['.radio-heading button'],
  }))for(const part of parts)get(id).parts[part]=new Element();
  get('hud').hidden=true;
  globalThis.document={getElementById:get,createElement:()=>new Element()};
  globalThis.Option=class {constructor(text,value){this.textContent=text;this.value=value;}};
  t.after(()=>Object.assign(globalThis,prior));

  const sent=[],duelSent=[],cues=[],plots=[],played=[],navigation=[];
  const pilot={id:'lead',hull:25,account:{credits:120}};
  const peer={id:'wing',name:'Wing',hull:25,x:14000};
  const station={id:'station',name:'Babylon 5',kind:'port'};
  const merchant={id:'merchant',name:'Free trader',merchant:true};
  const freighter={id:'freighter',name:'MV Mallow Star'};
  const state={systemId:'epsilon',pilots:[pilot,peer],sites:[station],traffic:[merchant,freighter]};
  let selection;
  const radio=createOperations({send:order=>sent.push(order),sendDuel:order=>duelSent.push(order),pause:()=>{},
    selected:()=>selection,radio:cue=>cues.push(cue),plot:id=>plots.push(id),transmissionPreference,
    navigateContact:(contact,distress)=>navigation.push([contact,distress]),
    playTransmission:hail=>played.push(hail.id)});
  const update=(destination,story)=>radio.update(state,pilot,destination,undefined,story);
  const pick=(key)=>{selection=key;};
  const close=()=>get('flightComms').close();
  const card=get('hud').next;
  const find=(className,root=card)=>root.className===className?root:root.childNodes.find(node=>node.className===className)??root.childNodes.map(node=>find(className,node)).find(Boolean);
  return {get,radio,state,sent,duelSent,cues,plots,played,card,find,update,pick,close,station,navigation};
}

test('Hail marks the selected live ship by ID without transmitting or replacing a plotted course',t=>{
  const {get,radio,state,sent,update,pick,navigation}=cockpit(t);
  Object.assign(state.pilots[0],{x:0,y:0,z:0});
  const first={id:'first',name:'Rescue',x:1500,y:0,z:0};
  const next={id:'second',name:first.name,x:400,y:0,z:0};
  state.traffic=[first,next];
  state.course={destination:'sol',auto:true};
  update();
  radio.openComms('traffic:first');
  const list=get('commsContact'),distance=get('hailContactDistance'),button=get('navigateHail');
  assert.equal(distance.textContent,'1.5 km');
  list.value='traffic:second';
  list.dispatchEvent(new Event('change'));
  assert.equal(distance.textContent,'400 m');
  assert.equal(navigation.length,0);
  next.x=700;update();
  assert.equal(distance.textContent,'700 m');
  button.click();
  assert.equal(navigation[0][0].key,'traffic:second');
  assert.equal(get('flightComms').open,false);
  assert.deepEqual(sent,[]);
  assert.deepEqual(state.course,{destination:'sol',auto:true});
  radio.openComms();
  assert.equal(list.value,'traffic:second');
  get('flightComms').close();
  pick('traffic:first');
  radio.openComms();
  assert.equal(list.value,'traffic:first','a new flight target overrides the previous Hail selection');
  next.jump={phase:'crossing'};update();
  assert.notEqual(list.value,'traffic:second');
  assert.equal(navigation.length,1);
});

test('a port hail offers one explicit bribe at a time and a refusal cannot spend a double click',t=>{
  t.mock.timers.enable({apis:['Date'],now:12000});
  const {get,radio,state,sent,update,pick}=cockpit(t);
  const world=createWorld('sol'),port=world.sites.find(site=>site.kind==='port');
  state.systemId=world.systemId;state.sites=world.sites;
  const {x,y,z}=interactionPoint(port),pilot=state.pilots[0];
  Object.assign(pilot,{x,y,z});
  pick('port:'+port.id);update();radio.toggleComms();
  assert.deepEqual(sent,[{kind:'port',id:port.id}]);
  const readback=get('radioReply'),actions=readback.next.next;
  const quote={kind:'port',id:port.id,action:'dock-bribe',tier:1,price:100,chance:50,token:1};
  const reply=(line,dockBribe)=>{radio.receive({name:port.name,line,dockBribe});update();return actions.childNodes[0];};
  const first=reply('Docking denied.',quote);
  assert.match(first.textContent,/100 cr bribe.*50%.*only if accepted/);
  first.click();update();first.click();
  assert.deepEqual(sent,[{kind:'port',id:port.id},quote]);
  const next={...quote,tier:2,token:2,price:200,chance:75};
  const second=reply('Refused. No credits taken.',next);
  assert.match(readback.textContent,/Refused.*No credits/);
  assert.match(second.textContent,/200 cr.*75%.*Need 80 more/);
  pilot.account.credits=400;update();second.click();
  assert.equal(sent.length,2);
  t.mock.timers.tick(1000);update();first.click();second.click();
  assert.deepEqual(sent.slice(1),[quote,next]);
  const last=reply('Refused.',{...quote,tier:3,token:3,price:400,chance:100});
  t.mock.timers.tick(1000);update();
  assert.match(last.textContent,/400 cr.*Guaranteed/);
  last.click();reply('Docking authorized.');last.click();
  assert.equal(sent.length,4);assert.equal(actions.hidden,true);
  const remote=reply('Docking denied.',quote);
  t.mock.timers.tick(1000);update();
  pilot.x+=50000;update();remote.click();
  assert.equal(sent.length,5);assert.deepEqual(sent.at(-1),quote);
  pilot.x=x;
  const expired=reply('Docking denied.',quote);
  t.mock.timers.tick(120001);expired.click();update();
  assert.match(readback.textContent,/quote expired/);
  assert.equal(actions.hidden,true);assert.equal(sent.length,5);
  get('commsContact').value='pilots:wing';
  assert.equal(reply('Docking denied.',quote),undefined);
});

test('a hail shows patrol choices immediately and only an explicit selection dispatches a service',t=>{
  const {get,radio,sent,update,pick}=cockpit(t);
  pick('port:station');update();radio.toggleComms();
  const readback=get('radioReply'),actions=readback.next.next;
  const patrol={kind:'port',id:'station',token:8,name:'Earth Alliance',line:'One patrol available.',
    choices:[{service:'repair',label:'Repair · 45 cr'},{service:'supply',label:'Resupply · 170 cr',disabled:true}]};
  radio.receive({name:'Port',line:'Approach',patrol});
  assert.equal(sent.length,1);
  assert.match(readback.textContent,/Approach[\s\S]*available/);
  assert.equal(actions.childNodes.length,2);
  const [repair,supply]=actions.childNodes;
  supply.click();assert.equal(sent.length,1);
  repair.click();repair.click();
  assert.deepEqual(sent.slice(1),[{kind:'port',id:'station',token:8,action:'patrol',service:'repair'}]);
  assert.ok(actions.hidden);
  radio.receive({name:'Port',line:'Approach',patrol});
  get('commsContact').value='pilots:wing';
  update();assert.ok(actions.hidden);
});

test('group jumps cycle locally, keep the chosen contact across refreshes and clear a stale quote',t=>{
  const {radio,state,get,sent,update}=cockpit(t);
  state.traffic.push({id:'mer2',name:'Second trader',merchant:true});
  update();radio.toggleComms();
  const list=get('commsContact'),groups=get('contactGroups');
  const traders=groups.childNodes.find(b=>b.name==='trade');
  traders.click();
  assert.equal(list.value,'traffic:merchant');
  traders.click();
  assert.equal(list.value,'traffic:mer2');
  assert.deepEqual(sent,[]);
  state.traffic.push({id:'merchant3',name:'A trader',merchant:true});update();
  assert.equal(list.value,'traffic:mer2');
  get('transmitHail').click();
  assert.deepEqual(sent,[{kind:'traffic',id:'mer2'}]);
  radio.receive({name:'Trader',line:'Stand by'});
  state.traffic=state.traffic.filter(c=>c.id!=='mer2');update();
  assert.equal(get('radioReply').textContent,'');
  assert.notEqual(list.value,'traffic:mer2');
});

test('H opens an untargeted picker and calls a selected station exactly once',t=>{
  const {get,radio,sent,update,pick,close,station}=cockpit(t);
  update();
  radio.toggleComms();
  assert.equal(get('flightComms').open,true);
  assert.notEqual(get('commsContact').value,'');
  assert.deepEqual(sent,[]);
  radio.toggleComms();
  assert.equal(get('flightComms').open,false);

  pick('port:station');
  get('openComms').onclick();
  assert.deepEqual(sent,[{kind:'port',id:'station'}]);
  radio.receive({name:'Babylon 5',line:'You are inside the approach zone.'});
  assert.match(get('radioReply').textContent,/inside the approach zone/);
  get('openComms').onclick();
  assert.equal(get('flightComms').open,false);
  assert.equal(sent.length,1);

  pick(undefined);
  radio.openComms('port:station');
  assert.equal(sent.length,1);
  close();
  update(station);
  radio.toggleComms();
  assert.equal(sent.length,2);
});

test('H waits for explicit trade and duel decisions and calls when transmit is the sole action',t=>{
  const {get,radio,state,sent,duelSent,update,pick,close}=cockpit(t);
  pick('traffic:merchant');
  update();
  radio.toggleComms();
  assert.equal(get('hailTrade').hidden,false);
  assert.deepEqual(sent,[]);
  close();

  state.exchange={id:'active-exchange'};update();
  radio.toggleComms();
  assert.equal(get('hailTrade').hidden,true);
  assert.deepEqual(sent,[{kind:'traffic',id:'merchant'}]);
  close();

  delete state.exchange;pick('pilots:wing');update();
  radio.toggleComms();
  assert.equal(get('duelOrders').hidden,false);
  assert.equal(get('duelOrders').childNodes.find(node=>node.textContent==='Challenge to duel').disabled,false);
  assert.equal(sent.length,1);
  close();

  state.duel={id:'duel',status:'offered',role:'challenged',opponentId:'wing',opponentName:'Wing',revision:1};update();
  radio.toggleComms();
  assert.deepEqual(duelSent,[]);
  get('duelOrders').childNodes.find(node=>node.textContent==='Accept duel').onclick();
  assert.equal(duelSent[0].action,'accept');
});

test('distant rescue choices stay quiet until targeted and only cover or an earned claim can send on H',t=>{
  const {get,radio,state,sent,cues,card,update,pick,close}=cockpit(t);
  const contact={id:'incident',freighterId:'freighter',name:'MV Mallow Star',stage:'under-fire',
    canAccept:true,canAdvance:true,advance:20,terms:'120 cr, with 20 cr available now.'};
  state.distressChannel=contact;
  update();
  assert.equal(card.hidden,true);
  assert.deepEqual(cues,[]);

  pick('traffic:freighter');radio.toggleComms();
  assert.equal(get('distressTerms').hidden,false);
  assert.equal(get('rescueAccept').hidden,false);
  assert.equal(get('rescueAdvance').hidden,false);
  assert.deepEqual(sent,[]);
  close();

  contact.canAccept=false;update();
  radio.toggleComms();
  assert.deepEqual(sent,[]);
  close();

  Object.assign(contact,{canAccept:true,canAdvance:false});update();
  radio.toggleComms();
  assert.deepEqual(sent,[{kind:'traffic',id:'freighter',eventId:'incident',action:'rescue-accept'}]);
  close();

  Object.assign(contact,{stage:'safe',canAccept:false,canClaim:true,share:100});update();
  radio.toggleComms();
  assert.equal(sent.at(-1).action,'rescue-claim');
  radio.toggleComms();
  assert.equal(sent.length,2);
});

test('a civilian call names its request and plotting it sends one eligible tracking order',t=>{
  const {get,state,sent,plots,card,find,update}=cockpit(t);
  const contact=state.distress={id:'civilian-call',freighterId:'freighter',name:'MV Mallow Star',
    callsign:'Captain Vale',stage:'under-fire',family:'medical-transfer',title:'Medical transfer',
    line:'Guide our ship to the rendezvous. Hail within 600 m to take escort duty.',
    canTrack:true,canAccept:false};
  update();
  assert.equal(card.dataset.channel,'distress');
  assert.equal(find('radio-speaker').textContent,'Captain Vale');
  assert.match(find('radio-title').textContent,/Medical transfer/);
  assert.match(find('radio-text').textContent,/Hail within 600 m/);
  get('plotRescue').click();
  assert.deepEqual(sent,[{kind:'traffic',id:'freighter',eventId:'civilian-call',action:'rescue-track'}]);
  contact.canTrack=false;
  update();
  get('plotRescue').click();
  assert.deepEqual(plots,['freighter','freighter']);
  assert.equal(sent.length,1);
});

test('H opens a shared rescue decision without spending it, and a stale transfer button cannot claim a share',t=>{
  const {get,radio,state,sent,update,pick}=cockpit(t);
  const contact=state.distress={id:'incident',freighterId:'freighter',name:'MV Mallow Star',stage:'safe',
    canClaim:false,subject:'Relief',claimSeconds:55,
    choices:[{action:'rescue-faction',label:'Seek sanctuary',terms:'60 cr · Minbari +1'},
      {action:'rescue-paid',label:'Private transport',terms:'110 cr'},
      {action:'rescue-transit',label:'Take passenger pod',blocked:'Approach within 350 m',terms:'Dock at Mokafa Station'}]};
  pick('traffic:freighter');update();radio.toggleComms();
  assert.deepEqual(sent,[]);
  const [choice,,pickup]=get('distressTerms').childNodes.filter(b=>!b.hidden);
  assert.match(choice.textContent,/Seek sanctuary.*60 cr.*Minbari \+1/);
  assert.equal(get('rescueClaim').hidden,true);
  assert.equal(pickup.disabled,true);
  assert.match(pickup.textContent,/350 m.*Mokafa Station/);
  pickup.click();
  choice.click();
  assert.deepEqual(sent,[{kind:'traffic',id:'freighter',eventId:'incident',action:'rescue-faction'}]);
  delete contact.choices;contact.canClaim=true;update();choice.click();
  assert.equal(sent.length,1);
  get('rescueClaim').click();
  assert.equal(sent.at(-1).action,'rescue-claim');
});

test('H preserves a pending incoming call for explicit acknowledgement',t=>{
  const {get,radio,state,sent,update,pick}=cockpit(t);
  pick('port:station');
  state.incomingHail={id:'wing',name:'Wing',until:Date.now()+60000};
  update();
  radio.toggleComms();
  assert.deepEqual(sent,[]);
  assert.match(get('radioReply').textContent,/Wing.*Requesting contact/);
  get('replyInComms').onclick();
  assert.deepEqual(sent,[{kind:'reply',id:'wing'}]);
});

test('a dialogue, direct call and battle share one visible card and only sound when presented',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const {get,radio,state,card,find,update,played,sent}=cockpit(t);
  const battle={id:'battle-test-open',speaker:'Traffic Control',text:'Armed ships ahead.',expiresAt:20000};
  state.missionHails=[battle];
  update();update();
  assert.equal(card.dataset.channel,'battle');
  assert.deepEqual(played,[battle.id]);

  const choice={id:'choice:test',source:'choice',speaker:'Commander',text:'Take the escort assignment?',controls:new Element()};
  state.incomingHail={id:'wing',name:'Wing',until:25000};
  update(undefined,{choice});
  assert.equal(card.dataset.source,'choice');
  assert.equal(find('radio-dismiss').hidden,true);
  assert.deepEqual(find('radio-actions').childNodes,[choice.controls]);
  assert.deepEqual(played,[battle.id,choice.id]);

  update();
  assert.equal(card.dataset.channel,'direct');
  assert.deepEqual(find('radio-actions').childNodes,[get('answerHail')]);
  get('answerHail').click();
  assert.deepEqual(sent,[{kind:'reply',id:'wing'}]);
  assert.equal(find('radio-speaker').textContent,'Traffic Control');
  assert.deepEqual(played,[battle.id,choice.id,'pilot:wing:25000']);
});

test('a step that asks for silence keeps a relayed mayday off the screen until it is over, and its own line still shows',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const {state,card,update,played}=cockpit(t);
  state.missionSystem={active:{radio:'clear'}};
  state.distress={id:'test',freighterId:'freighter',name:'MV Mallow Star',stage:'under-fire',line:'Help us.'};
  update();assert.deepEqual(played,[]);assert.notEqual(card.dataset.channel,'distress');
  state.missionHails=[{id:'close',speaker:'Lochley',text:'Close your door.',expiresAt:11000}];
  update();assert.deepEqual(played,['close']);
  delete state.missionSystem.active.radio;state.missionHails=[];t.mock.timers.tick(2000);
  update();assert.equal(card.dataset.channel,'distress');
});

test('a dead radio says so when nobody signals, and for a few seconds after it the box says that it works again, over the first call or alone',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const {state,find,update}=cockpit(t),wait=ms=>{t.mock.timers.tick(ms);update();},dead={dead:true,label:'Radio dead'};
  state.missionSystem={active:{radio:dead}};
  state.missionHails=[{id:'lamp',speaker:'Kel’Rosh',lamp:true,text:'I’ve got a lamp.',expiresAt:18000}];
  update();assert.equal(find('radio-speaker').textContent,'Kel’Rosh');
  state.missionHails=[];wait(20000);assert.equal(find('radio-speaker').textContent,'Radio dead');
  state.missionSystem.active.radio='clear';
  state.missionHails=[{id:'beacon',speaker:'Ventari beacon',text:'Scale and dock are open.',expiresAt:50000}];
  wait(200);assert.equal(find('radio-speaker').textContent,'Ventari beacon');assert.equal(find('radio-title').textContent,'Radio back');assert.equal(find('radio-title').hidden,false);
  wait(7000);assert.equal(find('radio-title').hidden,true,'only for a few seconds');
  state.missionHails=[];state.missionSystem.active.radio=dead;wait(30000);
  state.missionSystem.active.radio='clear';wait(200);assert.equal(find('radio-speaker').textContent,'Radio back');
});

test('turning battle chatter off leaves mission, distress and directed replies available',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const {radio,state,card,find,update,played}=cockpit(t,()=> 'off');
  state.missionHails=[{id:'battle-test-open',speaker:'Fleet Control',text:'Battle ahead.',expiresAt:20000}];
  update();
  assert.equal(card.hidden,true);
  state.distress={id:'test',freighterId:'freighter',name:'MV Mallow Star',stage:'under-fire',line:'Help us.'};
  update();
  assert.equal(card.dataset.channel,'distress');
  radio.receive({name:'Babylon 5',line:'Cleared to dock.'});
  assert.equal(find('radio-speaker').textContent,'Babylon 5');
  assert.equal(card.dataset.channel,'direct');
  assert.deepEqual(played,['distress:test:under-fire:false','reply:1']);
});

test('a trade invitation preserves both existing actions in the shared card',t=>{
  const {state,card,find,update,played}=cockpit(t);
  const controls=new Element();
  const trade={id:'trade:12',source:'trade',speaker:'Wing',text:'Requests a trade.',channel:'direct',controls,needsReply:true};
  state.missionHails=[{id:'battle-test-open',speaker:'Traffic Control',text:'Traffic report',expiresAt:Date.now()+10000}];
  update(undefined,{trade});update(undefined,{trade});
  assert.equal(card.dataset.source,'trade');
  assert.deepEqual(find('radio-actions').childNodes,[controls]);
  assert.deepEqual(played,[trade.id]);
});

test('hired radio keeps a stable control per crew while docked, in transit and hailing a selected ship',t=>{
  const {get,radio,state,sent,update,pick}=cockpit(t);
  const world=createWorld();
  addPilot(world,'lead','Lead');
  const pilot=world.pilots.get('lead');
  const view=state.pilots[0];
  Object.assign(pilot,{docked:true,portId:'station'});
  Object.assign(view,{docked:true,account:pilot.account});
  update();
  assert.equal(get('openHireRadio').hidden,true);
  for(const id of [1,2])serviceOrder(pilot,{id,action:'hireHull',hullId:'frontier'},world);
  const hires=pilot.account.hires;
  for(const hire of hires)hire.used=0;
  const second=hires[1];
  update();
  get('openHireRadio').click();
  const panel=get('hireRadio'),roster=get('hireRoster');
  assert.equal(panel.open,true);
  assert.equal(roster.childNodes.length,2);
  const [details,button]=roster.childNodes[1].childNodes;
  button.click();
  assert.deepEqual(sent.pop(),{kind:'hire',id:second.id,action:'release'});
  second.release=true;
  second.remaining=239.9;
  second.used=16;
  Object.assign(view,{docked:false,jump:{phase:'departing'}});
  update();
  assert.equal(panel.open,true);
  assert.equal(roster.childNodes[1].childNodes[1],button);
  assert.match(details.childNodes[1].textContent,/Cargo 16/);
  assert.match(details.childNodes[2].textContent,/Leaves after at most 4:00 active flight/);
  button.click();
  assert.deepEqual(sent.pop(),{kind:'hire',id:second.id,action:'renew'});
  get('hireHold').click();
  assert.deepEqual(sent.pop(),{kind:'hire',id:'wing',action:'hold'});
  assert.equal(get('hireHold').hidden,false);
  assert.equal(get('hireEngage').hidden,true);
  view.hireHold=true;
  update();
  assert.match(get('hireOrderStatus').textContent,/Holding position/);
  assert.equal(get('hireHold').hidden,true);
  assert.equal(get('hireEngage').hidden,false);
  get('hireEngage').click();
  assert.deepEqual(sent.pop(),{kind:'hire',id:'wing',action:'engage'});
  second.release=false;
  second.remaining=0;
  Object.assign(view,{docked:true,jump:null});
  update();
  assert.equal(details.childNodes[2].textContent,'Renewal due at launch');
  panel.close();
  view.docked=false;
  update();radio.toggleComms();
  const crews=get('contactGroups').childNodes.find(b=>b.name==='escorts');
  crews.click();crews.click();
  assert.equal(get('commsContact').value,'hire:'+second.id);
  assert.equal(get('transmitHail').textContent,'Crew orders');
  get('transmitHail').click();
  assert.equal(button.focused,true);
  assert.deepEqual(sent,[]);
  panel.close();button.focused=false;
  state.traffic.push({id:'ship',hireOwnerId:pilot.id,hireId:second.id,name:second.name});
  pick('traffic:ship');
  update();
  radio.toggleComms();
  assert.equal(button.focused,true);
  assert.deepEqual(sent,[]);
  pilot.account.hires=[];
  update();
  assert.equal(panel.open,false);
  assert.equal(get('openHireRadio').hidden,true);
  button.click();
  assert.deepEqual(sent,[]);
});
