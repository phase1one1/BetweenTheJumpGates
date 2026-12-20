// Determinism of the simulation (code review ENG-6): same seed and inputs, same war; different seed, different war.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,tick} from './flight.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {createSeededRandom,seedSimRandom,simNow,simRandom} from './sim-random.mjs';

function busyWar(seed,ticks=300){
  const world=createWorld('kar_desh_belt');stampWorldWar(world,2259,{},false);
  seedSimRandom(world,seed);
  addPilot(world,'watcher','watcher','aurora-standard');world.pilots.get('watcher').legalId='seat:watcher';
  // A sturdy watcher cruising in the patrol area: the raider, frontier and fleet rolls all happen on the world's own stream.
  Object.assign(world.pilots.get('watcher'),{x:0,y:0,z:3800,docked:false,portId:undefined,hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  world.pilots.get('watcher').account.crates=5;// a modest hold: each raider roll succeeds about one time in three, so the seed decides which rolls hit
  const digest=[];
  for(let i=0;i<ticks;i++){
    world.pilots.get('watcher').speed=200;
    tick(world,.5);
    if(i%30===29)digest.push([...world.traffic,...(world.raiders??[]),...(world.fleetWaves??[]).flatMap(wave=>wave.members??[])].map(s=>[s.id,Math.round(s.x),Math.round(s.z),Math.round(s.hull)].join(':')).join('|')+'#'+(world.fleetWaves?.length??0));
  }
  return digest;
}

test('a busy war system is identical for the same seed and differs for another seed (300 ticks, kar_desh_belt 2259)',()=>{
  const a=busyWar(11),b=busyWar(11);
  assert.ok(a.some(line=>line.length>80),'the system really is populated');
  assert.deepEqual(a,b);
  const others=[12,13,14,15,16,17].map(seed=>JSON.stringify(busyWar(seed)));
  assert.ok(others.some(other=>other!==JSON.stringify(a)),'other seeds change the war');
});

test('the world generator is uniform in [0,1), repeatable, and independent per system',()=>{
  const next=createSeededRandom(5,'epsilon'),again=createSeededRandom(5,'epsilon'),other=createSeededRandom(5,'narn');
  let sum=0,same=true,differs=false;
  for(let i=0;i<20000;i++){const v=next();assert.ok(v>=0&&v<1);sum+=v;if(again()!==v)same=false;if(other()!==v)differs=true;}
  assert.ok(same&&differs);
  assert.ok(Math.abs(sum/20000-.5)<.01,'mean '+sum/20000);
});

test('seedSimRandom seeds every world of a region; the generator is not stored on the world',()=>{
  const region=createRegion(),world=region.get('epsilon');
  seedSimRandom(region,3);
  const first=[simRandom(world)(),simRandom(world)()];
  seedSimRandom(region,3);
  assert.deepEqual([simRandom(world)(),simRandom(world)()],first);
  assert.equal('rng' in world,false);
  assert.doesNotThrow(()=>structuredClone({id:world.systemId}));
  // A region still ticks after seeding.
  assert.doesNotThrow(()=>tickRegion(region,.5));
});

test('simNow uses an injected clock function and ignores the numeric tick clock',()=>{
  assert.equal(simNow({clock:()=>1234}),1234);
  const before=Date.now(),value=simNow({clock:77}),after=Date.now();
  assert.ok(value>=before&&value<=after);
  assert.ok(simNow(undefined)>0);
});
