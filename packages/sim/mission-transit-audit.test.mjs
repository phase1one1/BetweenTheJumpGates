import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {transitAudit,auditTransitOrders} from './mission-transit-audit.mjs';

// Outstanding scripted orders at 40acdfef. Remove entries as content or
// fleet capabilities are corrected. Old saved definitions remain loadable.
// ch5-no-answer: And All My Dreams, Torn Asunder shows this very convoy jump in from hyperspace in front of the Drazi, warships and transports together.
// 5.5's rows (2026-12-25) come from its approved plan: the fleets that bombard Centauri Prime open jump points, as they do in 5.6: Narn heavy cruisers
// open their own in the series, and the Drazi go through with them. The two events are one arrival at two times.
// 3.1's Churchill (an Omega) and 5.6's Captain Vorro (an Octurion) come out of their own jump points: capital ships have jump engines. Vorro's two Vorchans come home with him.
// 4.1's Vorlon fighters come out of the jump points that the Vorlon fleet opens for them, as they do in 4.2.
// side-quiet-road's Minbari warship opens her own point where there is no gate: that is the scene, from its approved script.
const legacy=`
side-quiet-road door minbari torotha 1 arrival
ch3-severed-dreams secede churchill omega 1 arrival
ch5-fall standoff vorro octurion 1 arrival
ch5-fall standoff home2 vorchan 1 arrival
ch5-fall standoff home3 vorchan 1 arrival
ch5-fall standoff home4 octurion 1 arrival
ranger-long-watch opens shadow-vessel shadow-vessel 1 arrival
ranger-quiet-cargo hour black-ship shadow-vessel 1 arrival
ch4-apotheosis eclipse pk vorlon-planet-killer 1 arrival jumpOut
ch4-apotheosis eclipse raid-b vorlon-fighter 2 arrival
ch4-apotheosis eclipse raid-a vorlon-fighter 2 arrival
ch4-apotheosis eclipse vorlon-wing vorlon-fighter 2 arrival
ch4-apotheosis eclipse duel-vorlon vorlon-fighter 1 arrival
ch4-into-the-fire convergence shadow-fleet shadow-vessel 8 arrival jumpOut
ch4-into-the-fire convergence shadow-vanguard shadow-vessel 4 arrival jumpOut
ch4-into-the-fire convergence shadow-fighters shadow-fighter 8 arrival jumpOut
ch4-into-the-fire convergence shadow-strike shadow-fighter 4 arrival jumpOut
ch4-into-the-fire convergence shadow-lead shadow-fighter 1 arrival jumpOut
ch4-into-the-fire convergence shadow-killer shadow-planet-killer 1 arrival jumpOut
ch4-into-the-fire convergence vorlon-fleet vorlon-transport 8 arrival jumpOut
ch4-into-the-fire convergence vorlon-vanguard vorlon-transport 4 arrival jumpOut
ch4-into-the-fire convergence vorlon-fighters vorlon-fighter 8 arrival jumpOut
ch4-into-the-fire convergence vorlon-strike vorlon-fighter 4 arrival jumpOut
ch4-into-the-fire convergence vorlon-lead vorlon-fighter 1 arrival jumpOut
ch4-into-the-fire convergence vorlon-killer vorlon-planet-killer 1 arrival jumpOut
side-proxima blockade juno omega 1 jumpOut
side-proxima blockade loyal-reinforcements starfury 2 jumpOut
ch4-darkness-light line support artemis 1 arrival jumpOut
ch4-darkness-light corps corpsShip hyperion 1 route
ch4-endgame grid apollo omega 1 arrival
ch5-tragedy chase pursuit-carrier hyperion 1 arrival jumpOut
ch5-ragged-edge raid raiders vorchan 1 arrival
ch5-ragged-edge raid raiders vorchan 1 arrival
ch5-ragged-edge raid raiders vorchan 1 arrival
ch5-ragged-edge raid dark dark-ship 1 jumpOut withdrawAt
ch5-no-answer between valerian vorchan 1 arrival
ch5-no-answer between cassian vorchan 1 arrival
ch5-no-answer between first cargo 1 arrival
ch5-no-answer between second cargo 1 arrival
ch5-no-answer between third cargo 1 arrival
ch5-movements lift narn-1 gquan 1 arrival
ch5-movements lift narn-2 gquan 1 arrival
ch5-movements lift narn-3 gquan 1 arrival
ch5-movements lift narn-4 gquan 1 arrival
ch5-movements lift drazi-1 sun-hawk 2 arrival
ch5-movements lift drazi-2 sun-hawk 2 arrival
ch5-movements lift fighters-1 sun-hawk 3 arrival
ch5-movements lift fighters-2 sun-hawk 3 arrival
ch5-movements lift narn-1 gquan 1 arrival
ch5-movements lift narn-2 gquan 1 arrival
ch5-movements lift narn-3 gquan 1 arrival
ch5-movements lift narn-4 gquan 1 arrival
ch5-movements lift drazi-1 sun-hawk 2 arrival
ch5-movements lift drazi-2 sun-hawk 2 arrival
ch5-movements lift fighters-1 sun-hawk 3 arrival
ch5-movements lift fighters-2 sun-hawk 3 arrival
ch5-fall approach bombardment gquan 2 jumpOut
ch5-fall approach drazi sun-hawk 2 jumpOut
ch5-fall approach ninth sun-hawk 1 arrival
ch5-fall line dark dark-ship 1 jumpOut withdrawAt
ch5-fall sender dark dark-ship 1 jumpOut withdrawAt
`.trim().split('\n');

test('new authored jump orders require a confirmed drive or a gate',()=>{
  const remaining=legacy.map(line=>line.split(' '));
  for(const {mission,node,group,hull,count,orders} of transitAudit(missionDefinitions)){
    const index=remaining.findIndex(([m,n,g,h,max,...allowed])=>
      m===mission&&n===node&&g===group&&h===hull&&count<=Number(max)&&orders.every(order=>allowed.includes(order)));
    assert.ok(index>=0,[mission,node,group,hull,...orders,'use automatic transit or verify the hull capability'].join(' '));
    remaining.splice(index,1);
  }
});

test('order reports identify the authoring site and collapse repeated variants only within the same order',()=>{
  const spawn={type:'spawn',group:'wing',ships:[{hullId:'starfury'},{hullId:'white-star'}]};
  const depart={type:'jumpOut',group:'wing'};
  const definition={id:'sample',nodes:{
    a:{choices:[{id:'launch',effects:[spawn]}]},
    b:{branches:[{effects:[{...spawn,ships:[{hullId:'starfury',count:3},{hullId:'omega'}]}]}]},
    c:{events:[{id:'recall',effects:[depart,depart]}]},
    d:{enter:[{type:'transit',group:'wing',route:{jumpOut:true}}]}
  }};
  const rows=auditTransitOrders([definition]);
  assert.deepEqual(rows.map(r=>[r.nodeId,r.path,r.hullId,r.reason]),[
    ['c','events[recall].effects[0]','starfury','jumpOut'],
    ['c','events[recall].effects[0]','omega','jumpOut'],
    ['c','events[recall].effects[1]','starfury','jumpOut'],
    ['c','events[recall].effects[1]','omega','jumpOut'],
    ['d','enter[0]','starfury','transit.route.jumpOut'],
    ['d','enter[0]','omega','transit.route.jumpOut']
  ]);
  assert.ok(rows.every(r=>r.group==='wing'&&r.missionId===definition.id));
  definition.retired=true;
  assert.deepEqual(auditTransitOrders([definition]),[]);
  assert.deepEqual(auditTransitOrders([definition],{includeRetired:true}),rows);
});

test('explicit orders are independent, thresholds apply to their own hulls and automatic or gate transit stays clear',()=>{
  const ships=[{hullId:'starfury',withdrawAt:.2},{hullId:'omega',jumpOutAt:.4},{hullId:'white-star'}];
  const spawn={type:'spawn',group:'attack',ships,arrival:'vortex',route:{jumpOut:true}};
  const safe=['auto','gate'].map(arrival=>({type:'spawn',group:arrival,arrival,ships:[{hullId:'starfury'}]}));
  const rows=auditTransitOrders([{id:'sample',nodes:{start:{enter:[spawn,...safe]}}}]);
  assert.deepEqual(rows.map(r=>[r.hullId,r.reason]),[
    ['starfury','arrival=vortex'],['starfury','route.jumpOut'],['starfury','withdrawAt'],
    ['omega','arrival=vortex'],['omega','route.jumpOut'],['omega','jumpOutAt']
  ]);
});

test('the CLI filters real missions, supports strict mode and rejects unknown mission filters',()=>{
  const script=fileURLToPath(new URL('../../tools/reports/mission-transit-audit.mjs',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[script,'--missions',...args],{encoding:'utf8'});
  const result=run('side-proxima,ch3-severed-dreams');
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/Missions scanned 2 /);
  assert.doesNotMatch(result.stdout,/ch4-endgame/);
  // Keep passing as the existing backlog shrinks to zero.
  const orders=auditTransitOrders(missionDefinitions),[first]=orders;
  if(first){
    const strict=run(first.missionId,'--strict');
    assert.equal(strict.status,1);
    for(const field of Object.values(first))assert.ok(strict.stdout.includes(field),field);
  }
  assert.equal(run(missionDefinitions.find(row=>!orders.some(order=>order.missionId===row.id)).id,'--strict').status,0);
  assert.equal(run('missing').status,2);
});
