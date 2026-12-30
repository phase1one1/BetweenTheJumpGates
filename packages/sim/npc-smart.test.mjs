// Missile breaks (npc-maneuver.mjs), pairs (npc-wing.mjs) and frigate and champion habits (npc-habits.mjs), through the real mission spawn, the
// real mover and the real missiles.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {weapons} from './flight-content.mjs';
import {applyHit,launchInheriting} from './combat-strike.mjs';
import {advanceShots,rechargeNpcs} from './flight-combat.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {BENCH_ORIGIN as O} from './aim-assist-eval.mjs';

const DT=1/30,gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),health=ship=>ship.hull+ship.armor+ship.shield;
function arena(ships,{range=1200,runId='m',spawn={}}={}){
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:O.x,y:O.y,z:O.z,vx:0,vy:0,vz:0,yaw:Math.PI,pitch:0,docked:false,portId:null,legalId:'seat:p'});// nose away from the spawn
  const run={id:runId,stage:'active',title:'Smart',members:[{id:'seat:p'}],groups:{},receipts:[]};
  applyMissionEffect(region,{},run,{type:'spawn',group:'g',systemId:'epsilon',position:[O.x,O.y,O.z+range],hostile:true,...spawn,ships:ships.map(ship=>({name:'Foe',count:1,...ship}))},'g');
  const foes=findMissionEntities(region,run,'g');
  const step=fly=>{
    fly?.(pilot);const starts=new Map([...foes,pilot].map(ship=>[ship.id,{x:ship.x,y:ship.y,z:ship.z}]));
    moveMissionEntities(region,run,DT);advanceShots(world,DT,starts);rechargeNpcs(world,DT);world.tick++;
  };
  return {region,world,run,pilot,ships:foes,step};
}
const aimAt=(pilot,ship)=>{pilot.yaw=Math.atan2(ship.x-pilot.x,ship.z-pilot.z);pilot.pitch=Math.atan2(ship.y-pilot.y,Math.hypot(ship.x-pilot.x,ship.z-pilot.z));};
const fire=(a,ship,id='mediumGuided',from=a.pilot)=>{
  const w=weapons[id],d=gap(from,ship),aim={x:(ship.x-from.x)/d,y:(ship.y-from.y)/d,z:(ship.z-from.z)/d};
  return launchInheriting(a.world,{x:from.x+aim.x*20,y:from.y+aim.y*20,z:from.z+aim.z*20},aim,id,a.pilot.id,w.speed,w.range,a.pilot,ship.id);
};
const wound=(a,ship)=>applyHit(ship,{...weapons.pulse,damage:1},100,undefined,{world:a.world,attackerId:a.pilot.id});

// One missile at a fighter that is fighting the pilot. Returns whether it hit.
function volley(tier,n,{faction='earth',hullId='starfury',tired=false,spawn}={}){
  const a=arena([{hullId,faction,tier}],{runId:'v'+n,range:1500,spawn}),[ship]=a.ships;
  for(let i=0;i<60+n*7;i++)a.step();
  for(let i=0;i<30*30&&(gap(a.pilot,ship)<900||gap(a.pilot,ship)>1700);i++)a.step();
  if(tired)ship.evade={...(ship.evade??{aimed:0,react:0,slip:0,count:0}),rest:6};
  const before=health(ship),shot=fire(a,ship);
  for(let i=0;i<30*10&&a.world.shots.includes(shot);i++)a.step();
  return health(ship)<before;
}
const hits=(tier,options)=>Array.from({length:30},(_,n)=>volley(tier,n,options)).filter(Boolean).length;

test('a good crew breaks from a missile in time more often than a green one, and none escapes every missile',()=>{
  const green=hits('green'),standard=hits('standard'),champion=hits('champion');
  assert.ok(champion<standard&&standard<=green,`green ${green}, standard ${standard}, champion ${champion}`);
  assert.ok(green>=21,'a green crew is still hit: '+green+' of 30');
  assert.ok(champion>=6,'a missile is worth firing at a champion: '+champion+' of 30');
});

test('a crew that has just dodged has nothing left for the missile, and a Shadow never breaks',()=>{
  assert.ok(hits('champion',{tired:true})>=27);
  assert.ok(hits('champion',{faction:'shadow',hullId:'shadow-fighter'})>=27);
});

// A pilot who turns at a fighter's pace and stays on `prey` for a while. Returns how much of the time the roles were split and the other ship was astern.
function chase(a,prey,seconds){
  const {pilot}=a,other=a.ships.find(ship=>ship!==prey),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),limit=1.1*DT;
  let astern=0,split=0,ticks=0;
  for(let i=0;i<30*seconds;i++){
    const d=gap(pilot,prey),yaw=Math.atan2(prey.x-pilot.x,prey.z-pilot.z),pitch=Math.atan2(prey.y-pilot.y,Math.hypot(prey.x-pilot.x,prey.z-pilot.z));
    pilot.yaw=wrap(pilot.yaw+Math.max(-limit,Math.min(limit,wrap(yaw-pilot.yaw))));pilot.pitch+=Math.max(-limit,Math.min(limit,pitch-pilot.pitch));
    const c=Math.cos(pilot.pitch),nose=[Math.sin(pilot.yaw)*c,Math.sin(pilot.pitch),Math.cos(pilot.yaw)*c],v=d>450?210:110;
    Object.assign(pilot,{vx:nose[0]*v,vy:nose[1]*v,vz:nose[2]*v});pilot.x+=pilot.vx*DT;pilot.y+=pilot.vy*DT;pilot.z+=pilot.vz*DT;
    a.step();
    if(i<30*5)continue;
    ticks++;split+=prey.pair?.role==='bait'&&other.pair?.role==='tail'?1:0;
    if((other.x-pilot.x)*nose[0]+(other.y-pilot.y)*nose[1]+(other.z-pilot.z)*nose[2]<0)astern++;
  }
  return {split:split/ticks,astern:astern/ticks};
}
test('two good fighters split: the one the pilot chases holds the eye, the other works round to the tail, and turning swaps them',()=>{
  const flown=tier=>{
    let split=0,astern=0,swapped=0;const N=8;
    for(let n=0;n<N;n++){
      const a=arena([{hullId:'frazi',faction:'narn',tier},{hullId:'frazi',faction:'narn',tier}],{range:1500,runId:'p'+n}),[one,two]=a.ships;
      const first=chase(a,one,40);split+=first.split/N;astern+=first.astern/N;swapped+=chase(a,two,20).split/N;
    }
    return {split,astern,swapped};
  };
  const green=flown('green'),champion=flown('champion'),shown=JSON.stringify({green,champion});
  assert.ok(champion.split>.4&&champion.swapped>.3,shown);
  assert.ok(champion.astern>.6&&champion.astern>green.astern+.1,shown);
  const alone=arena([{hullId:'starfury',faction:'earth',tier:'champion'}]);
  for(let i=0;i<300;i++)alone.step(pilot=>aimAt(pilot,alone.ships[0]));
  assert.ok(!alone.ships[0].pair?.role,'a ship on its own takes no role');
});

const thentus=options=>{const a=arena([{hullId:'thentus',faction:'narn',tier:'champion'}],{range:800,...options}),[ship]=a.ships;for(let i=0;i<60;i++)a.step();return {a,ship};};
test('a champion Thentus with its shield gone backs off and restarts it when left alone, once',()=>{
  const {a,ship}=thentus(),from=gap(a.pilot,ship);
  ship.shield=0;let guns=0;
  for(let i=0;i<30*8;i++){a.step();if(ship.shieldRestartRemaining>0){guns++;assert.match(trafficSnapshot(a.world).find(row=>row.id===ship.id).combatReadout,/hit to interrupt/);}}
  assert.ok(guns>=30*3.5,'its guns were off for the restart');
  assert.ok(gap(a.pilot,ship)>from+300,'it backed off');
  assert.ok(ship.shield>=ship.maxShield*.45,'shield '+ship.shield);
  ship.shield=0;for(let i=0;i<30*10;i++)a.step();
  assert.ok(ship.shield<ship.maxShield*.2,'only once');
});
test('a pilot who stays on it stops the restart, and it then turns and fights',()=>{
  const {a,ship}=thentus();ship.shield=0;
  for(let i=0;i<30*14;i++){if(i%30===0)wound(a,ship);a.step();}
  assert.ok(ship.shield<ship.maxShield*.2,'shield '+ship.shield);
  assert.ok(!(ship.shieldRestartRemaining>0)&&!(ship.habit?.on>0),'it is back in the fight');
});
test('a fight that ends in mid-restart leaves no ship with its guns off',()=>{
  const {a,ship}=thentus();ship.shield=0;
  for(let i=0;i<300&&!(ship.shieldRestartRemaining>0);i++)a.step();
  assert.ok(ship.shieldRestartRemaining>0);
  a.pilot.docked=true;for(let i=0;i<30;i++)a.step();
  assert.ok(!ship.shieldRestartRemaining&&!ship.combatReadout);
});
test('a good frigate runs past a pilot in its face in a straight line, then rests; a green one and a ship ordered at a ward do not',()=>{
  const dash=(tier,spawn)=>{
    const a=arena([{hullId:'hyperion',faction:'earth',tier}],{range:420,...(spawn&&{spawn})}),[ship]=a.ships;let on=0,runs=0,was=false;const ways=new Set();
    if(spawn)ship.missionProvoked={id:a.pilot.id,seconds:60};
    for(let i=0;i<30*12;i++){a.step();const now=ship.habit?.on>0;if(now){on++;ways.add(JSON.stringify(ship.habit.way));if(!was)runs++;}was=now;}
    return {on,runs,ways:ways.size,range:gap(a.pilot,ship)};};
  const good=dash('champion');
  assert.equal(good.runs,1);assert.equal(good.ways,1);assert.ok(good.range>600,'it opened the range: '+good.range);
  assert.equal(dash('green').on,0);
  assert.equal(dash('champion',{attackGroup:'nobody'}).on,0);
});

test('what a crew remembers is plain finite data and survives a save in the middle of it',()=>{
  const make=()=>arena([{hullId:'starfury',faction:'earth',tier:'champion'},{hullId:'thentus',faction:'narn',tier:'champion'}],{runId:'s'});
  const a=make(),b=make();
  const go=(x,n)=>{for(let i=0;i<n;i++)x.step(pilot=>aimAt(pilot,x.ships[0]));};
  for(const x of [a,b]){go(x,60);fire(x,x.ships[0]);x.ships[1].shield=0;go(x,45);}
  for(const ship of b.ships)for(const key of ['evade','pair','habit','strafe'])if(ship[key]){
    assert.deepEqual(JSON.parse(JSON.stringify(ship[key])),ship[key],key);ship[key]=JSON.parse(JSON.stringify(ship[key]));}
  assert.ok(b.ships[0].evade&&b.ships[1].habit);
  go(a,200);go(b,200);
  assert.deepEqual(b.ships.map(s=>[s.x,s.y,s.z]),a.ships.map(s=>[s.x,s.y,s.z]));
});
