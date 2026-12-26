// A pilot answers a battle report and flies there: the marker, the hold on the battle, and ships that are in the distance before he arrives.
// Real Epsilon, real reports, the same entry points the server uses.
import assert from 'node:assert/strict';
import test from 'node:test';
import {battleCueFor} from './clash-aid.mjs';
import {addPilot,removePilot,setInput} from './flight.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {advanceClashes,requestRouteClash} from './fleet-ops.mjs';
import {gatePoint} from './gate-frame.mjs';
import {runHeading} from './gate-run.mjs';
import {hullRadius} from './formations.mjs';
import {cancelCourse,createRegion,joinRegion,plotCourse,regionalState,tickRegion} from './regional.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';

const dt=1/30;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const ships=world=>(world.clash.waveIds??[]).flatMap(id=>world.fleetWaves.find(wave=>wave.id===id)?.members??[]);
const intercept={destination:'epsilon',intercept:true};
const hail=pilot=>pilot.encounterHail?.text??'';

// One reported battle whose centre is `low` to `high` metres from the pilot.
function report(low,high,{from=world=>gatePoint(world.gate,0,170,-1850),face=true}={}){
  for(let seed=1;seed<=160;seed++){
    const region=createRegion(),world=region.get('epsilon');
    region.measureFocus=true;
    let seconds=0;
    region.clock=()=>seconds*1000;
    joinRegion(region,'first','First');
    seedSimRandom(region,seed);seedSimRandom(world,seed);
    const pilot=world.pilots.get('first');
    pilot.legalId='seat-first';
    Object.assign(pilot,from(world),{docked:false,portId:undefined,speed:0});
    world.frontierClock=-5000;
    tickRegion(region,dt);
    if(!requestRouteClash(world,localRouteLanes(world)[0],pilot)||world.clash.phase!=='abstract')continue;
    const distance=range(pilot,world.clash.center);
    if(distance<low||distance>high)continue;
    if(face)Object.assign(pilot,{...runHeading(pilot,world.clash.center),roll:0});
    world.frontierClock=-5000;
    let seq=0;
    const step=(input={})=>{
      setInput(world,pilot.id,{seq:++seq,turn:0,look:0,thrust:0,brake:false,...input});
      seconds+=dt;
      tickRegion(region,dt);
    };
    return {region,world,pilot,step,distance,seconds:()=>seconds};
  }
  assert.fail('no seeded report between '+low+' and '+high+' m');
}
function byHand(pilot,where,thrust=1){
  const heading=runHeading(pilot,where),yaw=heading.yaw-pilot.yaw;
  return {turn:Math.max(-1,Math.min(1,Math.atan2(Math.sin(yaw),Math.cos(yaw))*4)),look:Math.max(-1,Math.min(1,(heading.pitch-pilot.pitch)*4)),thrust};
}
const run=(flight,seconds,input=()=>({}),until=()=>false)=>{
  for(let t=0;t<seconds;t+=dt){
    flight.step(input());
    if(until())return t;
  }
};

test('taking the helm keeps the marker and the battle, and only ends the autopilot',()=>{
  const flight=report(15500,18500),{region,world,pilot,step}=flight;
  assert.equal(plotCourse(world,pilot.id,intercept),true);
  run(flight,2);
  const own=()=>regionalState(region,pilot.id).pilots.find(ship=>ship.id===pilot.id);
  assert.ok(own().interceptStage);
  const {elapsed}=world.clash;
  run(flight,12,()=>({turn:.3,thrust:.4}));
  assert.equal(own().interceptStage,undefined,'the pilot has the helm');
  assert.equal(battleCueFor(world,pilot)?.tracked,true,'the marker stays');
  assert.equal(world.clash.elapsed,elapsed,'the battle waits');
  // Plotting again hands the helm back.
  step();
  assert.equal(plotCourse(world,pilot.id,intercept),true);
  run(flight,1);
  assert.ok(own().interceptStage);
});

test('a slow ship flown by hand from the far side finds the battle there, with the ships in the distance first',t=>{
  const flight=report(38000,60000,{from:world=>{
    const at=gatePoint(world.gate,0,0,-1850),scale=26500/Math.hypot(at.x,at.y,at.z);
    return {x:at.x*scale,y:at.y*scale+300,z:at.z*scale};
  }}),{world,pilot,region}=flight;
  const {count}=world.clash;
  assert.equal(plotCourse(world,pilot.id,intercept),true);
  let created,createdIds;
  const arrived=run(flight,560,()=>byHand(pilot,world.clash.center,.8),()=>{
    assert.equal(world.clash.count,count,'the battle did not end on the way');
    if(created===undefined&&ships(world).length){
      created=range(pilot,world.clash.center);
      createdIds=ships(world).map(ship=>ship.id);
    }
    return range(pilot,world.clash.center)<3400;
  });
  assert.ok(arrived>0,'the pilot arrives');
  t.diagnostic('from '+(flight.distance/1000).toFixed(1)+' km in '+arrived.toFixed(0)+' s, ships created at '+(created/1000).toFixed(1)+' km');
  assert.equal(world.clash.phase,'live');
  assert.equal(world.clash.endedAt,null);
  assert.ok(created>13500);
  const alive=ships(world).filter(ship=>!ship.destroyed&&!ship.disabled);
  assert.equal(alive.length,createdIds.length,'nobody was lost before the pilot could take part');
  const sent=new Set(regionalState(region,pilot.id).traffic.map(ship=>ship.id));
  assert.ok(createdIds.every(id=>sent.has(id)));
});

test('the ships are in the snapshot and in action far out, and the fight turns deadly when the pilot is close',()=>{
  const flight=report(15500,18500),{world,pilot,region}=flight;
  plotCourse(world,pilot.id,intercept);
  run(flight,90,()=>byHand(pilot,world.clash.center),()=>ships(world).length>0);
  const first=ships(world).map(ship=>({id:ship.id,x:ship.x,y:ship.y,z:ship.z}));
  assert.ok(range(pilot,world.clash.center)>13500);
  const sent=new Set(regionalState(region,pilot.id).traffic.map(ship=>ship.id));
  assert.ok(first.every(ship=>sent.has(ship.id)));
  const ids=new Set(first.map(ship=>ship.id));
  let fire=0;
  run(flight,60,()=>byHand(pilot,world.clash.center,.4),()=>{
    if(world.shots.some(shot=>ids.has(shot.ownerId)))fire++;
    return ships(world).some(ship=>range(ship,pilot)<3000);
  });
  assert.ok(fire>30,'weapon fire is seen on the way in');
  assert.ok(ships(world).some((ship,i)=>range(ship,first[i])>60),'the ships manoeuvre');
  assert.ok(ships(world).every(ship=>!ship.destroyed&&!ship.disabled));
  const health=()=>ships(world).reduce((sum,ship)=>sum+ship.hull+ship.armor+ship.shield,0);
  const before=health();
  run(flight,40,()=>({brake:true}),()=>health()<before*.9);
  assert.ok(health()<before*.9,'the real fight has begun');
});

test('ships that are created where a pilot could see them arrive through jump points',()=>{
  let near=0;
  for(const face of [true,false]){
    const flight=report(5000,11000,{face}),{world,pilot}=flight;
    if(!face)Object.assign(pilot,{yaw:runHeading(pilot,world.clash.center).yaw+Math.PI,pitch:0});
    run(flight,6,undefined,()=>ships(world).length>0);
    assert.ok(ships(world).length>0,'a report this close puts its ships out at once');
    assert.ok(ships(world).every(ship=>face?ship.missionVortex?.kind==='arrive':!ship.missionVortex));
    if(face){
      near++;
      run(flight,4);
      assert.ok(ships(world).every(ship=>!ship.inTransit));
    }
  }
  assert.equal(near,1);
  // A hull large enough to stand out at the edge of sight never blinks into view either.
  assert.ok(hullRadius('omega')/14000>.0055&&hullRadius('artemis')/14000<.0055);
});

test('following the first message by hand is enough to be expected',()=>{
  const flight=report(15500,18500),{world,pilot}=flight;
  run(flight,1);
  assert.ok(battleCueFor(world,pilot),'the report comes with a marker');
  assert.ok(!battleCueFor(world,pilot).tracked);
  run(flight,40,()=>byHand(pilot,world.clash.center,.8),()=>battleCueFor(world,pilot)?.tracked);
  assert.equal(battleCueFor(world,pilot)?.tracked,true);
  assert.ok(flight.distance-range(pilot,world.clash.center)<1500);
  const {elapsed,phase}=world.clash;
  assert.equal(phase,'abstract');
  run(flight,3,()=>byHand(pilot,world.clash.center,.8));
  assert.equal(world.clash.elapsed,elapsed);
  assert.equal(cancelCourse(world,pilot.id),true);
  run(flight,12,()=>byHand(pilot,world.clash.center,.8));
  assert.ok(!battleCueFor(world,pilot)?.tracked,'a cancelled battle does not call the pilot back');
});

test('cancelling, docking, leaving and disconnecting let the battle go; idling only ends the wait',()=>{
  for(const how of ['cancel','dock','leave','disconnect','idle']){
    const flight=report(15500,18500),{world,pilot,region}=flight;
    plotCourse(world,pilot.id,intercept);
    run(flight,2);
    addPilot(world,'dockhand','Dockhand');// somebody still in the system keeps it running
    const {elapsed}=world.clash;
    if(how==='cancel')cancelCourse(world,pilot.id);
    if(how==='dock')Object.assign(pilot,{docked:true,portId:'station'});
    if(how==='leave')plotCourse(world,pilot.id,{destination:world.routes?.[0]?.destination??'proxima'});
    if(how==='disconnect')removePilot(world,pilot.id);
    if(how==='idle'){
      run(flight,1,()=>({turn:.4}));
      run(flight,50,()=>({brake:true}));
      assert.equal(world.clash.elapsed,elapsed,'a minute of trouble on the way is allowed');
      run(flight,15,()=>({brake:true}));
      assert.equal(battleCueFor(world,pilot)?.tracked,true,'the marker is still his');
    }else for(let i=0;i<60;i++)tickRegion(region,dt);
    assert.ok(world.clash.elapsed>elapsed||world.clash.phase!=='abstract',how+' stops holding the battle');
    if(how!=='idle'&&how!=='disconnect')assert.ok(!battleCueFor(world,pilot)?.tracked,how);
  }
});

test('nobody can hold a battle for ever by creeping towards it and plotting it again',t=>{
  const flight=report(15500,18500),{world,pilot}=flight,{count,center}=world.clash;
  plotCourse(world,pilot.id,intercept);
  run(flight,1);
  run(flight,1,()=>({turn:.4}));
  // Creep a little closer all the time, and plot again whenever it might help.
  let next=0;
  const ended=run(flight,960,()=>{
    const crawl=byHand(pilot,world.clash.center,1);
    if((next+=dt)>30){next=0;if(world.clash.count===count)plotCourse(world,pilot.id,{...intercept,manual:true});}
    return pilot.speed>12?{...crawl,thrust:0,brake:true}:crawl;
  },()=>world.clash.count!==count);
  t.diagnostic('let go after '+ended?.toFixed(0)+' s at '+range(pilot,center).toFixed(0)+' m, '+world.clash.log.at(-1)?.reason);
  assert.ok(ended>480,'an honest approach has eight minutes');
  assert.ok(ended<480+180+240,'then the arrival window and the fight itself run out');
  assert.equal(battleCueFor(world,pilot),undefined);
});

test('a battle that ends before the pilot is there takes its marker away and says so once',()=>{
  const flight=report(15500,18500),{world,pilot}=flight,{count}=world.clash;
  plotCourse(world,pilot.id,intercept);
  run(flight,2);
  const closing=new Set();
  const ended=run(flight,300,()=>({turn:world.clash.elapsed?0:.3,brake:true}),()=>{
    if(pilot.encounterHail?.id.endsWith('-closed'))closing.add(hail(pilot));
    return world.clash.count!==count;
  });
  assert.ok(ended>60,'a pilot who stops coming still gets the ordinary window');
  run(flight,3,()=>({brake:true}),()=>{
    if(pilot.encounterHail?.id.endsWith('-closed'))closing.add(hail(pilot));
  });
  assert.equal(battleCueFor(world,pilot),undefined);
  assert.deepEqual([...closing],['The battle you were heading for is over. Thank you for answering.']);
});

test('each pilot has his own marker, and one who leaves does not take the battle with him',()=>{
  const flight=report(15500,18500),{world,pilot,region}=flight;
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing');
  wing.legalId='seat-wing';
  Object.assign(wing,{x:pilot.x+300,y:pilot.y,z:pilot.z,docked:false,portId:undefined});
  run(flight,1);
  plotCourse(world,pilot.id,intercept);
  plotCourse(world,wing.id,intercept);
  run(flight,2);
  assert.equal(battleCueFor(world,wing).tracked,true);
  const {elapsed}=world.clash;
  cancelCourse(world,pilot.id);
  run(flight,2);
  assert.ok(!battleCueFor(world,pilot).tracked);
  assert.equal(battleCueFor(world,wing).tracked,true);
  assert.equal(world.clash.elapsed,elapsed,'the wing is still coming');
  removePilot(world,wing.id);
  for(let i=0;i<30;i++)tickRegion(region,dt);
  assert.ok(world.clash.elapsed>elapsed);
});

test('a battle that is seen but not joined ends when its report runs out, and the next one comes no later or sooner',()=>{
  const missed=near=>{
    const flight=report(15500,18500),{world,pilot}=flight,{center,count,duration,elapsed}=world.clash;
    const at=near?{...center,x:center.x+9000}:{x:pilot.x,y:pilot.y,z:pilot.z};
    let seen=0;
    const lasted=run(flight,300,()=>{Object.assign(pilot,at,{speed:0,vx:0,vy:0,vz:0});seen=Math.max(seen,ships(world).length);return {};},()=>world.clash.count>count);
    return {...flight,seen,lasted,left:duration-elapsed,timer:world.clash.timer};
  };
  const unseen=missed(false),seen=missed(true);
  assert.equal(unseen.seen,0);
  assert.ok(seen.seen>1);
  for(const battle of [unseen,seen])assert.ok(Math.abs(battle.lasted-battle.left)<2,battle.lasted+' s of '+battle.left);
  assert.ok(Math.abs(unseen.timer-seen.timer)<2,'the pause before the next battle');
  const leaving=seen.world.fleetWaves.filter(wave=>wave.retired).flatMap(wave=>wave.members);
  assert.ok(leaving.length>1&&leaving.every(ship=>ship.missionVortex?.kind==='depart'),'the ships jump out instead of vanishing');
  run(seen,6);
  assert.ok(leaving.every(ship=>ship.departed));
  assert.ok(!seen.world.fleetWaves.some(wave=>wave.retired),'and make room for the next battle');
});

test('the largest battle keeps to its place while it waits, and a full snapshot under 64 KB',()=>{
  const flags={'canon.ancientsDeparted':true};
  for(let seed=1;seed<=80;seed++){
    const region=createRegion(),world=region.get('proxima');
    let seconds=0;
    Object.assign(region,{measureFocus:true,clock:()=>seconds*1000});
    region.missionGraph={year:2261,flags,resolved:['ch4-into-the-fire'],runs:[]};
    addPilot(world,'first','First');
    seedSimRandom(region,seed);seedSimRandom(world,seed);
    stampWorldWar(world,2261,flags,false);
    const pilot=world.pilots.get('first');
    Object.assign(pilot,gatePoint(world.gate,0,170,-1850),{docked:false,portId:undefined});
    world.frontierClock=-5000;
    advanceClashes(world,0,{});
    world.clash.row='loyalist-interception';
    if(!requestRouteClash(world,localRouteLanes(world)[0],pilot)||routeClashScale(world,world.clash)?.size!=='major'||world.clash.phase!=='abstract')continue;
    const {center}=world.clash,at={};
    for(const axis of ['x','y','z'])at[axis]=center[axis]+(pilot[axis]-center[axis])*12000/range(pilot,center);
    let peak=0;
    for(let t=0;t<100;t+=dt){
      Object.assign(pilot,at,{speed:0,vx:0,vy:0,vz:0});
      seconds+=dt;
      tickRegion(region,dt);
      if(Math.round(t/dt)%30===0)peak=Math.max(peak,Buffer.byteLength(JSON.stringify(regionalState(region,pilot.id))));
    }
    assert.ok(ships(world).length>=8);
    assert.ok(ships(world).every(ship=>!ship.destroyed&&range(ship,center)<4500));
    assert.ok(peak<65536,peak+' bytes');
    return;
  }
  assert.fail('no major battle in the seeded visits');
});

test('the autopilot closes to the battle and hands over there',()=>{
  const flight=report(15500,18500),{world,pilot,region}=flight;
  plotCourse(world,pilot.id,intercept);
  const own=()=>regionalState(region,pilot.id).pilots.find(ship=>ship.id===pilot.id);
  run(flight,200,undefined,()=>ships(world).some(ship=>range(ship,pilot)<3000));
  run(flight,1);
  assert.equal(own().interceptStage,undefined);
  assert.ok(range(pilot,world.clash.center)>1500);
  // The marker leads him the rest of the way, until the battle is ahead of him.
  const until=run(flight,40,()=>{const cue=battleCueFor(world,pilot)??world.clash.center;return range(pilot,cue)>1500?byHand(pilot,cue,.6):{...byHand(pilot,cue,0),brake:true};},()=>!battleCueFor(world,pilot)?.tracked);
  assert.ok(until>0,'arrived');
  assert.ok(range(pilot,world.clash.center)<4000);
});
