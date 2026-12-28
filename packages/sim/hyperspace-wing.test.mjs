// Flying hyperspace with a friend (owner 2026-12-28): find them, fly to them with one key, loot side by side, follow them through the gate.
// Real content, real region, real entry points: plotCourse, staged gate jumps, flyWithWingmate, tickRegion.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,flyWithWingmate,joinRegion,pilotRoster,plotCourse,regionalState,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {setInput} from './flight.mjs';
import {inHyper,worldsOf} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,sitesOf} from './hyperspace-sites.mjs';
import {laneMetres} from './hyperspace-lane.mjs';
import {eachLaneWorld,laneWorldOf,withLanePilot} from './hyperspace-lane-world.mjs';
import {advanceBoarding,boardPirate} from './boarding.mjs';
import {wingFlight} from './hyperspace-pull.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
after(()=>{forceAmbush(null);forceSites(null);});
function rig({ambush='none',ids=['a','b']}={}) {
  forceAmbush(ambush);forceSites('loot');
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2259;
  for(const id of ids)joinRegion(region,id,id.toUpperCase());
  tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=id=>worldsOf(region).map(world=>world.pilots.get(id)).find(Boolean);
  const held={};let seq=1;
  const go=()=>{for(const [id,input] of Object.entries(held))setInput(pilot(id)?.hyper?.fight?worldsOf(region).find(world=>world.pilots.has(id)):source,id,{seq:seq++,...input});tickRegion(region,step);};
  const hold=(id,input)=>{held[id]=input;};
  const run=seconds=>{for(let i=0;i<Math.round(seconds/step);i++)go();};
  const until=(predicate,seconds=60)=>{let i=0;for(;i<seconds/step && !predicate();i++)go();assert.ok(predicate(),'condition not reached');return i*step;};
  const stage=id=>{placeAtSlot(source,pilot(id));pilot(id).gateStage.staged=true;};
  const leave=(id,destination='gorash')=>{assert.equal(plotCourse(source,id,{destination}),true);stage(id);until(()=>inHyper(pilot(id)));};
  return {region,source,pilot,run,hold,until,stage,leave,instance:()=>Object.values(region.hyper.instances)[0]};
}
const apart=(a,b)=>Math.hypot(a.hyper.u-b.hyper.u,a.hyper.v-b.hyper.v,laneMetres(a.hyper)-laneMetres(b.hyper));
const place=(pilot,u,v,z)=>{const m=pilot.hyper;Object.assign(m.ship,{x:u,y:v,vx:0,vy:0,vz:0,speed:0});m.u=u;m.v=v;m.s=Math.floor(z/4);m.carry=0;m.longitudinalOffsetM=0;};

test('one key brings a pilot to a friend at a wreck far off the beam, leaves them room, and the controls give the helm back',()=>{
  const r=rig();r.leave('a');r.run(3);r.leave('b');
  const [a,b]=[r.pilot('a'),r.pilot('b')],site=sitesOf(r.instance())[0];
  place(a,site.x+300,site.y,site.z);r.hold('a',{brake:true});
  const start=apart(a,b);
  assert.ok(start>2500,'the friend is well off: '+Math.round(start));
  assert.equal(flyWithWingmate(r.source,'b'),true);
  const seconds=r.until(()=>apart(a,b)<wingFlight.holdM*1.2,30);
  assert.ok(seconds<12,'there in '+seconds.toFixed(1)+' s');
  r.run(3);
  assert.ok(apart(a,b)>wingFlight.holdM*.6,'room to fly: '+Math.round(apart(a,b)));
  r.hold('b',{thrust:1});r.run(.2);
  assert.equal(b.hyper.follow,undefined,'the controls end it');
  assert.ok(b.hyper.ship.speed<=wingFlight.settleMps*1.3,'at a speed the ship can fly');
});

test('on the beam the follower stays beside the friend whatever their drives, and goes out at the same gate',()=>{
  const r=rig();r.leave('a');r.run(12);r.leave('b');
  const [a,b]=[r.pilot('a'),r.pilot('b')];
  a.hyper.rating*=1.6;
  assert.ok(apart(a,b)>4000);
  assert.equal(flyWithWingmate(r.source,'b','a'),true);
  r.until(()=>apart(a,b)<200,30);r.run(4);
  assert.ok(apart(a,b)<200,'side by side: '+Math.round(apart(a,b)));
  r.until(()=>!inHyper(a) && !inHyper(b),240);
  r.until(()=>!r.pilot('a').jump && !r.pilot('b').jump,20);
  assert.ok(r.region.get('gorash').pilots.has('a') && r.region.get('gorash').pilots.has('b'),'both at the destination');
});

test('a pilot left at the gate is told whom to follow, and the same key takes them after the friend and to their side',()=>{
  const r=rig();
  assert.equal(flyWithWingmate(r.source,'b'),false,'nobody has jumped');
  r.leave('a');
  assert.equal(pilotRoster(r.region,'b').find(row=>row.id==='a').canFollow,true);
  assert.equal(flyWithWingmate(r.source,'b'),true);
  assert.equal(r.pilot('b').course.destination,'gorash');
  r.stage('b');r.until(()=>inHyper(r.pilot('b')));
  assert.equal(r.pilot('b').hyper.instance,r.pilot('a').hyper.instance);
  assert.equal(r.pilot('b').hyper.follow?.id,'a');
  r.until(()=>apart(r.pilot('a'),r.pilot('b'))<250,40);
});

test('two pilots cannot follow each other, and nobody is carried out of a fight',()=>{
  const r=rig();r.leave('a');r.run(2);r.leave('b');
  assert.equal(flyWithWingmate(r.source,'b'),true);
  assert.equal(flyWithWingmate(r.source,'a'),false);
  assert.match(r.pilot('a').jumpMessage,/already flying with you/);
  flyWithWingmate(r.source,'b');
  const b=r.pilot('b'),world=laneWorldOf(r.instance());
  world.raiders.push({id:'x',aggressor:'b',hull:10,x:b.hyper.u+400,y:0,z:laneMetres(b.hyper)});
  assert.equal(flyWithWingmate(r.source,'b'),false);
  assert.match(b.jumpMessage,/enemy this close/);
});

test('an ambush meets only the pilots who fly together; the other may fly to the fight and is in it',()=>{
  const r=rig({ambush:'raiders'});r.leave('a');r.run(1);r.leave('b');
  const [a,b]=[r.pilot('a'),r.pilot('b')];
  place(b,0,-6500,500);r.hold('b',{brake:true});
  r.until(()=>!!a.hyper?.fight,40);r.hold('b',{});
  assert.ok(!r.pilot('b').hyper.fight,'the pilot at the wreck is left in peace');
  assert.equal(flyWithWingmate(r.source,'b'),true,r.pilot('b').jumpMessage);
  r.until(()=>!!r.pilot('b').hyper.fight,20);
  assert.equal(r.pilot('b').hyper.follow,undefined);
  assert.ok(r.pilot('b').speed<=wingFlight.settleMps*1.3);
});

test('a friend who leaves the trip gives the helm back',()=>{
  const r=rig();r.leave('a');r.run(8);r.leave('b');
  flyWithWingmate(r.source,'b');r.run(.5);
  r.region.get(r.pilot('a').hyper.home).pilots.delete('a');r.run(.2);
  assert.equal(r.pilot('b').hyper.follow,undefined);
  assert.match(r.pilot('b').jumpMessage,/has left hyperspace/);
});

test('the beam lets go of a ship that turns off it or back along it, and still carries one that flies along',()=>{
  const r=rig({ids:['a']});r.leave('a');
  const a=r.pilot('a'),flown=(yaw)=>{place(a,0,0,3000);a.hyper.ship.yaw=yaw;r.hold('a',{thrust:1});r.run(1);return laneMetres(a.hyper)-3000;};
  assert.ok(flown(0)>300);
  assert.ok(flown(Math.PI)<0,'back along the beam');
  place(a,0,0,3000);a.hyper.ship.yaw=Math.PI/2;r.run(1.5);
  assert.ok(Math.abs(a.hyper.u)>120,'off the beam: '+Math.round(a.hyper.u));
});

test('the friend, the way to them and the time left are on the pilot’s screen',()=>{
  const r=rig();r.leave('a');r.run(10);r.leave('b');
  flyWithWingmate(r.source,'b');r.run(.3);
  const view=regionalState(r.region,'b').hyper;
  assert.equal(view.wing[0].name,'A');
  assert.equal(view.follow.id,'a');assert.ok(view.follow.seconds>0 && !view.follow.beside);
});

test('two pilots at one wreck share it: whoever boards, both are paid and both have a piece of the gear',()=>{
  const r=rig();r.leave('a');r.run(3);r.leave('b');
  const [a,b]=[r.pilot('a'),r.pilot('b')],site=sitesOf(r.instance()).find(item=>item.leg<=1);
  for(const pilot of [a,b]){pilot.hyper.node=site.leg;Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});}
  const world=()=>laneWorldOf(r.instance()),beside=()=>{const wreck=world().traffic.find(ship=>ship.siteWreck && ship.siteId===site.id);place(a,wreck.x+110,wreck.y,wreck.z);place(b,wreck.x+400,wreck.y,wreck.z);return wreck;};
  place(a,site.x+4500,site.y,site.z);r.run(.2);
  const wreck=beside();
  world().raiders.forEach(ship=>Object.assign(ship,{hull:0,disabled:true,destroyed:true}));world().siteReserve?.clear();
  const sealed=[];world().sealLoot=pilot=>{sealed.push(pilot.id);return undefined;};
  world().randomPrize=()=>0;
  const purse=[a,b].map(pilot=>pilot.account.credits);
  withLanePilot(r.region,r.source,a,(lane,pilot)=>boardPirate(lane,pilot,{action:'plunder',targetId:wreck.id,attempt:1}));
  for(let i=0;i<30*6 && wreck.boardingState==='boarding';i++){beside();r.run(step);eachLaneWorld(r.region,w=>advanceBoarding(w));}
  assert.equal(wreck.boardingState,'plundered');
  assert.ok(a.account.credits>purse[0] && b.account.credits>purse[1]);
  assert.deepEqual(sealed.sort(),['a','b']);
});
