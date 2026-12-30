// What the pilot is shown in flight, on the real missions, staged through the real orders (ch45-flythrough-stage.mjs) and read as the client reads
// it: who is guarded and attacked, the hull on the job panel, the area to stay in, the tow, the lists and the clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {regionalState} from '../../packages/sim/regional.mjs';
import {newRegion} from '../../packages/sim/mission-autoplay-support.mjs';
import {addFittedPilot} from '../../packages/sim/benchmark-loadouts.mjs';
import {advanceMissionSystem,initializeMissionSystem,missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import {findMissionEntities} from '../../packages/sim/mission-entities.mjs';
import {ATTACK_RANGE,guardedGroups,leavingGroups} from '../../packages/sim/mission-guard.mjs';
import {boardingTargets} from '../../packages/sim/boarding.mjs';
import {reactToAttack,trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';
import {checklistView,areaView,clockView} from '../../apps/client/mission-objective-view.mjs';
import {guardSets,inFight,markLabel,markTag} from '../../apps/client/flight-labels.mjs';
import {wardBarView} from '../../apps/client/battle-view.mjs';
import {flightMarks,operationSite} from '../../apps/client/flight-marks.mjs';
import {missionNavigationObjective} from '../../packages/sim/mission-navigation.mjs';
import {stageNode} from './ch45-flythrough-stage.mjs';

const definitionOf=id=>missionDefinitions.find(row=>row.id===id);
const viaNext=(definition,from)=>definition.nodes[from].choices[0].next;
// `change(nodes)` edits the run's own copy of the mission before the step begins, as a mission author would edit the mission. `via:[from,to]`: a
// long mission is staged to the choice `from`, and its answer then leads straight to `to`.
function stage(missionId,nodeId,change,via){
  const region=newRegion();seedSimRandom(region,11);region.missionOnline=new Set();
  const home=region.get('epsilon');addFittedPilot(home,'p0','Pilot 0');
  const pilot=home.pilots.get('p0');pilot.legalId='seat-0';region.missionOnline.add('seat-0');Object.assign(pilot,{docked:true,portId:'station'});
  initializeMissionSystem(region,missionDefinitions);
  const h={region,pilotOf:()=>pilot,place(p,systemId,[x,y,z],{portId,yaw=0,speed=0}={}){
    for(const world of region.values())world.pilots.delete(p.id);
    const world=region.get(systemId),site=portId&&world.sites.find(row=>row.id===portId);world.pilots.set(p.id,p);
    Object.assign(p,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:undefined,x,y,z},{yaw,speed,vx:0,vy:0,vz:0});}};
  try{stageNode(h,{missionId,nodeId:via?viaNext(definitionOf(missionId),via[0]):nodeId});}catch(error){throw Error(missionId+': '+error.message+' '+region.missionGraph.notice);}
  const run=()=>region.missionGraph.runs.at(-1),tick=(seconds=.1)=>{for(let left=seconds;left>1e-6;left-=.1)advanceMissionSystem(region,.1,missionDefinitions);};
  change?.(run().definitionSnapshot.nodes);
  if(via)for(const row of run().definitionSnapshot.nodes[via[0]].choices)row.next=via[1];
  // The last legs by hand: answer, land, or be where the step asks, or wait it out.
  for(let i=0;i<300&&run().node!==nodeId;i++){
    const {objective,choices}=run().definitionSnapshot.nodes[run().node],choice=choices?.find(row=>row.next===nodeId)??choices?.[0];
    if(objective.portId)h.place(pilot,objective.systemId,[0,0,0],{portId:objective.portId});
    else if(objective.position)h.place(pilot,objective.systemId,objective.position);
    if(choice)assert.ok(missionOrder(region,pilot,{action:'choose',runId:run().id,runRevision:run().revision,choiceId:choice.id},missionDefinitions),region.missionGraph.notice);
    else tick(1);
  }
  assert.equal(run().node,nodeId,missionId+' stands at '+run().node);
  const node=run().definitionSnapshot.nodes[nodeId],spawned=node.enter?.find(effect=>effect.type==='spawn');
  if(spawned&&(pilot.docked||!region.get(spawned.systemId).pilots.has(pilot.id)))h.place(pilot,spawned.systemId,spawned.position??[0,0,3000]);
  tick();
  const world=()=>[...region.values()].find(row=>row.pilots?.has(pilot.id));
  return {region,get run(){return run();},pilot,h,tick,world,ships:group=>findMissionEntities(region,run(),group),view:()=>missionSystemView(region,pilot,missionDefinitions).active,
    state:()=>({...regionalState(region,pilot.id),missionSystem:missionSystemView(region,pilot,missionDefinitions)}),
    beside(ship,away=300){h.place(pilot,world().systemId,[ship.x+away,ship.y,ship.z]);}};
}
// Extra fields on one step: checked by the real validator, then applied.
const checked=(id,change)=>{const copy=structuredClone(definitionOf(id));change(copy.nodes);copy.version++;validateMissionDefinitions(missionDefinitions.map(row=>row.id===id?copy:row));return change;};
const edited=(id,nodeId,extra)=>checked(id,nodes=>Object.assign(nodes[nodeId],extra));

test('every group a real step guards is one the mission spawns, and helpers are not among them',()=>{
  const guarded=(id,node)=>new Set([...guardedGroups(definitionOf(id).nodes[node]),...leavingGroups(definitionOf(id).nodes[node])]);
  for(const definition of missionDefinitions){
    const text=JSON.stringify(definition.nodes);
    for(const node of Object.values(definition.nodes))for(const group of guardedGroups(node))assert.ok(text.includes('"group":"'+group+'"'),definition.id+': '+group);
  }
  for(const [id,node,group] of [['ch1-firing-line','trader','kettle'],['ch2-coming-of-shadows','escort','relief'],['side-raider-yard','yard','tamarind'],['side-proxima','blockade','alpha'],
    ['ch4-darkness-light','cover','flagship'],['ch5-movements','lift','families'],['ch4-endgame','chorus','chorus'],['side-cradles','home','lighter']])assert.ok(guarded(id,node).has(group),id+' guards '+group);
  // 3.2: the Narn wing and the Starfury came to help; nothing in the job asks for them.
  const severed=definitionOf('ch3-severed-dreams');
  for(const node of Object.values(severed.nodes))for(const group of guardedGroups(node))assert.ok(!/narn|fury/.test(group),group);
});

test('side-raider-yard: the freighter’s hull is on the panel, falls with her, and says when she is under fire',()=>{
  const c=stage('side-raider-yard','yard'),[ship]=c.ships('tamarind'),[boat]=c.ships('boats');
  c.beside(ship);
  let row=c.view();
  assert.equal(row.wardHull.name,ship.name);assert.equal(row.wardHull.hull,100);assert.ok(row.guard.ids.includes(ship.id));
  ship.hull=ship.maxHull*.4;Object.assign(boat,{npcTarget:ship.id,missionHoldFire:false,x:ship.x+600,y:ship.y,z:ship.z});delete boat.missionHold;
  row=c.view();
  assert.equal(row.wardHull.hull,40);assert.equal(row.wardHull.hit,true);assert.deepEqual(row.guard.hit,[ship.id]);assert.ok(row.guard.by.includes(boat.id));
  assert.match(wardBarView(row.wardHull).text,/40% hull · under fire/);
  for(const other of c.ships('boats'))if(other!==boat)Object.assign(other,{npcTarget:null});
  boat.x=ship.x+ATTACK_RANGE+500;assert.equal(c.view().guard.hit,undefined,'too far off to be attacking');
  boat.x=ship.x+600;boat.disabled=true;assert.equal(c.view().guard.hit,undefined,'a stopped boat attacks nobody');
});

test('ch5-movements: in the crowd only the family ship under attack and her attacker carry a number',()=>{
  const c=stage('ch5-movements','lift',undefined,['denied','lift']),families=c.ships('families');
  assert.ok(families.length>1);
  c.beside(families[0],900);
  for(let i=0;i<60&&!c.world().traffic.some(ship=>ship.missionRun===c.run.id&&ship.missionHostile);i++)c.tick(1);
  const raider=c.world().traffic.find(ship=>ship.missionRun===c.run.id&&ship.missionHostile);
  assert.ok(raider,'a raider is there');
  for(const ship of c.world().traffic)if(ship.missionHostile)ship.npcTarget=null;
  Object.assign(raider,{npcTarget:families[1].id,missionHoldFire:false,x:families[1].x+500,y:families[1].y,z:families[1].z});delete raider.missionHold;
  const state=c.state(),guard=guardSets(state.missionSystem);
  assert.equal(inFight(state,c.pilot,guard),true);
  const label=ship=>markLabel(state.traffic.find(row=>row.id===ship.id),state.traffic.find(row=>row.id===ship.id).missionRole,{guard,quiet:true,distance:'900 m'});
  assert.match(label(families[1]).text,/^Under attack · .+% hull · 900 m$/);assert.equal(label(families[1]).attack,'ward');
  assert.match(label(raider).text,/^Attacker · .+ · 900 m$/);
  assert.doesNotMatch(label(families[0]).text,/900 m/);assert.match(label(families[0]).text,/^Protect · /);
});

test('ch3-severed-dreams: the Starfuries that came to help read "Ally", the ship to defend reads "Protect"',()=>{
  const c=stage('ch3-severed-dreams','secede',undefined,['transfer','secede']),state=c.state(),guard=guardSets(state.missionSystem),word=group=>markTag(c.ships(group)[0],'protect',guard);
  assert.equal(word('b5-wing'),'Ally');assert.equal(word('open-hand'),'Protect');
});

test('side-proxima: the panel says how far inside the screen the pilot is, and how far outside',()=>{
  const c=stage('side-proxima','blockade'),item=c.view(),{position,radius,systemId}=definitionOf('side-proxima').nodes.blockade.objective;
  assert.ok(item.area);
  c.h.place(c.pilot,systemId,[position[0]+radius-1200,position[1],position[2]]);
  assert.equal(c.view().area.inside,1200);assert.deepEqual(areaView(c.view()),{text:'Inside the area by 1.2 km',warning:false});
  c.h.place(c.pilot,systemId,[position[0]+radius+300,position[1],position[2]]);
  assert.deepEqual(areaView(c.view()),{text:'Outside the area by 300 m · go back',warning:true});
});

test('sleeping-in-light with `stay`: a marker on the pilot’s place, a word when they drift off, and nothing depends on it',()=>{
  const id='sleeping-in-light',nodeId=Object.entries(definitionOf(id).nodes).find(([,node])=>node.objective.type==='wait'&&!node.objective.position)[0];
  const place=[1065.83,0,-52.5],stay={systemId:'epsilon',position:place,radius:90,label:'Your place in the line'};
  const c=stage(id,nodeId,edited(id,nodeId,{stay}));
  c.h.place(c.pilot,'epsilon',place);
  let row=c.view();
  assert.deepEqual(row.position,place);assert.equal(row.placeName,stay.label);assert.equal(areaView(row).text,'Inside Your place in the line by 90 m');
  c.h.place(c.pilot,'epsilon',[place[0]+400,0,place[2]]);
  row=c.view();assert.equal(areaView(row).text,'Outside Your place in the line by 310 m · go back');
  assert.equal(c.run.node,nodeId,'the step goes on');
  assert.throws(()=>edited(id,nodeId,{stay:{...stay,radius:5}}),/stay needs a position/);
});

test('ch4-darkness-light: "Wait 10 s" is not on the list, though it still counts',()=>{
  const c=stage('ch4-darkness-light','line'),row=c.view();
  assert.ok(row.objectives.some(item=>item.unlisted));
  assert.ok(checklistView(row).length>=1);assert.ok(checklistView(row).every(item=>!/^Wait/.test(item.text)),JSON.stringify(checklistView(row)));
});

test('ch5-ragged-edge: a contact the scanner offers to uncover is on the list, and ticked for good once a pilot has',()=>{
  const nodeId='raid';
  const c=stage('ch5-ragged-edge',nodeId,undefined,['witness','convoy']);let veiled;
  for(let i=0;i<120&&!veiled;i++){c.tick(1);c.pilot.hull=c.pilot.maxHull;veiled=c.world()?.traffic.find(ship=>ship.shrouded&&ship.missionRun===c.run.id);if(c.run.node!==nodeId)break;}
  assert.ok(veiled,'the contact came');
  const line=()=>checklistView(c.view()).find(item=>/uncover the unresolved contact/.test(item.text));
  assert.equal(line().done,false);
  veiled.shroudSeen=true;c.run.eventTimes[nodeId+':resolved']=c.run.elapsed;c.tick(1);assert.equal(line().done,true);
});

test('ch2-coming-of-shadows with `clockLast`: the clock is out of sight until its last two minutes, and the limit still runs',()=>{
  const nodeId='escort',c=stage('ch2-coming-of-shadows',nodeId,edited('ch2-coming-of-shadows',nodeId,{clockLast:120}));
  const {timeout}=definitionOf('ch2-coming-of-shadows').nodes[nodeId];
  assert.equal(clockView(c.view()),null);
  c.run.clockStart??=0;c.run.elapsed=c.run.clockStart+timeout-119;
  assert.match(clockView(c.view()).text,/1:59/);
  assert.throws(()=>edited('ch2-coming-of-shadows',nodeId,{clockLast:0}),/clockLast/);
});

test('`nameTags` and `guard` take groups of the mission only; a tagged ship keeps its name and distance in a fight',()=>{
  const id='side-raider-yard',c=stage(id,'yard',edited(id,'yard',{nameTags:['boats']})),[ship]=c.ships('tamarind'),[boat]=c.ships('boats');c.beside(ship);
  assert.ok(c.view().guard.tags.includes(boat.id));
  assert.equal(markLabel({id:'x',name:'Quiet Hand'},undefined,{guard:{...guardSets(),tags:new Set(['x'])},quiet:true,distance:'2.0 km'}).text,'Quiet Hand · 2.0 km');
  for(const field of ['guard','nameTags'])assert.throws(()=>edited(id,'yard',{[field]:['nobody']}),/needs a list of groups/);
});

test('`noBoarding` on a spawn ship: the stopped ship is never offered',()=>{
  const id='side-raider-yard',boats=nodes=>{for(const node of Object.values(nodes))for(const effect of node.enter??[])if(effect.type==='spawn'&&effect.group==='boats')for(const ship of effect.ships)ship.noBoarding=true;};
  checked(id,boats);
  const offered=change=>{const c=stage(id,'yard',change),[boat]=c.ships('boats');c.beside(boat);Object.assign(boat,{disabled:true,boardable:true,boardingState:'disabled'});return boardingTargets(c.world()).includes(boat);};
  assert.equal(offered(),true);
  // The boats came with an earlier step of this mission, so the flag is on the ship already.
  const c=stage(id,'yard'),[boat]=c.ships('boats');Object.assign(boat,{noBoarding:true,disabled:true,boardable:true,boardingState:'disabled'});c.beside(boat);
  assert.equal(boardingTargets(c.world()).includes(boat),false);
});

test('ch4-apotheosis: the tow tells its speed and reach, warns before the line parts and says why it did',()=>{
  const c=stage('ch4-apotheosis','shot'),[ship]=c.ships('coop-night-scale');c.h.place(c.pilot,'kar_desh_belt',[ship.x+3000,ship.y,ship.z]);
  for(let i=0;i<60&&!ship.missionRoute?.tow;i++)c.tick(1);
  const limit=ship.missionRoute.tow.distance;
  const text=()=>c.view().objectives.map(item=>item.progress).join(' | ');
  c.beside(ship,limit*.4);
  for(const other of c.world().traffic)if(other.missionHostile)other.missionHoldFire=true;
  const at=away=>{c.beside(ship,away);advanceMissionSystem(c.region,1/30,missionDefinitions);};
  at(limit*.4);assert.match(text(),new RegExp('Night Scale in tow · fly beside her at \\d+ m/s, within '+limit+' m'));
  at(limit*.9);assert.match(text(),/^Losing .*Night Scale · keep to her \d+ m\/s and close in, the line holds \d+ m/);
  at(limit*3);assert.match(text(),new RegExp('Tow lost: you were '+Math.round(limit*3)+' m away\\. .*Night Scale needs a tow'));
});

test('corps-stand-down: the free form shows its price of 3 before the pilot signs',()=>{
  const definition=definitionOf('corps-stand-down'),[nodeId,node]=Object.entries(definition.nodes).find(([,row])=>row.choices?.some(choice=>choice.id==='statement'));
  const c=stage('corps-stand-down',nodeId);
  if(node.at)c.h.place(c.pilot,node.at.systemId,[0,0,0],{portId:node.at.portId});
  const action=c.view().actions.find(row=>row.choiceId==='statement');
  assert.deepEqual(action.standing.map(({faction,amount})=>[faction,amount]),[['civilian',-3]]);
});

test('side-kindness: firing on the dark ship is the pilot’s choice while the step leaves it to him, and a crime once she is a friend',()=>{
  const heat=c=>c.pilot.account.localHeat?.[c.world().systemId]??0,row=(c,id)=>trafficSnapshot(c.world()).find(ship=>ship.id===id);
  const fire=(c,ship)=>{const dealt=ship.maxHull*.3;ship.shield=0;ship.hull-=dealt;reactToAttack(c.world(),ship,c.pilot,dealt+ship.maxShield);};
  const c=stage('side-kindness','dark'),[ship]=c.ships('dark-ship');c.beside(ship);
  assert.equal(row(c,ship.id).openFire,true);
  fire(c,ship);assert.equal(heat(c),0);
  c.tick();assert.equal(c.run.node,'berthShot');fire(c,ship);assert.equal(heat(c),0,'the shots still in the air change nothing');
  const later=stage('side-kindness','berth'),[friend]=later.ships('dark-ship');later.beside(friend);
  assert.equal(row(later,friend.id).openFire,undefined);
  fire(later,friend);assert.equal(heat(later),1);
});

test('side-kindness: in front of the dark ship nothing turns the pilot back to the marker, and outside the ring it does',()=>{
  const c=stage('side-kindness','dark'),{position,radius,systemId}=definitionOf('side-kindness').nodes.dark.objective;
  const marks=away=>{
    c.h.place(c.pilot,systemId,[position[0],position[1],position[2]+away]);
    const active=c.view();return flightMarks({state:{...regionalState(c.region,c.pilot.id),missionSystem:{active}},systemId,pilot:c.pilot,sites:[...c.world().sites,operationSite(active,systemId)],focus:missionNavigationObjective(active)});
  };
  const inside=marks(radius-40),outside=marks(radius+40);
  assert.equal(inside.missionTarget,undefined);assert.equal(inside.destination,undefined);
  assert.deepEqual(outside.missionTarget&&[outside.missionTarget.x,outside.missionTarget.y,outside.missionTarget.z],position);
});
