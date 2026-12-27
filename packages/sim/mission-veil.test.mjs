import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,setInput} from './flight.mjs';
import {tickRegion,requestJump,locate} from './regional.mjs';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {flyUnderCover,shelterShip} from './cover-pilot.mjs';
import {navigationPoint} from './mission-combat-flight.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {createBot} from './combat-bot.mjs';

// The Lady in the Veil, from the palace pad to the Narn transport, flown with the real controls from the real landing court.
// Slow file (scripts/test.mjs): it flies every step in real ticks.
const DT=1/30,definition=definitions.find(item=>item.id==='ch5-veil'),prime='centauri_prime',pad='centauri_prime-surface';

function onThePad({extra=[]}={}){
  const region=newRegion(),home=region.get('epsilon');
  const pilots=['p',...extra].map(id=>{addPilot(home,id,'Pilot '+id);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;return pilot;}),[pilot]=pilots;
  prepare(region,definition,pilot);
  for(const each of pilots)place(region,each,'epsilon',{portId:'station'});
  const graph=region.missionGraph;
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},definitions),graph.notice);
  const run=graph.runs.at(-1),heard=new Map(pilots.map(each=>[each.id,new Set()]));
  for(const each of pilots.slice(1))assert.ok(order(region,each,{action:'helpAndTrack'},run),graph.notice);
  const choose=(choiceId,who=pilot)=>assert.ok(order(region,who,{action:'choose',choiceId},run),choiceId+': '+graph.notice);
  let seq=0,bots=new Map();
  const send=(who,cmd)=>setInput(locate(region,who.id),who.id,{seq:seq=Math.max(seq,who.seq??0)+1,...cmd});
  const step=()=>{advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);for(const each of pilots)for(const hail of missionHailsFor(region,each))heard.get(each.id).add(hail.id.split(':').at(-1));};
  choose('take');for(const each of pilots)place(region,each,prime,{portId:pad});step();
  assert.equal(run.node,'ramp');choose('why');choose('aboard');assert.equal(run.node,'column');
  const launch=who=>{for(const interact of [true,false]){send(who,{interact});tickRegion(region,DT);}assert.equal(who.docked,false,'lifts off');};
  // Steers by the marker: under the column, then to the gate, then to the transport.
  const fly=who=>{
    const world=locate(region,who.id);if(!world||who.jump||who.gateStage)return;
    const leaf=leafObjectives(run.definitionSnapshot.nodes[run.node].objective)[0];if(!leaf||leaf.type==='choice')return;
    if(leaf.systemId!==world.systemId){requestJump(world,who.id,{destination:leaf.systemId});if(who.gateStage)return;}
    const shelter=shelterShip(region,run,leaf,who,world),goal=shelter?null:navigationPoint(region,who,()=>run,definitions);
    // A hold with a top speed: brakes once inside its radius, as the readout says.
    if(leaf.maxSpeed&&Math.hypot(who.x-leaf.position[0],who.y-leaf.position[1],who.z-leaf.position[2])<leaf.radius)return send(who,{brake:true});
    if(!bots.has(who))bots.set(who,createBot());
    send(who,shelter?flyUnderCover(who,shelter,leaf.cover,DT):goal?bots.get(who).step(who,{hostiles:[],goal,hold:0,dt:DT}):{brake:true});
  };
  const until=(done,seconds,each=()=>{})=>{for(let t=0;t<seconds;t+=DT){if(done())return t;each(t);step();}return null;};
  return {region,run,get graph(){return region.missionGraph;},pilots,pilot,heard,choose,launch,fly,until,send,step,view:(who=pilot)=>missionSystemView(region,who,definitions).active,column:()=>findMissionEntities(region,run,'column'),cutters:()=>findMissionEntities(region,run,'cutters')};
}

test('a pilot who lingers on the pad misses nothing: gets beneath, holds there for both passes of the search lights, runs, and is paid in full',()=>{
  const s=onThePad(),credits=s.pilot.account.credits,lit=()=>s.cutters().some(ship=>ship.status==='Sweeping with search lights');
  s.until(()=>false,70);// reads the desk for longer than the step allows: the column waits, and so does the clock
  assert.equal(s.run.node,'column');assert.equal(s.view().timerHeld,true);assert.equal(s.view().timeLeft,180,'reading on the pad costs no time');s.launch(s.pilot);
  const joined=s.until(()=>s.run.node!=='column',30,()=>s.fly(s.pilot));assert.equal(s.run.node,'beneath','after '+joined+' s');
  for(const ship of s.column())assert.ok(ship.unlit&&ship.silent,'she sails dark, and says nothing');
  s.step();assert.equal(s.view().clockLabel,'Stay hidden');assert.ok(s.view().timeLeft<=25);
  let hidden=0,passes=0,was=false,near=Infinity;
  const held=s.until(()=>s.run.node!=='beneath',60,()=>{s.fly(s.pilot);const now=lit();if(now&&!was)passes++;was=now;const cover=s.view()?.detection?.cover;if(cover?.covered)hidden+=DT;near=Math.min(near,cover?.distance??Infinity);});
  assert.equal(s.run.node,'run','after '+held+' s');assert.ok(Math.abs(held-hidden)<1,'hidden the whole time: '+hidden.toFixed(1)+' of '+held.toFixed(1)+' s');
  assert.ok(hidden>20&&hidden<30,'about 25 s: '+hidden.toFixed(1));assert.equal(passes,2);assert.ok(near>25,'never close to touching her: '+near+' m');
  const gone=s.until(()=>s.pilot.jump,60,()=>s.fly(s.pilot));assert.equal(s.run.node,'run');
  assert.ok(gone!==null&&joined+held+gone<75,'lift-off to the gate in '+(joined+held+(gone??NaN)).toFixed(0)+' s');
  for(const id of ['name','below','hidden','lights','hailing','silence','turn','seen'])assert.ok(s.heard.get('p').has(id),'heard '+id);
  // The ships sail on, all of them, after the pilot has gone.
  for(const ship of s.column())assert.ok(ship.speed>10,'the column keeps going: '+ship.status);
  assert.ok(s.until(()=>s.run.node==='across',200,()=>s.fly(s.pilot))!==null,'reaches the transport, at '+s.run.node);assert.ok(s.pilot.account.missionCargo,'she is still aboard');
  const [transport]=findMissionEntities(s.region,s.run,'transport'),berth=[transport.x,transport.y,transport.z];
  assert.ok(s.until(()=>s.run.node==='veil',60,()=>s.fly(s.pilot))!==null,'holds beside it while she crosses');
  assert.ok(Math.hypot(transport.x-berth[0],transport.y-berth[1],transport.z-berth[2])<20,'the transport waits until she is across');assert.equal(s.pilot.account.missionCargo,undefined,'and she is off the ship: customs at Babylon 5 has nothing to find');
  assert.equal(s.pilot.hull,s.pilot.maxHull);
  s.until(()=>false,2);assert.ok(s.heard.get('p').has('unveiled'),'hears her beside the transport');
  place(s.region,s.pilot,'epsilon',{portId:'station'});s.step();assert.equal(s.run.node,'log','the log is decided at Babylon 5');
  s.choose('nakesh');collectSharedRewards(s.region,s.graph.runs.at(-1),s.pilot);// the fee waits at Babylon 5
  assert.equal(s.graph.runs.at(-1).stage,'success');assert.equal(s.pilot.account.credits-credits,1300);
  assert.equal(s.graph.flags['ch5.veil'],'safe');assert.equal(s.graph.flags['ch5.columnLog'],'nakesh');
});

test('an idle pilot is caught, Londo gets her out anyway, and only the medicine is paid',()=>{
  const s=onThePad(),credits=s.pilot.account.credits;s.launch(s.pilot);
  assert.ok(s.until(()=>s.run.node!=='column',60,()=>s.send(s.pilot,{brake:true}))!==null);
  assert.equal(s.run.node,'caught');assert.ok(s.heard.get('p').has('scans'),'told of the scan first');
  assert.ok(s.until(()=>s.run.node==='caughtVeil',300,()=>s.fly(s.pilot))!==null);
  s.until(()=>false,20,()=>s.fly(s.pilot));assert.ok(s.heard.get('p').has('roar'));for(const id of ['fee','dignity'])assert.ok(s.heard.get('p').has(id),id+' is heard wherever the pilot has jumped to');
  assert.ok(!s.heard.get('p').has('seen')||!s.heard.get('p').has('insist'),'nobody is discovered twice');
  place(s.region,s.pilot,'epsilon',{portId:'station'});s.step();assert.equal(s.run.node,'gossip');
  s.choose('home');s.until(()=>s.run.stage==='failure',2);
  assert.equal(s.run.stage,'failure');assert.equal(s.pilot.account.credits-credits,250);
  assert.equal(s.graph.flags['ch5.veil'],'caught');assert.equal(s.graph.flags['ch5.columnLog'],undefined);
});

test('a pilot who stops beneath her is left in the lights and caught; one who drifts out and goes back is not',()=>{
  const s=onThePad();s.launch(s.pilot);s.until(()=>s.run.node==='beneath',30,()=>s.fly(s.pilot));s.until(()=>false,4,()=>s.fly(s.pilot));
  const out=s.until(()=>s.run.scanProgress>.5,30,()=>s.send(s.pilot,{brake:true}));assert.ok(out!==null,'seen');assert.equal(s.run.node,'beneath');
  s.until(()=>s.view()?.detection?.cover?.covered,20,()=>s.fly(s.pilot));assert.equal(s.run.node,'beneath','back in time');s.until(()=>false,1,()=>s.fly(s.pilot));assert.equal(s.run.scanProgress,0);
  // Stopping under the slow column buys time, for the ships astern pass over him too. It does not save him.
  assert.ok(s.until(()=>s.run.node==='caught',60,()=>s.send(s.pilot,{brake:true}))!==null,'caught, at '+s.run.node);
});

test('a pilot who matches her speed and lets go of the stick is out from under her when she slows, and caught',()=>{
  const s=onThePad();s.launch(s.pilot);s.until(()=>s.run.node==='beneath',30,()=>s.fly(s.pilot));s.until(()=>s.heard.get('p').has('slows')||s.run.node!=='beneath',20,()=>s.fly(s.pilot));
  assert.equal(s.run.node,'beneath');s.until(()=>s.run.node!=='beneath',40,()=>s.send(s.pilot,{}));assert.equal(s.run.node,'caught');
});

test('two pilots: the wingman hears it all, can leave under the column, and the run goes on',()=>{
  const s=onThePad({extra:['q']}),[p,q]=s.pilots;s.launch(p);s.launch(q);
  s.until(()=>s.view()?.detection?.cover?.covered,90,()=>{s.fly(p);s.fly(q);});
  assert.ok(s.view().detection.cover.covered);s.until(()=>false,6,()=>{s.fly(p);s.fly(q);});for(const id of ['below','lights'])assert.ok(s.heard.get('q').has(id));
  assert.ok(order(s.region,q,{action:'leave'},s.run),s.graph.notice);
  assert.ok(s.until(()=>s.run.node==='run',260,()=>s.fly(p))!==null);
});

test('two pilots: the one with the lady aboard must finish; if their game drops out, the other is not stranded',()=>{
  const s=onThePad({extra:['q']}),[p,q]=s.pilots;s.launch(p);s.launch(q);
  s.until(()=>false,10,()=>{s.fly(p);s.fly(q);});
  assert.equal(order(s.region,p,{action:'leave'},s.run),false);assert.match(s.graph.notice,/before leaving/);
  // A refused order puts the graph back as it was: read the run from it again.
  const run=()=>s.graph.runs.find(item=>item.id===s.run.id);
  s.region.missionOnline=new Set(['seat:q']);for(const world of s.region.values())world.pilots.delete(p.id);
  assert.equal(run().node,'beneath');run().elapsed=59;
  const send=cmd=>s.send(q,cmd);
  assert.ok(s.until(()=>run().node!=='beneath',10,()=>send({brake:true}))!==null,'time runs out for a carrier who is gone');
  assert.equal(run().node,'caught');place(s.region,q,'selari_crossing',{position:run().definitionSnapshot.nodes.caught.objective.position});
  assert.ok(s.until(()=>run().node==='caughtVeil',20)!==null);
  place(s.region,q,'epsilon',{portId:'station'});assert.ok(s.until(()=>run().node==='gossip',2)!==null);
  assert.ok(order(s.region,q,{action:'choose',choiceId:'home'},run()),s.graph.notice);s.until(()=>false,1);
  assert.equal(run().stage,'failure');
});
test('ten seconds late off the pad is still in time, hidden or at the gate',()=>{
  const s=onThePad();s.launch(s.pilot);for(let t=0;t<10;t+=DT){s.send(s.pilot,{thrust:0,brake:true});s.step();}
  s.until(()=>s.run.node!=='column',30,()=>s.fly(s.pilot));assert.equal(s.run.node,'beneath');
  s.until(()=>s.run.node!=='beneath',60,()=>s.fly(s.pilot));assert.equal(s.run.node,'run');
  assert.ok(s.until(()=>s.pilot.jump||s.run.node!=='run',60,()=>s.fly(s.pilot))!==null);assert.ok(s.pilot.jump&&s.run.node==='run','away');
});
