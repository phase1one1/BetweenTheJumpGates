// How a fleet battle ends (fleet-withdraw.mjs): one side leaves, the other holds the field. Real battles, met by a pilot who watches.
import assert from 'node:assert/strict';
import test from 'node:test';
import {afloat,clashWaves,flyToEnd,raid,routeBattle,watchEnding} from './battle-endings-support.mjs';
import {gateGuard} from './fleet-withdraw.mjs';
import {createWorld,tick} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {inProtectedSpace} from './navy-carriers.mjs';
import {opensJumpPoint} from './mission-transit.mjs';

const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const leaving=ship=>!!(ship.withdrawal||ship.retreating);
const warships=wave=>wave.members.filter(ship=>afloat(ship)&&ship.kind!=='freighter');

// Which side leaves and how, watched until the battle is closed.
function ending(battle,{seconds=200}={}){
  const {world}=battle;
  assert.ok(battle,'the battle is on');
  flyToEnd(battle);
  const waves=clashWaves(world),clash=world.clash;
  const seen={points:new Map(),queued:new Set(),shots:0,early:0,answered:new Set(),waves,status:new Set()};
  let loser;
  const result=watchEnding(battle,{seconds,each:()=>{
    const exiting=waves.filter(wave=>wave.exit&&warships(wave).length);
    if(!loser&&exiting.length)loser=exiting[0];
    const holder=waves.find(wave=>wave!==loser);
    if(loser&&warships(loser).length&&holder.exit&&!holder.retired)seen.early++;
    for(const wave of waves)for(const ship of wave.members){
      if(ship.missionVortex?.kind==='depart')seen.points.set(ship.id,ship.missionVortex.shared?.id??ship.id);
      if(ship.withdrawal==='approach'||ship.withdrawal==='transit')seen.queued.add(ship.id);
      if(ship.coversRetreat&&afloat(ship)&&world.shots.some(shot=>shot.ownerId===ship.id))seen.answered.add(ship.id);
    }
    for(const row of trafficSnapshot(world))if(waves.some(wave=>wave.members.some(ship=>ship.id===row.id))&&row.status)seen.status.add(row.status);
  }});
  return {...seen,...result,loser,holder:waves.find(wave=>wave!==loser),clash,world};
}

test('a resistance raid hits, runs and jumps from where it is; the occupiers hold the field',()=>{
  const battle=raid(1),end=ending(battle);
  assert.equal(end.loser.faction,'narn');
  const flagship=end.loser.members.find(ship=>ship.hullId==='gquan');
  assert.ok(end.points.has(flagship.id),'the G’Quan opens its own jump point');
  for(const ship of end.loser.members)if(ship.departed)assert.equal(end.points.get(ship.id),flagship.id,ship.name+' goes through her point');
  assert.ok(end.loser.members.filter(ship=>ship.departed).length>=3,'the wing goes with her');
  assert.equal(end.queued.size,0,'nobody queues at the gate');
  assert.equal(end.early,0,'the Centauri do not leave with them');
  assert.ok(end.idle<=5,'seconds with enemies idling side by side: '+end.idle);
  assert.ok(end.still<=5,'longest time a ship lay still in reach of an enemy: '+end.still);
});

test('the losing fleet of an open war breaks off and jumps, its fighters with it, and the winner stays until it is gone',()=>{
  for(const [name,battle] of [['war',routeBattle(2)],['warships',routeBattle(2,{year:2258,previous:'border-reprisal'})]]){
    const end=ending(battle);
    assert.notEqual(end.loser.faction,end.clash.winner,name);
    assert.equal(end.early,0,name+': the winner holds the field while the loser is here');
    assert.equal(end.together,0,name+': the two sides never leave side by side');
    assert.ok(end.idle<=5,name+': idle seconds '+end.idle);
    const gone=end.loser.members.filter(ship=>ship.departed);
    assert.ok(gone.some(ship=>opensJumpPoint(ship.hullId)&&end.points.has(ship.id)),name+': a warship opens a point');
    assert.ok(gone.every(ship=>end.points.has(ship.id)),name+': nobody of its fleet needs the gate');
    assert.ok(end.cleared<200,name+': the battle is closed after '+end.cleared+' s');
    assert.ok(end.status.has('Holding the field'),name+': '+[...end.status]);
    assert.ok([...end.status].some(text=>/^Breaking off/.test(text)),name+': '+[...end.status]);
  }
});

test('a raider without a jump drive does not go to the gate while enemy warships are there',()=>{
  const battle=raid(4,false),{world}=battle;
  flyToEnd(battle);
  const [dagkar]=clashWaves(world).find(wave=>wave.faction==='narn').members;
  let waited=0,nearest=Infinity;
  watchEnding(battle,{seconds:130,each:()=>{
    if(!afloat(dagkar)||dagkar.withdrawal!=='run')return;
    waited+=.1;
    const enemies=world.fleetWaves.filter(wave=>wave.faction==='centauri').flatMap(wave=>wave.members).filter(afloat);
    if(enemies.some(ship=>range(ship,world.gate)<gateGuard))nearest=Math.min(nearest,Math.hypot(dagkar.vx,dagkar.vy,dagkar.vz));
  }});
  assert.ok(waited>10,'it stays away: '+waited);
  assert.ok(nearest>5,'and keeps moving: '+nearest);
  assert.ok(dagkar.departed||!afloat(dagkar),'in the end it is gone');
});

test('until it is gone, a leaving ship is an enemy: the pursuer fires, and it answers',()=>{
  const battle=routeBattle(2),{world}=battle;
  flyToEnd(battle);
  for(let i=0;i<200&&!clashWaves(world).some(wave=>wave.exit);i++)tick(world,.1);
  const loser=clashWaves(world).find(wave=>wave.exit),holder=clashWaves(world).find(wave=>wave!==loser);
  const runner=warships(loser).find(ship=>opensJumpPoint(ship.hullId)),hunter=warships(holder)[0];
  assert.ok(runner&&hunter);
  Object.assign(hunter,{x:runner.x+900,y:runner.y,z:runner.z,aggressor:null});
  assert.ok(!inProtectedSpace(world,runner)&&!inProtectedSpace(world,hunter),'in open space');
  tick(world,1/30);
  assert.equal(hunter.npcTarget,runner.id,'the pursuer keeps it as a target');
  assert.equal(runner.npcTarget,hunter.id,'and it covers its retreat');
  let fired=false;
  for(let i=0;i<300&&afloat(runner)&&!runner.missionVortex;i++){tick(world,1/30);fired||=world.shots.some(shot=>shot.ownerId===runner.id)||world.impacts.some(hit=>hit.ownerId===runner.id);}
  assert.ok(fired,'it fires back');
  // Inside gate protection both hold their fire, as everybody does.
  const site=world.sites.find(row=>row.kind==='gate');
  if(afloat(runner)&&!runner.missionVortex){
    Object.assign(runner,{x:site.x,y:site.y,z:site.z});tick(world,1/30);
    assert.notEqual(hunter.npcTarget,runner.id);assert.equal(runner.npcTarget,null);
  }
});

const reload=world=>Object.assign(createWorld(world.systemId),JSON.parse(JSON.stringify({fleetWaves:world.fleetWaves,clash:world.clash,
  campaignYear:world.campaignYear,belligerents:world.belligerents,warLevel:world.warLevel,campaignSeed:world.campaignSeed})),{pilots:world.pilots,clock:world.clock});

test('a saved battle ending loads in the old state, both sides on their way to the gate, and in the new one',()=>{
  for(const old of [true,false]){
    const battle=routeBattle(2),{world}=battle;
    flyToEnd(battle);
    if(old){
      // What a save made before the field was held looks like.
      for(const wave of clashWaves(world)){delete wave.exit;for(const ship of warships(wave)){delete ship.withdrawal;delete ship.coversRetreat;ship.retreating=true;}}
      delete world.clash.field;
      Object.assign(world.clash,{endedAt:world.clash.elapsed-20,winner:world.clash.winner??world.clash.sides[1]});
    }else for(let i=0;i<150&&!world.clash.field;i++)tick(world,.1);
    const next=reload(world);
    tick(next,.1);
    const waves=clashWaves(next),holder=waves.find(wave=>!wave.exit);
    assert.equal(waves.filter(wave=>wave.exit).length,1,'one side leaves, old state: '+old);
    assert.ok(warships(holder).length&&warships(holder).every(ship=>!leaving(ship)||ship.brokeOff),'the other holds');
    const count=next.clash.count;
    for(let i=0;i<2600&&next.clash.count===count;i++)tick(next,.1);
    assert.equal(next.clash.count,count+1,'and the battle is closed');
    assert.ok(!/null/.test(JSON.stringify(next.fleetWaves.map(wave=>wave.exit?.age??0))),'finite numbers only');
  }
});

test('a fleet that cannot get away does not keep the next battle waiting',()=>{
  const battle=routeBattle(2),{world}=battle;
  flyToEnd(battle);
  const count=world.clash.count,stuck=clashWaves(world).map(wave=>warships(wave)[0]);
  let t=0;
  for(;t<260&&world.clash.count===count;t+=.1){
    tick(world,.1);
    // Something always gets in the way of its jump.
    for(const ship of stuck)if(afloat(ship)){delete ship.missionVortex;delete ship.missionDeparted;}
  }
  assert.ok(t<200,'closed after '+t+' s');
  assert.ok(world.fleetWaves.every(wave=>wave.clashId===undefined));
});
