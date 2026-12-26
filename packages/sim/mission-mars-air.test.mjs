// Air for Mars (side-mars-air) flown with real spawns and the real tick, and what it adds to 4.5. The case that opens it is in word-for-mars.test.mjs.
// That a pilot who never fires loses both boats, and 4.5's transports with any friends along, is in escort-needs-pilot.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {marsAirLane} from '../../content/missions/side-mars-air.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {escort} from './escort-idle-pilot.mjs';
import {MISSION,right,to,world} from './word-for-mars-support.mjs';

// ---------- the flight ----------
// The real mission from Ruth's table, the pilot beside whichever boat still flies. `beaten` disables every fighter as it comes; `lose` sinks a boat at the drop.
function fly({missed=false,beaten=true,lose,choice}={}){
  const c=world().solve({missed}).accept(),out={c,heard:new Map(),seen:new Set()};
  assert.equal(/second patrol out since last week/.test(JSON.stringify(c.view().active.voices??[])),missed);
  c.choose('go');c.move('sol',null,[-500,300,500]);
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]),space=c.region.get('sol'),group=id=>findMissionEntities(c.region,c.run(),id);
  const step=()=>{
    const boat=['long-handle','second-bell'].flatMap(group).find(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted);
    if(boat&&['crossing','drop'].includes(c.run().node))Object.assign(c.pilot,{docked:false,portId:null,x:boat.x+300,y:boat.y+60,z:boat.z});
    if(beaten)for(const ship of space.traffic)if(ship.missionRun===c.run().id&&ship.missionHostile)ship.disabled=true;
    driver.step([[c.pilot,{}]]);Object.assign(c.pilot,{hull:c.pilot.maxHull,shield:c.pilot.maxShield});
    for(const hail of c.run().hailEvents??[])if(!out.heard.has(hail.text))out.heard.set(hail.text,{speaker:hail.speaker,at:driver.seconds});
    for(const id of ['patrol','second','extra'])if(group(id).length)out.seen.add(id);
  };
  const until=(done,limit)=>{for(const end=driver.seconds+limit;driver.seconds<end&&!done();)step();};
  until(()=>c.run().node!=='crossing',250);out.crossed=driver.seconds;out.node=c.run().node;
  if(out.node==='drop'){if(lose){const [ship]=group(lose);Object.assign(ship,{hull:0,destroyed:true});}until(()=>c.run().node!=='drop',60);out.node=c.run().node;}
  if(choice){
    c.choose(choice);until(()=>false,20);out.boom=space.traffic.filter(ship=>ship.missionRun===c.run().id&&ship.missionHostile&&!ship.disabled).length;
    c.move('sol','sol-port');until(()=>c.run().node==='board',5);assert.equal(c.run().node,'board',c.state.notice);
    out.board=JSON.stringify(c.view().active.voices);out.credits=c.pilot.account.credits;c.choose('done');collectSharedRewards(c.region,c.run(),c.pilot);
  }
  out.says=pattern=>[...out.heard].find(([text])=>pattern.test(text))?.[1];
  return out;
}

test('nobody fires, after a wrong answer: a third pair comes and both boats burn off Mars, with nobody dead',()=>{
  const flight=fly({missed:true,beaten:false});
  assert.equal(flight.node,'towels');assert.ok(flight.seen.has('extra'));assert.match(flight.says(/two more! On the right/).speaker,/Reyes/);
  flight.c.choose('home');assert.equal(flight.c.run().stage,'failure');assert.equal(flight.c.state.flags['side.marsAir'],undefined);assert.ok(!flight.c.state.completed.includes(MISSION));
});

test('told: the boats arrive, Dot finds the charge, both come home and Number One lets it go over the desert',()=>{
  const flight=fly({choice:'tell'}),{c}=flight;
  assert.ok(!flight.seen.has('extra'),'no third pair for a pilot who was right the first time');assert.ok(flight.crossed>100&&flight.crossed<140,'the crossing took '+flight.crossed);
  assert.match(flight.says(/half as heavy again/).speaker,/Dot/);assert.ok(flight.says(/You’re late/));assert.ok(flight.says(/over the desert/));assert.ok(flight.says(/It went off when it landed/));
  assert.match(flight.board,/Forty years/);assert.equal(flight.boom,0,'nobody is left to fight');
  assert.equal(c.run().stage,'success');assert.equal(c.state.flags['side.marsAir'],'told');assert.ok(c.state.completed.includes(MISSION));
  assert.equal(c.pilot.account.missionStanding.civilian,11);assert.ok(c.pilot.account.credits>=flight.credits+450);
});

test('dropped, with the Long Handle lost: Reyes has her lines, the money is paid and Mars finds out',()=>{
  const flight=fly({choice:'drop',lose:'long-handle'}),{c}=flight;
  assert.match(flight.says(/This one won’t shift/).speaker,/Reyes/);assert.equal(flight.says(/half as heavy again/),undefined);
  assert.match(flight.says(/I told you it wouldn’t shift/).speaker,/Reyes/);assert.equal(flight.says(/I said it was heavy/),undefined);
  assert.match(flight.board,/Dot’s gone home/);assert.equal(c.state.flags['side.marsAir'],'dropped');assert.equal(c.pilot.account.missionStanding.civilian,0);
  assert.ok(c.pilot.account.credits>=flight.credits+450);
});

test('the lane: a straight line from Io to the night side that every held pair waits beside',()=>{
  assert.ok(marsAirLane.length>22000&&marsAirLane.length<26000);
  const definition=missionDefinitions.find(row=>row.id===MISSION);
  assert.deepEqual(definition.nodes.crossing.enter.filter(row=>row.hostile).map(row=>[row.hold,row.hostileOnRelease]),[[true,true],[true,true]]);
});

// ---------- 4.5 ----------
const chorus={id:'ch4-endgame',node:'chorus',ward:['chorus'],systemId:'sol'},friends=['second-bell','long-handle'];
const trace=(row,change)=>{const lines=[],said=new Set();let next=0;
  const run=escort(row,{seed:3,change,watch:({region,run,seconds})=>{for(const hail of run().hailEvents??[])said.add(hail.speaker);if(seconds<next)return;next+=1;
    lines.push(region.get('sol').traffic.filter(ship=>ship.missionRun===run().id).map(ship=>[ship.name,ship.x,ship.y,ship.z,ship.hull,ship.shield].join(' ')).join('|'));}});
  return {lines,said,end:[run.node,run.lost],groups:lines[0]};};

test('4.5 is what it was for a pilot who never touched the case, to the last metre; a boat or two joins one who did',()=>{
  const count=({chorus:node,paymaster})=>[node.enter.length,node.events.length,paymaster.voices.length];
  const strip=definition=>{const {chorus:node,paymaster}=definition.nodes,whole=count(definition.nodes);node.enter=node.enter.filter(row=>!friends.includes(row.group));node.events=node.events.filter(row=>!['both-boats','one-boat'].includes(row.id));paymaster.voices=paymaster.voices.filter(row=>!/Number One/.test(row.speaker));
    assert.deepEqual(count(definition.nodes),whole.map(value=>value-2),'two boats, two lines and two voices came out');};
  const now=trace(chorus),was=trace(chorus,strip);
  assert.ok(now.lines.length>30);assert.deepEqual(now.lines,was.lines);assert.deepEqual(now.end,was.end);assert.deepEqual([...now.said],[...was.said]);
  const helped=value=>trace({...chorus,flags:{'side.marsAir':value},completed:[MISSION]}),told=helped('told'),dropped=helped('dropped');
  assert.match(told.groups,/Second Bell/);assert.match(told.groups,/Long Handle/);assert.ok([...told.said].some(name=>/Dot/.test(name)));
  assert.match(dropped.groups,/Second Bell/);assert.doesNotMatch(dropped.groups,/Long Handle/);assert.ok([...dropped.said].some(name=>/Reyes/.test(name)));
  for(const run of [told,dropped])assert.equal(run.end[0],'chorusLost','a run in which nobody fires still fails');
});
