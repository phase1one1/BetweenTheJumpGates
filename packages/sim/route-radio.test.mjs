import assert from 'node:assert/strict';
import test from 'node:test';
import {battleCueFor} from './clash-aid.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {advanceClashes,requestRouteClash} from './fleet-ops.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {sessionDigest} from './mission-hail-post.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {routeMusterActive} from './route-battle-state.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

const dt=1/30;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const chatter=hails=>hails.find(hail=>hail.id.includes('-chatter-'));

function revisionSample(seed=6){
  const systemId='proxima',year=2261;
  const world=seedSimRandom(createWorld(systemId),seed),region=new Map([[systemId,world]]);
  region.missionGraph={year,flags:{},resolved:[]};
  worldRegions.set(world,region);
  stampWorldWar(world,year,region.missionGraph.flags,false);
  let seconds=0;
  region.clock=()=>seconds*1000;
  const join=(id,name,point)=>{
    addPilot(world,id,name);
    const pilot=world.pilots.get(id);
    Object.assign(pilot,point,{legalId:'seat-'+id,docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
    return pilot;
  };
  const near=join('near','Kestrel',gatePoint(world.gate,0,170,-1850));
  world.frontierClock=-500;
  advanceClashes(world,0,{});
  world.clash.row='loyalist-interception';
  assert.ok(requestRouteClash(world,localRouteLanes(world)[0],near),systemId+' seed '+seed);
  assert.equal(routeClashScale(world,world.clash)?.size,'major');
  for(let i=0;i<8&&world.clash.phase==='abstract';i++){
    const {x,y,z}=world.clash.center,angle=i*Math.PI/4;
    Object.assign(near,{x:x+3900*Math.cos(angle),y,z:z+3900*Math.sin(angle)});
    advanceClashes(world,1,{});
  }
  assert.equal(world.clash.phase,'live');
  assert.ok(routeMusterActive(world),'the reported battle has a full assembly interval');
  const {x,y,z}=world.clash.center,farPoint={x:x+26000,y,z};
  const far=join('far','Osprey',farPoint);
  const fly=()=>{seconds+=dt;tick(world,dt);};
  return {world,region,far,near,farPoint,join,fly};
}

test('delayed major formation radios both sides to pilots nearby and beyond 25 km, including a late listener',t=>{
  const {world,region,far,near,farPoint,join,fly}=revisionSample();
  const start=world.clash.count,center=world.clash.center;
  const heards=[new Map(),new Map(),new Map()];
  let late,firstBattleCall;
  for(let i=0;i<230/dt&&world.clash.count===start;i++){
    fly();
    if(!late&&i>=36/dt){
      late=join('late','Linnet',farPoint);
      assert.equal(chatter(missionHailsFor(region,late)),undefined,'no old transmission on arrival');
    }
    for(const [index,pilot] of [near,far,late].entries()){
      if(!pilot)continue;
      const line=chatter(missionHailsFor(region,pilot));
      if(line&&!heards[index].has(line.id)){
        heards[index].set(line.id,{...line,time:i*dt});
        if(line.channel==='battle')firstBattleCall??={mustering:routeMusterActive(world)};
      }
    }
  }
  const heard=heards.map(calls=>[...calls.values()]);
  t.diagnostic(JSON.stringify(heard.map(calls=>calls.map(({event,time})=>[event,Math.round(time*10)/10]))));
  assert.equal(firstBattleCall?.mustering,false,'the opening exchange gives no battle play-by-play');
  assert.ok(range(far,center)>25000&&range(late,center)>25000);
  assert.equal(battleCueFor(world,far),undefined);
  assert.equal(far.input?.pdTarget,undefined);
  const farCalls=heard[1].filter(line=>line.channel==='battle');
  assert.ok(farCalls.length>=8&&farCalls.length<=19,'a full operation sustains an event-driven circuit');
  const challenge=farCalls.find(line=>line.event==='challenge'),reply=farCalls.find(line=>line.event==='reply');
  assert.ok(challenge&&reply&&reply.time>challenge.time,'both real sides join the exchange after mustering');
  assert.notEqual(challenge.faction,reply.faction);
  assert.ok(farCalls.some(line=>line.event==='incoming'||line.event==='reinforce'),'reserve jump activity reaches the far listener');
  assert.ok(heard[2].some(line=>line.time>=36&&line.channel==='battle'),'a late pilot joins current radio beyond sensor range');
  for(const calls of heard){
    assert.equal(new Set(calls.map(line=>line.text)).size,calls.length,'one circuit does not repeat its own text');
  }
  for(const pilot of [far,near,late])assert.equal(pilot.account.encounterHistory,undefined);
});

test('live battle audio cannot follow a pilot into hyperspace, replay or an offline seat',()=>{
  const {region,far,fly}=revisionSample();
  // The report itself also reaches him: wait until only the battle is talking.
  for(let i=0;i<60/dt&&(!chatter(missionHailsFor(region,far))||far.encounterHail?.expiresAt>region.clock());i++)fly();
  assert.ok(chatter(missionHailsFor(region,far)));
  for(const [carrier,flag,value] of [[far,'jump',{phase:'hyperspace'}],[far,'hyper',{fight:{}}],
    [far,'replayBaseline',{}],[region,'trainingReplay',true],[region,'missionOnline',new Set()]]){
    carrier[flag]=value;
    assert.deepEqual(missionHailsFor(region,far),[],flag);
    delete carrier[flag];
  }
  const live=chatter(missionHailsFor(region,far));
  assert.ok(live);
  const mission={id:'active-order',speaker:'Control',text:'Clear the approach.',systemId:live.systemId,
    expiresAt:live.expiresAt,audience:[sessionDigest(far.id)],urgent:true};
  region.missionGraph.runs=[{id:'mission',members:[{id:far.legalId}],hailEvents:[mission]}];
  assert.deepEqual(missionHailsFor(region,far).map(hail=>hail.id),[mission.id]);
  region.missionGraph.runs=[];
  assert.deepEqual(missionHailsFor(region,far),[],'a superseded ambient line cannot surface afterward');
});
