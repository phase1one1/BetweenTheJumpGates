// Convoys that call at a station on their way, and the word to jump (owner playtest 2026-12-19), on real generated contracts through the server's
// own tick. The pilot follows the freighters and jumps when they say so; nothing is moved by hand after the start, except the raiders.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';
import {tickRegion} from './regional.mjs';
import {gateArrival,gateStop,missionWorld,portSidePoint,stationStop} from './mission-routes.mjs';
import {contractDistance} from './contract-sites.mjs';
import {encounterPositionClear,encounterSegmentDistance} from './encounter-locations.mjs';
import {stationBodies} from './station-bodies.mjs';
import {hullBound} from './compound-sweep.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {DT,boardConvoy,convoyShips,flies,flyConvoy} from './convoy-flight-support.mjs';
import {groupPace} from './route-pace.mjs';
import {hullPerformance} from './npc-performance.mjs';
import {shipSpeedScale} from './ship-speed.mjs';

const convoys=[2258,2260,2262].flatMap(year=>[0,1,2].flatMap(epoch=>generateMissionContracts('contracts-test',year,epoch))).filter(def=>def.contract.variant==='convoy');
const shipsOf=convoyShips;
const ordinary=convoys.filter(boardConvoy);
const pick=(jumps,ships)=>ordinary.find(def=>def.contract.jumps===jumps&&shipsOf(def).length===ships);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),at=([x,y,z])=>({x,y,z});

const fly=flyConvoy;// a pilot who follows the freighters, kills the raiders at once and jumps on the word (convoy-flight-support.mjs)

test('every system on a convoy route has a stop beside its station, clear of the hull, the berth lane and the way to the gate',()=>{
  const without=[];
  for(const systemId of Object.keys(neighbors)){
    const stop=stationStop(systemId,'any'),world=missionWorld(systemId),dock=world.sites.find(site=>site.kind==='port'&&!site.surface);
    if(!stop){without.push(systemId);continue;}
    assert.deepEqual(stop,stationStop(systemId,'any'),'the same stop every time');
    const berth=gap(at(stop.position),dock),hull=stationBodies(world).find(body=>body.id===dock.id),[dx,dy,dz]=dock.departure;
    assert.ok(berth<1200,systemId+' stops in sight of the station, '+Math.round(berth)+' m');
    assert.ok(encounterPositionClear(world,stop.position,300),systemId);
    for(const end of [gateArrival(systemId),gateStop(systemId)])assert.ok(encounterSegmentDistance(hull,stop.position,end)>hullBound(hull.boxes),systemId+' way clears the hull');
    assert.ok(encounterSegmentDistance(stop.position,dock,[dock.x+dx*1200,dock.y+dy*1200,dock.z+dz*1200])>=450,systemId+' stop is off the berth lane');
    assert.ok(stop.seconds>=10&&stop.seconds<=20&&stop.hail&&!stop.name.includes('·'));
  }
  assert.deepEqual(without,['coriana'],'a system without an orbital station keeps the plain route');
  assert.equal(portSidePoint('coriana','any',[]),null);
});

test('only a system on the way has the stop, its time and pay cover the real trip, and the words name the final stop',()=>{
  validateMissionDefinitions([pick(2,3)]);
  for(const def of convoys){
    const {route}=def.contract,nodes=route.map((_,i)=>def.nodes['leg'+i]);
    assert.deepEqual(Object.keys(def.nodes),route.map((_,i)=>'leg'+i),'one node for each system');
    nodes.forEach((node,i)=>{
      const path=node.enter.find(effect=>effect.group==='relief').route,middle=i>0&&i<route.length-1;
      assert.equal(!!path.stop&&!path.stop.threat,middle,def.id+' leg'+i);
      if(path.stop?.threat)assert.deepEqual([i,path.stop.position],[route.length-1,path.destination],'a wait for a berth is at the very end');
      assert.deepEqual(path.destination,node.objective.destination,'the leg still ends where its objective does');
      assert.ok(node.title.length<=40&&node.title.startsWith(nodes[0].title.split(' · ')[0])&&node.title.endsWith('leg '+(i+1)+' of '+route.length),node.title);
      assert.ok(!node.text.includes(node.title.slice('Escort to '.length).split(' · ')[0]),'the text does not repeat the title: '+node.text);
      if(middle)assert.ok(node.timeout>(gap(at(gateArrival(route[i])),at(path.stop.position))+gap(at(path.stop.position),at(path.destination)))/groupPace(shipsOf(def))+path.stop.seconds+120);
      assert.equal(path.speed,undefined,'it flies at its own speed');
    });
    for(const text of [def.premise,def.stakes,def.contract.job,def.brief.job,...nodes.flatMap(node=>[node.text,node.alert,...(node.hails??[]).map(hail=>hail.text)])])
      assert.doesNotMatch(text??'',/jump when (it|we|they|I|the)\b|jump with (it|them)/i,def.id);
  }
  const def=pick(2,3),[from,middle,to]=def.contract.route,start=def.nodes.leg0.enter[0].position,stop=def.nodes.leg1.enter[0].route.stop.position;
  assert.ok(contractDistance([from,middle,to],start,[250,70,650],{[middle]:stop})>contractDistance([from,middle,to],start,[250,70,650])+2000);
});

test('three freighters fly to the station, stop, come back to the gate and finish; a pilot who follows has time left on every leg',t=>{
  const def=pick(2,3),middle=def.contract.route[1],stop=def.nodes.leg1.enter[0].route.stop,seen={nearest:Infinity,still:0,lines:new Set()};
  const game=fly(def,{delay:10,watch:g=>{
    if(g.run().node!=='leg1')return;
    const ships=g.ships().filter(flies);seen.nearest=Math.min(seen.nearest,...ships.map(ship=>gap(ship,at(stop.position))));
    if(ships.length&&ships.every(ship=>ship.missionWardState==='stopped')){seen.still+=DT;assert.ok(ships.every(ship=>gap(ship,at(stop.position))<400));}
    if(Math.round(g.t/DT)%30===0)seen.lines.add(g.view().objectives[0].progress);
  }});
  assert.equal(game.run().stage,'success',JSON.stringify(game.hails.slice(-3)));
  assert.equal(game.ships().filter(flies).length,3);
  assert.ok(seen.nearest<160,'they reach the stop, '+seen.nearest);
  assert.ok(seen.still>=stop.seconds-1&&seen.still<=stop.seconds+2,'and stand there '+seen.still+' s');
  const lines=[...seen.lines].join('\n');
  for(const part of ['flying to '+stop.name,'at '+stop.name+' · leaves in','3 / 3 at the gate · jump and they go with you'])assert.ok(lines.includes(part),part+' in\n'+lines);
  const texts=game.hails.filter(hail=>hail.node==='leg1').map(hail=>hail.text);
  const order=[texts.findIndex(text=>text.includes('First we stop at '+stop.name)),texts.indexOf(stop.hail),texts.findIndex(text=>text.startsWith('That is done.')),texts.findIndex(text=>text.startsWith('We are all at the gate'))];
  assert.ok(order[0]>=0&&order.every((n,i)=>!i||n>order[i-1]),order.join()+' '+texts.join(' | '));
  for(const [node,left] of Object.entries(game.left))assert.ok(left>=60,node+' leaves '+Math.round(left)+' s');
  t.diagnostic(def.id+' '+def.contract.route.join(' > ')+' via '+middle+': '+JSON.stringify({legSeconds:game.legSeconds,left:game.left,stopped:seen.still}));
});

test('nobody calls the jump while a live freighter is still flying; the call comes once, when the last one is at the gate',()=>{
  let ready=null;
  const game=fly(pick(2,3),{watch:g=>{
    const ships=g.ships().filter(flies);
    // Hold one freighter back on the first leg, so the others wait at the gate for it.
    if(g.run().node==='leg0'&&g.t<90&&ships.length===3){g.held??={x:ships[2].x,y:ships[2].y,z:ships[2].z};Object.assign(ships[2],g.held);}
    if(g.run().node==='leg0'&&ready===null&&ships.length===3&&ships.every(ship=>ship.missionAtGate))ready=g.t;
  }});
  const calls=game.hails.filter(hail=>/Jump when you are ready/.test(hail.text)),first=calls.filter(hail=>hail.node==='leg0');
  assert.ok(calls.every(hail=>hail.flying.every(ship=>ship.at)),JSON.stringify(calls));
  assert.equal(first.length,1,'one call for the group');
  assert.ok(!game.hails.some(hail=>hail.node!=='leg2'&&/We have arrived/.test(hail.text)),'a gate on the way is not the destination');
  assert.ok(Math.abs(first[0].t-ready)<.2,'called at '+first[0].t+', ready at '+ready);
  const early=game.hails.filter(hail=>hail.node==='leg0'&&/others are still on their way/.test(hail.text));
  assert.equal(early.length,1);assert.ok(early[0].t<first[0].t-10&&early[0].flying.find(ship=>ship.name===early[0].speaker).at,'one that is there says so');
  assert.equal(game.run().stage,'success');
});

test('a disabled and a destroyed freighter hold nobody up, at the station or at the gate',()=>{
  const game=fly(pick(2,3),{watch:g=>{
    if(g.run().node!=='leg1'||g.ships().some(ship=>ship.missionGateArrive))return;
    const ships=g.ships();
    if(!g.lost&&ships.some(ship=>ship.missionWardState==='near')){g.lost=ships[1].id;Object.assign(ships[1],{hull:0,destroyed:true});}
    if(!g.hulk&&ships.some(ship=>ship.missionStop?.done)){g.hulk=ships.at(-1).id;Object.assign(ships.at(-1),{disabled:true,boardingState:'disabled',vx:0,vy:0,vz:0,speed:0});}
  }});
  assert.ok(game.lost&&game.hulk,'both were lost on the way');
  assert.ok(game.hails.some(hail=>hail.node==='leg1'&&/^At the gate\. Jump/.test(hail.text)),'the one left calls the jump');
  assert.equal(game.run().stage,'success');
});

test('a pilot who jumps too early is told that the rest wait, and finds them by coming back',()=>{
  const def=pick(2,3),region=newRegion(),all=[...missionDefinitions,def],[from,to]=def.contract.route;
  addPilot(region.get(from),'ace','Ace');const pilot=region.get(from).pilots.get('ace');pilot.legalId='seat:ace';
  advanceMissionSystem(region,0,all);place(region,pilot,from,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),ships=()=>findMissionEntities(region,run,'relief'),step=s=>{for(let n=0;n<s*30;n++){advanceMissionSystem(region,DT,all);tickRegion(region,DT);}};
  const line=()=>missionSystemView(region,pilot,all).active.objectives[0].progress;
  ships()[0].missionGateDone=true;place(region,pilot,to,{position:gateArrival(to)});step(1);
  assert.equal(run.node,'leg0');assert.match(line(),/^1 \/ 3 through the gate · the rest wait for you in /);
  for(let n=0;n<90&&run.node==='leg0';n++){const left=ships().at(-1);place(region,pilot,from,{position:[left.x+400,left.y+60,left.z]});step(1);}
  assert.equal(run.node,'leg1','the rest follow on their own');
});

test('a group flies at its slowest hull\'s own speed, keeps its lanes and never touches; a lone freighter flies at its own',()=>{
  const hulls=def=>new Set(shipsOf(def).map(ship=>ship.hullId)),mixed=ordinary.find(def=>def.contract.jumps===2&&shipsOf(def).length===3&&hulls(def).size===2),lone=ordinary.find(def=>def.contract.jumps===1&&shipsOf(def).length===1&&hulls(def).has('cargo'));
  for(const def of [mixed,lone]){
    const pace=groupPace(shipsOf(def));let top=0,apart=0,close=Infinity;
    const game=fly(def,{watch:g=>{
      const ships=g.ships().filter(flies);top=Math.max(top,...ships.map(ship=>ship.missionGateRun||ship.missionGateDone||ship.missionGateArrive?0:ship.speed));
      assert.ok(ships.every(ship=>ship.hull+ship.armor+ship.shield>=ship.maxHull+ship.maxArmor+ship.maxShield-1),'a contact cost hull at '+g.t);
      if(ships.some(ship=>ship.missionGateRun||ship.missionGateDone||ship.missionGateArrive))return;
      ships.forEach((a,i)=>ships.slice(0,i).forEach(b=>{apart=Math.max(apart,gap(a,b));close=Math.min(close,gap(a,b));}));
    }});
    assert.equal(game.run().stage,'success');
    assert.ok(Math.abs(top-pace)<1,'top speed '+top+', own speed '+pace);
    if(def===mixed){assert.ok(pace<hullPerformance('cargo').speedLimit,'the slow one sets the pace');assert.ok(apart<700&&close>60,'between '+close+' and '+apart+' m apart');}
  }
});

test('raiders catch a moving convoy and hit it before it is safe, and beating them ends the wait for a berth',()=>{
  const def=ordinary.find(entry=>entry.contract.jumps===1&&shipsOf(entry).length===1),wait=def.nodes.leg1.enter[0].route.stop;
  assert.deepEqual(wait.threat,['ambush1','ambush1b'],'every wave of the last leg');
  let hit=null,reached=null;const full={};
  const game=fly(def,{beat:null,watch:g=>{
    Object.assign(g.pilot,{hull:g.pilot.maxHull,shield:g.pilot.maxShield});
    if(g.run().node!=='leg1')return;
    const [ship]=g.ships(),raiders=findMissionEntities(g.region,g.run(),'ambush1');full.at??=ship.hull+ship.armor+ship.shield;full.t??=g.t;
    if(reached===null&&raiders.some(raider=>gap(raider,ship)<1000))reached=g.t-full.t;
    if(hit===null&&ship.hull+ship.armor+ship.shield<full.at-1)hit=g.t-full.t;
  }});
  assert.ok(reached!==null&&hit!==null,'reached '+reached+', hit '+hit);
  assert.ok(hit>=24,'not before the escort had time to answer: '+hit);
  assert.notEqual(game.run().stage,'active','it ends inside its limit');
  const beaten=fly(def);
  assert.equal(beaten.run().stage,'success');
  const second=def.nodes.leg1.events.find(event=>event.effects.some(effect=>effect.group==='ambush1b')).after;
  assert.ok(beaten.legSeconds.leg1>=second&&beaten.legSeconds.leg1<second+wait.seconds/4,'the berth opens when the last wave is beaten, not when the first one is and not at the limit: '+beaten.legSeconds.leg1);
});

test('the recovery tender flies at its own speed too, with the same wait',()=>{
  const def=[0,1,2].flatMap(epoch=>generateMissionContracts('contracts-test',2260,epoch)).find(row=>row.contract.variant==='recovery');
  const tender=def.nodes.cover.enter.find(effect=>effect.group==='witness-tender');
  assert.equal(tender.route.speed,undefined);assert.equal(tender.route.stop?.threat,'ambush');
  validateMissionDefinitions([def]);
});

test('a convoy stored before stations were added still finishes by its own terms',()=>{
  // A real stored definition from the save corpus, and the shape a two-jump one had then: no stop on its route.
  const runs=value=>!value||typeof value!=='object'?[]:value.definitionSnapshot?.contract?[value]:Object.values(value).flatMap(runs);
  const [saved]=runs(JSON.parse(readFileSync(new URL('./fixtures/saves/v7-20261219-contract-variety-contract-convoy-mid-route.json',import.meta.url),'utf8')));
  assert.ok(!JSON.stringify(saved.definitionSnapshot).includes('"stop"'));
  const long=structuredClone(pick(2,3));long.version=13;
  Object.values(long.nodes).forEach((node,i,{length})=>{
    const step=node.enter.find(effect=>effect.group==='relief');delete step.route.stop;step.route.speed=40;
    node.timeout=Math.ceil((i?150:90)+(i<length-1?30:0)+gap(at(step.position),at(step.route.destination))/50*1.6);
  });
  let reloaded=false;
  for(const def of [saved.definitionSnapshot,long]){
    let top=0;
    const game=fly(def,{watch:g=>{
      if(g.run().stage==='active'&&g.run().elapsed>20)top=Math.max(top,...g.ships().map(ship=>ship.missionGateRun||ship.missionGateDone||ship.missionGateArrive?0:ship.speed));
      if(reloaded||def!==long||g.run().node!=='leg1'||g.ships().some(ship=>ship.missionGateArrive))return;
      // Mid-route the run and its ships go through JSON, as a save does.
      reloaded=true;const state=g.region.missionGraph;state.runs[state.runs.length-1]=JSON.parse(JSON.stringify(g.run()));
      const world=g.region.get(g.run().groups.relief.systemId);world.traffic=world.traffic.map(ship=>ship.missionEntity?JSON.parse(JSON.stringify(ship)):ship);
    }});
    assert.equal(game.run().stage,'success',def.id+' '+JSON.stringify(game.hails.slice(-2)));
    assert.ok(!game.hails.some(hail=>/First we stop/.test(hail.text)));
    assert.equal(game.run().definitionSnapshot.version,def.version);
    assert.ok(top<=40*shipSpeedScale+1,'at its stored speed: '+top);
  }
  assert.ok(reloaded);
});
