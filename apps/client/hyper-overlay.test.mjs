import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHyperOverlay,hyperZoneModel,hyperOverlayText,hyperTitle,edgeChevron} from './hyper-overlay.mjs';

const view=(extra={})=>({phase:'hyperspace',state:'lane',node:1,hops:4,next:{index:2,id:'kar_desh_belt',name:'Kar’Desh Belt'},
  progressMilli:1500,totalMilli:4500,etaSeconds:31,destinationName:'Narn',canDropOut:true,dropping:false,
  exit:{index:4,id:'narn',name:'Narn'},text:'Passing Kar’Desh Belt · 2 of 4 · ETA 31 s',
  route:['New Harbor','Wayfarer Anchor','Kar’Desh Belt','G’Thar Approach','Narn'].map(name=>({name})),...extra});

test('the overlay says what the contract asks: title, route progress and a drop-out button',()=>{
  const text=hyperOverlayText(view());
  assert.equal(text.title,'Hyperspace · beam lane');
  assert.equal(hyperTitle,text.title);
  assert.equal(text.status,'Passing Kar’Desh Belt · 2 of 4 · ETA 31 s');
  assert.equal(text.percent,33);
  assert.deepEqual(text.route.map(stop=>stop.state),['passed','passed','next','ahead','ahead']);
  assert.deepEqual(text.button,{label:'Drop out at next system',disabled:false});
  assert.equal(hyperOverlayText(undefined),null);
});

test('drop-out states: already dropping, last leg, and a holding ship',()=>{
  const dropping=hyperOverlayText(view({dropping:true,canDropOut:false,exit:{index:3,name:'G’Thar Approach'}}));
  assert.equal(dropping.button.disabled,true);assert.match(dropping.button.label,/Dropping out at G’Thar Approach/);
  assert.match(dropping.status,/Dropping out at G’Thar Approach/);
  const last=hyperOverlayText(view({canDropOut:false}));
  assert.equal(last.button.disabled,true);assert.match(last.button.note,/destination/);
  const holding=hyperOverlayText(view({state:'holding',canDropOut:false}));
  assert.match(holding.status,/Holding at Narn/);
  assert.equal(hyperOverlayText(view({progressMilli:99999})).percent,100);
});

// A small stand-in for the DOM: enough of createElement, append and replaceChildren for the overlay.
function fakeDocument() {
  const make=tag=>({tag,children:[],attrs:{},style:{},hidden:false,className:'',textContent:'',disabled:false,
    classList:{set:new Set(),toggle(name,on){on?this.set.add(name):this.set.delete(name);}},
    append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
    setAttribute(key,value){this.attrs[key]=value;}});
  return {createElement:make,head:make('head'),body:make('body')};
}
function find(node,predicate,found=[]) {
  if(predicate(node))found.push(node);
  for(const child of node.children)find(child,predicate,found);
  return found;
}

test('the overlay shows only while the server reports a lane, calls onDropOut, and honours reduced motion',()=>{
  const doc=fakeDocument();let drops=0,reduced=false;
  const overlay=createHyperOverlay(doc,{onDropOut:()=>{drops++;},reduced:()=>reduced});
  assert.equal(overlay.root.hidden,true);
  assert.equal(overlay.update(undefined),false);
  assert.equal(overlay.update(view()),true);
  assert.equal(overlay.root.hidden,false);
  const [button]=find(overlay.root,node=>node.tag==='button');
  assert.equal(button.textContent,'Drop out at next system');
  button.onclick();assert.equal(drops,1);
  assert.equal(find(overlay.root,node=>node.className==='hyper-route')[0].children.length,5);
  assert.equal(overlay.root.classList.set.has('still'),false);
  reduced=true;overlay.update(view());
  assert.equal(overlay.root.classList.set.has('still'),true,'static under reduced motion');
  overlay.update(view({dropping:true,canDropOut:false}));
  assert.equal(button.disabled,true);
  overlay.update(undefined);
  assert.equal(overlay.root.hidden,true);
});

test('the route strip counts down in seconds: exact at the exit, estimated (flagged) at stops between',()=>{
  const text=hyperOverlayText(view({fraction:.33}));
  const seconds=text.route.map(stop=>stop.seconds);
  assert.equal(seconds[0],undefined);assert.equal(seconds[1],undefined,'passed stops show nothing');
  assert.deepEqual(seconds[4],{value:31,exact:true});
  assert.equal(seconds[2].exact,false);
  assert.ok(seconds[2].value>0 && seconds[2].value<31 && seconds[3].value>seconds[2].value);
});

test('beam mode and ETA updates reuse the route DOM and show signed travel speed',()=>{
  const doc=fakeDocument(),overlay=createHyperOverlay(doc);
  overlay.update(view());
  const route=find(overlay.root,node=>node.className==='hyper-route')[0];
  const rows=route.children;
  overlay.update(view({etaSeconds:29}));
  assert.equal(route.children,rows);
  assert.equal(rows.at(-1).children[1].textContent,'29 s');
  const outside=view({controlMode:'manual',beamDistanceM:360,autoRangeM:250,canDropOut:false,etaSeconds:null,
    beamBearing:{azimuth:-42,elevation:12},vel:{z:-123}});
  overlay.update(outside);
  assert.equal(route.children,rows);
  const model=hyperOverlayText(outside);
  assert.match(model.helm,/Free flight/);
  assert.equal(model.guidance,'Beam 42° left · 12° up');
  assert.equal(model.travel,'123 m/s back along the beam');
  assert.equal(model.route.at(-1).seconds,undefined);
});

test('zone, helm and prompt come from the optional lane fields and are absent-safe',()=>{
  const bare=hyperOverlayText(view());
  assert.equal(bare.zone.id,'clear');assert.equal(bare.prompt,null);assert.equal(bare.skip,null);assert.equal(bare.surge,null);assert.equal(bare.traits,'');
  const lane=hyperOverlayText(view({zone:{id:'lost',name:'Lost',index:2,distanceM:12000,outerM:20000,bounds:[4000,10000,16000,20000],radarRange:.45,haze:2.4,staleS:6,staleLimitS:20},
    lastKnown:{azimuth:-30,elevation:5},pull:{radiusM:400},pos:{x:12000,y:0}}));
  assert.equal(lane.zone.state,'low');assert.equal(lane.zone.marker,'stale');assert.equal(lane.zone.arrow.azimuth,-30);assert.ok(lane.zone.arrow.stale>.25 && lane.zone.arrow.stale<.35);
  assert.match(lane.helm,/Free flight/);assert.match(lane.guidance,/Last known bearing 30° left/);
  assert.match(lane.prompt.title,/LOST/);
  assert.match(hyperOverlayText(view({alert:{kind:'ambush',inSeconds:3.2}})).prompt.title,/CONTACTS ON THE BEAM · 4 s/);
  assert.equal(hyperOverlayText(view({speedMult:1.25})).prompt,null,'a beam trait is not a prompt');
});

test('each zone shows what the beacon marker does: exact, jittering, stale, and a countdown at the edge',()=>{
  const at=(id,index,distanceM,extra={})=>hyperZoneModel(view({zone:{id,name:id,index,distanceM,outerM:20000,bounds:[4000,10000,16000,20000],radarRange:1,haze:1,staleS:0,staleLimitS:20},
    beamBearing:{azimuth:12,elevation:-4},lastKnown:{azimuth:40,elevation:0},...extra}));
  const clear=at('clear',0,1240);assert.equal(clear.marker,'exact');assert.match(clear.label,/1240 m from the beam/);assert.equal(clear.arrow.azimuth,12);
  const fading=at('fading',1,6000);assert.equal(fading.marker,'jitter');assert.match(fading.label,/4 to 10 km/);
  const lost=at('lost',2,12000);assert.equal(lost.marker,'stale');assert.equal(lost.arrow.azimuth,40,'the arrow points at the last known bearing, not the beam');
  const edge=at('edge',3,18000,{pos:{x:18000,y:0},vel:{x:500,y:0,z:0}});
  assert.match(edge.warning,/Blind exit in 4 s/);assert.equal(edge.state,'low');
  assert.match(at('edge',3,18000).warning,/Blind exit at 20 km/);
  assert.equal(hyperZoneModel(view()),null);
  assert.equal(hyperOverlayText(view()).blind.disabled,false);
});
test('drive traits get one line, a surge flash and a skip button that follows canSkip',()=>{
  const traits={beamSurge:{bonus:.25,seconds:4},stormLockFactor:.75,hopSkips:{count:1,leanCost:3}};
  const line=hyperOverlayText(view({traits})).traits;
  assert.match(line,/Clean handoff \+25 % for 4 s/);assert.doesNotMatch(line,/Current/);assert.match(line,/Storm zones 75 %/);assert.match(line,/1 hop skip$/);
  assert.equal(hyperOverlayText(view({surge:2.5,traits})).surge.text,'Clean handoff +25 %');
  const ready=hyperOverlayText(view({traits,skipsLeft:1,canSkip:true})).skip;
  assert.equal(ready.disabled,false);assert.equal(ready.label,'Skip next hop (1 left)');
  assert.equal(hyperOverlayText(view({traits,skipsLeft:1,canSkip:false})).skip.disabled,true);
  assert.equal(hyperOverlayText(view({traits,skipsLeft:0})).skip.disabled,true);
  assert.equal(hyperOverlayText(view({traits,skipsLeft:1,canSkip:true,skipping:true})).skip.label,'Running dark…');
});

test('the skip button and key call onSkip only when the skip is available',()=>{
  const doc=fakeDocument();let skips=0;
  const overlay=createHyperOverlay(doc,{onSkip:()=>{skips++;}});
  const traits={hopSkips:{count:1,leanCost:3}};
  overlay.update(view({traits,skipsLeft:1,canSkip:true}));
  const [skipButton]=find(overlay.root,node=>node.className==='hyper-skip');
  assert.equal(skipButton.hidden,false);assert.match(skipButton.textContent,/\[0\]$/);
  skipButton.onclick();assert.equal(skips,1);
  assert.equal(overlay.skip(),true);assert.equal(skips,2);
  overlay.update(view({traits,skipsLeft:0,canSkip:false}));
  assert.equal(overlay.skip(),false);skipButton.onclick();assert.equal(skips,2);
  overlay.update(view());
  assert.equal(skipButton.hidden,true,'a drive without the trait shows no skip button');
});

test('an ambush shows the warning, then the fight panel with an escape gauge, and no drop-out or skip',()=>{
  assert.match(hyperOverlayText(view({alert:{kind:'ambush',inSeconds:3.2}})).prompt.title,/CONTACTS ON THE BEAM · 4 s/);
  const fight=hyperOverlayText(view({traits:{hopSkips:{count:1,leanCost:3}},skipsLeft:1,canSkip:false,canDropOut:false,
    combat:{active:true,attackers:2,escapeLu:.5,leadLu:.2,nearestM:900,elapsed:20,timeLeft:100,kind:'centauri',scout:false}}));
  assert.equal(fight.combat.attackers,2);assert.match(fight.combat.title,/Centauri warships · 2 on the beam/);
  assert.equal(fight.combat.escape.value,.4);assert.match(fight.combat.escape.label,/lead 0\.20 of 0\.50 LU/);
  assert.equal(fight.button.hidden,true);assert.equal(fight.skip,null);assert.equal(fight.prompt.kind,'combat');
  assert.equal(hyperOverlayText(view({combat:{active:true,attackers:0,leadLu:null,escapeLu:.5,kind:'raiders'}})).combat.escape.label,'Contact broken');
  assert.equal(hyperOverlayText(view({combat:{active:false}})).combat,null);
});

test('the overlay keeps the flight HUD in a fight and hides drop-out',()=>{
  const doc=fakeDocument();
  const overlay=createHyperOverlay(doc,{});
  overlay.update(view());
  assert.equal(doc.body.classList.set.has('in-hyperspace'),false,'the flight HUD stays on the lane too');
  const [drop]=find(overlay.root,node=>node.tag==='button');
  overlay.update(view({combat:{active:true,attackers:1,escapeLu:.5,leadLu:-.1,kind:'raiders'}}));
  assert.equal(doc.body.classList.set.has('in-hyperspace'),false,'the flight HUD returns for the fight');
  assert.equal(drop.hidden,true);
  assert.equal(overlay.root.classList.set.has('combat'),true);
});

test('the zone bar fills toward the edge and turns amber then red by zone',()=>{
  const bar=(id,index,distanceM)=>hyperOverlayText(view({zone:{id,name:id,index,distanceM,outerM:20000,bounds:[4000,10000,16000,20000]}})).zone;
  assert.equal(bar('clear',0,0).value,0);assert.equal(bar('clear',0,0).state,'good');
  assert.equal(bar('fading',1,10000).value,.5);assert.equal(bar('fading',1,10000).state,'weak');
  assert.equal(bar('edge',3,19000).state,'low');assert.ok(bar('edge',3,19000).value>.9);
});
test('a loot site names what is there and how to leave; nav beacons and unidentified contacts have their own lines and button',()=>{
  const site=(kind,attackers)=>hyperOverlayText(view({combat:{active:true,attackers,escapeLu:.5,leadLu:null,kind:'site',site:{kind,distanceM:1200,leaveM:3400}}})).combat;
  assert.match(site('loot',2).title,/Raiders guard the wreck · 2/);assert.match(site('loot',2).detail,/board/i);
  assert.match(site('loot',0).title,/Wreck ahead/);
  assert.match(site('shadow',1).title,/SHADOW VESSEL · RUN/);assert.match(site('psi',3).title,/Psi Corps black operation · 3/);
  assert.match(site('loot',0).escape.label,/Site edge · 2.2 km to leave/);
  assert.equal(site('loot',0).timeLeft,undefined,'a site has no timer');
  const text=hyperOverlayText(view({nav:{launcher:true,carried:3,max:5,placed:1,cooldown:0,nearest:{id:'nb1',own:true,distanceM:3200,azimuth:-12,elevation:0,inRange:true},beacons:[]},
    sites:[{id:'s0.1',distanceM:9400,azimuth:20,elevation:5}]}));
  assert.equal(text.beacon.label,'Launch nav beacon  [=] · 3 left');assert.equal(text.beacon.disabled,false);
  assert.match(text.beaconLine,/Nav beacons 1 placed · nearest 3.2 km · Clear within range/);
  assert.equal(text.contacts,undefined,'no site rows in the overlay (owner 2026-12-05)');
  assert.equal(hyperOverlayText(view({nav:{launcher:true,carried:0,max:5,placed:0,cooldown:0,nearest:null,beacons:[]}})).beacon.disabled,true,'no beacons left');
  assert.equal(hyperOverlayText(view({nav:{launcher:false,carried:0,max:5,placed:0,beacons:[]}})).beacon,null,'no launcher, no button');
  assert.equal(hyperOverlayText(view({alert:{kind:'mayday',inSeconds:3}})).prompt,null,'the Mayday is gone');
});

test('the beam chevron shows on the screen edge only when the beam is off screen, also when it is behind',()=>{
  assert.equal(edgeChevron({azimuth:5,elevation:3},'exact'),null,'on screen: nothing');
  assert.equal(edgeChevron(null,'exact'),null);
  assert.equal(edgeChevron({azimuth:90,elevation:0},'none'),null);
  const right=edgeChevron({azimuth:90,elevation:0},'exact');
  assert.ok(right.xPercent>85 && Math.abs(right.yPercent-50)<1,'a beam to the right sits at the right edge');
  const left=edgeChevron({azimuth:-60,elevation:0},'exact');
  assert.ok(left.xPercent<15);
  const up=edgeChevron({azimuth:0,elevation:70},'jitter');
  assert.ok(up.yPercent<15 && Math.abs(up.xPercent-50)<1);
  const behind=edgeChevron({azimuth:170,elevation:-10},'stale');
  assert.ok(behind.xPercent>85 && behind.stale===true,'behind still points to the side it is nearest to');
});

import {cycleSignal,hyperTransmissionTarget,projectLaneContact} from './hyper-site-nav.mjs';
test('the waypoint key goes through the signals and keeps the one the pilot chose',()=>{
  const signal=(id,x)=>({id,x,y:0,z:900,stage:'transmission',label:'Large ship',distanceM:x}),list=[signal('a',1000),signal('b',2000),signal('c',3000)];
  const hyper=signals=>({state:'lane',instance:'cycle-1',signals,transmission:signals[0] ?? null}),shown=signals=>hyperTransmissionTarget({hyper:hyper(signals)})?.id;
  assert.equal(shown(list),'transmission:a','the nearest first');
  assert.equal(cycleSignal(hyper(list)).id,'b');assert.equal(shown([list[1],list[0],list[2]]),'transmission:b','kept while the order changes');
  cycleSignal(hyper(list));cycleSignal(hyper(list));assert.equal(shown(list),'transmission:a','round again');
  cycleSignal(hyper(list),-1);assert.equal(shown(list),'transmission:c');
  assert.equal(shown([list[0]]),'transmission:a','the nearest again once the chosen one is gone');
  assert.equal(cycleSignal(hyper([])),null);
});
test('the hyper.transmission view becomes one green objective target and projects through the lane camera; no site entity exists',()=>{
  // Fixture: the plan's contract, hyper.transmission = {id,x,y,z,stage,label,distanceM}.
  const far={hyper:{state:'lane',sites:[{id:'s0.1',x:1,y:0,z:1}],transmission:{id:'s0.1',x:100,y:0,z:3000,stage:'transmission',label:'Unidentified transmission',distanceM:9000}}};
  const target=hyperTransmissionTarget(far);
  assert.equal(target.name,'Unidentified transmission');assert.equal(target.objectiveLabel,'Unidentified transmission');
  assert.equal(target.laneContact,true);assert.equal(target.transmission,'transmission');assert.equal(target.id,'transmission:s0.1');
  const near=hyperTransmissionTarget({hyper:{state:'lane',transmission:{id:'s0.1',x:5,y:1,z:900,stage:'distress',distanceM:3000}}});
  assert.equal(near.name,'Automated distress signal','the default label follows the stage');assert.equal(near.transmission,'distress');
  assert.equal(hyperTransmissionTarget({hyper:{state:'lane',transmission:{id:'s0.1',x:5,y:1,z:900,stage:'distress',label:'Automated distress signal · Raider hull'}}}).name,'Automated distress signal · Raider hull');
  assert.equal(hyperTransmissionTarget({hyper:{state:'lane'}}),null,'no transmission, no marker');
  assert.equal(hyperTransmissionTarget({hyper:{state:'lane',transmission:{id:'x',x:NaN,y:0,z:0}}}),null);
  assert.equal(hyperTransmissionTarget({hyper:{state:'fight',transmission:far.hyper.transmission}}),null,'a fight has its own contacts');
  const ahead=projectLaneContact(target,{x:100,y:0,z:0,yaw:0,pitch:0},.92,1280,720);
  assert.ok(Math.abs(ahead.x-640)<1 && Math.abs(ahead.y-360)<1 && !ahead.behind,'dead ahead is the screen centre');
  const right=projectLaneContact(target,{x:-900,y:0,z:0,yaw:0,pitch:0},.92,1280,720);
  assert.ok(right.x>640,'a site to the right is on the right');
  assert.equal(projectLaneContact(target,{x:100,y:0,z:6000,yaw:0,pitch:0},.92,1280,720).behind,true);
});

test('the title, route and top band give way to an open comms card, and the gear row sits beside the lane gauges',()=>{
  const doc=fakeDocument();createHyperOverlay(doc,{});
  const css=doc.head.children.find(node=>node.tag==='style').textContent;
  assert.match(css,/:has\(#flightRadio:not\(\[hidden\]\)\) #hyperOverlay :is\(h2,\.hyper-route,\.hyper-message\)\{visibility:hidden\}/);
  assert.match(css,/#hyperOverlay \.hyper-status\{position:fixed;[^}]*anchor\(--flight-radio bottom/);
  assert.match(css,/\[data-source=choice\]:not\(\[hidden\]\)\) #hyperOverlay \.hyper-status,[^{]*#flightWarnings[^{]*#hyperOverlay \.hyper-status\{display:none\}/);
  assert.match(css,/:has\(#flightRadio:not\(\[hidden\]\)\) #hyperOverlay \.hyper-top\{[^}]*background:none/,'the band never dims the card');
  assert.match(css,/#flightWarnings>:not\(\[hidden\]\)\) #hyperOverlay h2\{visibility:hidden\}/,'a warning takes the place of the title');
  assert.match(css,/:has\(#hyperOverlay:not\(\[hidden\]\)\) #traitCues\{left:auto/);
  assert.doesNotMatch(css,/:has\(#traitCues[^{]*\.hyper-bottom/,'a gear notice never moves the lane gauges');
  assert.doesNotMatch(css,/\.hyper-mid\{[^}]*anchor/);
});

test('the wingmates of the trip have a line and a button: where they are, the way to them, and the helm back',()=>{
  const wing=[{id:'b',name:'Ivy',x:0,y:3000,lu:1,controlMode:'flight'},{id:'c',name:'Rook',x:0,y:0,lu:1,controlMode:'combat'}];
  const base={...view(),pos:{x:0,y:0,z:4000},metresPerLu:4000,wing};
  const seen=hyperOverlayText(base).wing;
  assert.equal(seen.id,'c','the nearest one');assert.match(seen.label,/Fly with Rook/);
  assert.match(seen.line,/Rook .*in a fight/);assert.match(seen.line,/Ivy · 3/);
  const going=hyperOverlayText({...base,follow:{id:'b',name:'Ivy',distanceM:3000,beside:false,seconds:3}}).wing;
  assert.match(going.line,/Flying to Ivy .*3 s/);assert.match(going.label,/Take the helm/);
  assert.equal(hyperOverlayText({...view(),wing:[]}).wing,null);
});
