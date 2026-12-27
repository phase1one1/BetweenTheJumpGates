// What the late campaign (4.2 to 4.5 and 5.3) says and shows holds while it says it: the ships a step names are there, a line comes from a ship
// that still exists, a story line is heard, and nobody resists on an empty ship. Real definitions, started at the step in question.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rig5,real} from './chapter5-fixture.mjs';
import {ships} from './fleet-battle-fixture.mjs';
import {locate} from './regional.mjs';
import {missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {boardingChance,boardingFields} from './boarding.mjs';
import {defenseResult} from './mission-defense.mjs';

// The real mission from one of its steps, with the ships that earlier steps would have left there. Steps nobody can reach any more are dropped.
function startAt(id,start,{before=[],patch,...rest}){
  const def=structuredClone(real(id));def.requirements={};def.start=start;delete def.policyVersion;delete def.rewards.pool;delete def.rewards.poolFrom;delete def.rewards.gearWhen;delete def.rewards.namedGear;
  def.contact={...def.contact,systemId:'epsilon',portId:'station'};delete def.offer;
  const node=def.nodes[start];node.enter=[...before.flatMap(name=>def.nodes[name].enter),...(node.enter??[])];delete node.enterOnArrival;if(node.clockFrom==='arrival')delete node.clockFrom;
  patch?.(def);
  const seen=new Set(),walk=name=>{if(!def.nodes[name]||seen.has(name))return;seen.add(name);const n=def.nodes[name];
    for(const next of [n.onSuccess,n.onFailure,n.onDisabled,...[...(n.choices??[]),...(n.branches??[]),...(n.failureBranches??[])].map(row=>row.next)])walk(next);};
  walk(start);for(const name of Object.keys(def.nodes))if(!seen.has(name))delete def.nodes[name];
  const r=rig5(1,def,rest);r.heard=new Map();
  r.fly=(seconds,each=()=>{})=>{for(let i=0;i<seconds*30;i++){each(i/30);r.driver.step([[r.p,{}]]);
    if(locate(r.region,r.p.id))for(const hail of missionHailsFor(r.region,r.p)){const key=hail.id.slice(r.run.id.length+1);r.heard.set(key,{...hail,at:r.heard.get(key)?.at??r.driver.seconds,ended:r.heard.get(key)?.ended??(hail.expiresAt?undefined:r.driver.seconds)});}}};
  r.group=name=>ships(r.region,r.run,name);r.up=name=>r.group(name).filter(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0);
  r.view=()=>missionSystemView(r.region,r.p,[r.def]).active;
  r.kill=name=>{for(const ship of r.group(name))Object.assign(ship,{hull:0,destroyed:true});};
  return r;
}
const node=(id,name)=>real(id).nodes[name];

test('4.4: the withdrawal has two fighters of its own, also when the old pair is down, and the ships leave once they are',()=>{
  const r=startAt('ch4-darkness-light','withdraw',{before:['line','cover'],systemId:'sol',at:node('ch4-darkness-light','leg').objective.position,
    patch:def=>{def.nodes.withdraw.battle.enemies=def.nodes.withdraw.battle.enemies.filter(name=>name!=='wing2');
      for(const effect of def.nodes.wreck.enter)if(effect.groups)effect.groups=effect.groups.filter(name=>name!=='wing2');}});
  r.kill('wing3');r.kill('wing');
  assert.equal(r.run.node,'withdraw');assert.equal(r.up('wing4').length,2);
  r.fly(8);assert.equal(r.run.node,'withdraw','not over before it starts');
  assert.ok(r.up('wing4').length,'there is still somebody to stop: '+r.up('wing4').length);
  assert.ok(r.up('wing4').every(ship=>r.group('flagship').some(ward=>ward.id===ship.npcTarget)||ship.aggressor),'and they are after the flagship');
  r.kill('wing4');r.fly(8);assert.equal(r.run.node,'wreck');
  const asked=[...r.heard.keys()].find(key=>key.endsWith('clear-the-lane'));
  assert.ok(asked,'Marcus asked for help');assert.ok(missionHailsFor(r.region,r.p).every(hail=>!hail.id.endsWith('clear-the-lane')||hail.expiresAt===0),'and no longer asks once he has jumped');
});

test('4.3: Heracles fights where she stands, so her launchers and her surrender stay in reach of the rear screen',()=>{
  const r=startAt('side-proxima','blockade',{systemId:'proxima',at:node('side-proxima','blockade').objective.position});
  const [heracles]=r.group('heracles'),from={x:heracles.x,y:heracles.y,z:heracles.z};
  r.fly(100);assert.ok(Math.hypot(heracles.x-from.x,heracles.y-from.y,heracles.z-from.z)<400,'she held her post');
  for(const star of [...r.group('whitestars'),...r.group('whitestars-flank')]){
    assert.ok(Math.hypot(star.x-from.x,star.y-from.y,star.z-from.z)<6000,star.id+' fights near her');
    assert.notEqual(star.missionRole,'protect','a ship nothing can hurt asks for no protection');
  }
  assert.ok(r.group('nemesis')[0].missionCeased,'Nemesis has surrendered');
});

test('4.3: Alpha 7 leaves a fighter he has worn down to the pilot, says so and keeps flying round him; the cutter calls before her time is short',()=>{
  const r=startAt('side-proxima','blockade',{systemId:'proxima',at:node('side-proxima','blockade').objective.position});
  let slowest=Infinity;const places=[];
  r.fly(125,at=>{for(const ship of r.up('loyal'))Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.3});
    const [alpha]=r.group('alpha');if(alpha&&at>70&&at%1<1/60){slowest=Math.min(slowest,alpha.speed??0);places.push([alpha.x,alpha.y,alpha.z]);}});
  assert.equal(r.up('loyal').length,2,'he does not finish them');
  assert.ok(places.some(p=>Math.hypot(...p.map((v,i)=>v-places[0][i]))>150)&&slowest>5,'and he never parks: '+slowest);
  const heard=part=>[...r.heard.values()].find(hail=>hail.text.includes(part));
  assert.ok(heard('he’s yours, Civilian')&&heard('Tell me when it’s safe'),JSON.stringify([...r.heard.keys()]));
});

test('a defence counts its threats only where they are: not before they launch, and not for a pilot who has left',()=>{
  const item=node('side-proxima','blockade').objective,run={elapsed:0,groups:{loyal:{ids:[]}},defenseDamage:{}};
  const early=defenseResult(run,item,[{x:0,y:0,z:0,hull:1}],[]);assert.equal(early.showProgressOnHud,undefined);assert.doesNotMatch(early.progress,/0 \/ 0/);
  run.groups.loyal.ids=['a','b'];
  assert.equal(defenseResult(run,item,[],[]).showProgressOnHud,undefined,'nobody of the wing is in the system');
  assert.equal(defenseResult(run,item,[{x:0,y:0,z:0,hull:1}],[]).showProgressOnHud,true);
});

test('4.5: a radio scene that plays by itself says what its people say, so Sheridan’s last line is heard on the way home',()=>{
  const r=startAt('ch4-endgame','closing',{before:['grid'],systemId:'sol',at:node('ch4-endgame','earth').objective.position});
  r.fly(50);assert.equal(r.run.node,'weeks');
  assert.ok([...r.heard.values()].some(hail=>hail.text.startsWith('We did it. Clark is gone')),JSON.stringify([...r.heard.keys()]));
});

test('4.2: the fleet waits at the rendezvous, and White Star 2 fires on the leaders without doing the pilot’s job',()=>{
  const lift=node('ch4-into-the-fire','lift').objective.position;
  const early=startAt('ch4-into-the-fire','lift',{systemId:'coriana',at:[lift[0],lift[1]+4000,lift[2]]});
  early.fly(1);assert.equal(early.run.node,'lift');
  for(const name of ['white-two','fleet','narn'])assert.ok(early.up(name).every(ship=>Math.hypot(ship.x-lift[0],ship.y-lift[1],ship.z-lift[2])<3500)&&early.up(name).length,name+' is there to be found');
  const r=startAt('ch4-into-the-fire','screen',{before:['lift','convergence'],systemId:'coriana',at:[lift[0],lift[1]+4000,lift[2]]});
  const leaders=['shadow-lead','vorlon-lead'];
  let still=0,longest=0;const health=ship=>ship.hull+ship.armor+ship.shield;
  const full=leaders.map(name=>health(r.group(name)[0]));
  r.fly(120,()=>{still=r.group('white-two')[0].npcTarget?0:still+1/30;longest=Math.max(longest,still);});
  assert.ok(longest<20,'she never stands idle for long: '+longest.toFixed(1)+' s');
  assert.deepEqual(leaders.map(name=>health(r.group(name)[0])),full,'the leaders are the pilots’ to stop');
});

test('a ship’s line ends with the ship: the Drazi and the Minbari are not heard after they are gone',()=>{
  const r=startAt('ch4-into-the-fire','challenge',{before:['lift','convergence'],systemId:'coriana',at:node('ch4-into-the-fire','lift').objective.position});
  r.fly(24);assert.ok(r.up('drazi').length);r.fly(2);
  const call=()=>missionHailsFor(r.region,r.p).find(hail=>hail.id.endsWith('drazi-volunteer'));
  assert.equal(call().speaker,'Drazi Sun-Hawk, fleet channel','the channel stays in the name');assert.ok(call().expiresAt>0);
  for(const ship of r.group('drazi'))ship.missionDeparted=true;assert.ok(call().expiresAt>0,'a ship that has jumped may still be heard');
  r.kill('drazi');assert.equal(call().expiresAt,0);
  assert.ok(missionHailsFor(r.region,r.p).some(hail=>hail.expiresAt>0),'the others go on talking');
});

test('5.3: nobody holds the hatch of a ship with nobody in it, and Marrow Point’s crew has surrendered; other ships still resist',()=>{
  const r=startAt('ch5-ragged-edge','raid',{before:['convoy'],systemId:'zagros',at:node('ch5-ragged-edge','convoy').objective.position});
  const [raider]=r.group('raiders');assert.equal(boardingChance(raider,r.p),1);
  assert.equal(boardingFields(raider,0,r.world).unopposed,true,'the screen knows it too');
  assert.ok(boardingChance({...raider,unopposed:undefined},r.p)<1);
  assert.equal(node('side-proxima','frigate').enter.find(effect=>effect.group==='stray').unopposed,true);
});
