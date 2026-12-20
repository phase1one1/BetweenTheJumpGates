// Olympus, Thunderbolt and Shadow fighter in play (docs/plans/ship-wiring-plan.md, step 3): year-gated navy tables, the Earth
// frigate and fighter slots, the Shadow recon escort, and how the new hulls compare with the ones they sit beside.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import traffic from '../../content/systems/npc-traffic.json' with {type:'json'};
import loadouts from '../../content/systems/npc-loadouts.json' with {type:'json'};
import {createRegion} from './regional.mjs';
import {commissionNpcRoutes,fleetFits,fleetWeapons,navyHull,charterRandom,rollFleetContract} from './faction-fleet.mjs';
import {eligibleWeights} from './fleet-roster.mjs';
import {hullPerformance} from './npc-performance.mjs';
import {validateShip} from './ship-invariants.mjs';
import {hullClass} from './formations.mjs';
import {checkNpcTraffic,contentReferences} from './content-validation.mjs';

const rolls=(role,year,n=400,faction='earth')=>{
  const random=charterRandom('wiring|'+role+'|'+year),seen=new Map();
  for(let i=0;i<n;i++){const id=navyHull(faction,role,random,year);seen.set(id,(seen.get(id)??0)+1);}
  return seen;
};
const shotPower=weapon=>weapon.damage/weapon.cooldown;

test('a year-gated table entry joins the roll only from its year; an all-gated table falls back to its first entry',()=>{
  const table={a:70,b:{weight:30,fromYear:2261}};
  assert.deepEqual(Object.keys(eligibleWeights(table,2260)),['a']);
  assert.deepEqual(Object.keys(eligibleWeights(table,2261)),['a','b']);
  assert.deepEqual(Object.keys(eligibleWeights(table,undefined)),['a'],'an unknown year never opens a gated hull');
  assert.deepEqual(Object.keys(eligibleWeights({a:{weight:5,fromYear:3000},b:{weight:5,fromYear:3000}},2260)),['a']);
});

test('EarthForce fighter slots roll Starfuries only before 2261 and some Thunderbolts from 2261',()=>{
  for(const year of [2258,2259,2260])assert.deepEqual([...rolls('fighter',year).keys()],['starfury'],String(year));
  for(const year of [2261,2262]){
    const seen=rolls('fighter',year);
    assert.ok(seen.get('thunderbolt')>0&&seen.get('starfury')>seen.get('thunderbolt'),year+' '+JSON.stringify([...seen]));
  }
  assert.deepEqual([...rolls('fighter',2261,200,'narn').keys()],['frazi'],'other navies are untouched');
});

test('EarthForce frigate slots roll the Artemis and the Olympus in every year, the Artemis more often',()=>{
  for(const year of [2258,2261]){
    const seen=rolls('frigate',year);
    assert.ok(seen.get('olympus')>0&&seen.get('artemis')>seen.get('olympus'),year+' '+JSON.stringify([...seen]));
  }
});

test('real Earth contracts in 2261 contain Thunderbolts and Olympuses, and in 2258 no Thunderbolt',()=>{
  const hullsIn=year=>Array.from({length:300},(_,i)=>rollFleetContract('sol','wiring-'+i,'earth',undefined,0,0,{year}).hulls).flat();
  assert.ok(!hullsIn(2258).includes('thunderbolt'));
  const late=hullsIn(2261);
  assert.ok(late.includes('thunderbolt')&&late.includes('olympus'));
});

test('content validation accepts the object form and rejects a bad year or a gated first entry',()=>{
  const refs=contentReferences();
  assert.deepEqual(checkNpcTraffic(traffic,refs),[]);
  const bad=mutate=>{const copy=structuredClone(traffic);mutate(copy);return checkNpcTraffic(copy,refs);};
  assert.ok(bad(d=>{d.navies.earth.fighter.thunderbolt.fromYear='soon';}).length);
  assert.ok(bad(d=>{d.navies.earth.fighter={thunderbolt:{weight:30,fromYear:2261},starfury:70};}).length);
  assert.ok(bad(d=>{d.navies.earth.fighter.thunderbolt.weight=-1;}).length);
});

test('the Shadow recon scout flies with two Shadow fighters, and every member is a valid ship',()=>{
  const region=createRegion();
  commissionNpcRoutes(region,true,true);
  const wave=[...region.values()].flatMap(world=>world.fleetWaves).find(w=>w.id==='shadow-recon');
  assert.ok(wave);
  assert.deepEqual(wave.members.map(m=>m.hullId).sort(),['shadow-fighter','shadow-fighter','shadow-scout']);
  assert.deepEqual(wave.members.flatMap(m=>validateShip({...m,x:0,y:0,z:0})),[]);
});

test('the Thunderbolt outguns a Starfury and turns slower; the Shadow fighter outclasses a Starfury',()=>{
  const fury=fleetFits.starfury,bolt=fleetFits.thunderbolt,shade=fleetFits['shadow-fighter'];
  const sturdy=fit=>fit.hull+fit.armor+fit.shield;
  assert.ok(shotPower(fleetWeapons[bolt.weapon])>shotPower(fleetWeapons[fury.weapon]));
  assert.ok(sturdy(bolt)>sturdy(fury));
  const perf=id=>hullPerformance(id);
  assert.ok(perf('thunderbolt').yawLimit<perf('starfury').yawLimit);
  assert.ok(perf('thunderbolt').speedLimit<=perf('starfury').speedLimit*1.1);
  assert.ok(sturdy(shade)>sturdy(fury)*1.4);
  assert.ok(perf('shadow-fighter').speedLimit>perf('starfury').speedLimit&&perf('shadow-fighter').yawLimit>perf('starfury').yawLimit);
  assert.ok(fleetWeapons[shade.weapon].range>fleetWeapons[fury.weapon].range);
  assert.ok(shotPower(fleetWeapons[shade.weapon])>=shotPower(fleetWeapons[fury.weapon])*.7);
  assert.equal(hullClass('thunderbolt'),'fighter');
  assert.equal(hullClass('shadow-fighter'),'fighter');
});

test('the Olympus is a corvette between the Artemis and the Hyperion, with guns, missiles and point defence',()=>{
  const art=fleetFits.artemis,oly=fleetFits.olympus,hyp=fleetFits.hyperion,sturdy=fit=>fit.hull+fit.armor+fit.shield;
  assert.ok(sturdy(oly)>sturdy(art)&&sturdy(oly)<sturdy(hyp));
  assert.equal(hullClass('olympus'),'frigate');
  assert.ok(oly.battery.length>=2);
  const groups=loadouts.olympus.map(g=>g.arc);
  assert.ok(groups.includes('pd')&&groups.includes('forward')&&groups.includes('turret'));
  const perf=id=>hullPerformance(id);
  assert.ok(perf('olympus').yawLimit<=perf('artemis').yawLimit&&perf('olympus').yawLimit>=perf('hyperion').yawLimit);
});
