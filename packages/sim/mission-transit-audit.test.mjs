import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {transitAudit,auditTransitOrders} from './mission-transit-audit.mjs';

// Outstanding scripted orders at 40acdfef. Remove entries as content or
// fleet capabilities are corrected. Old saved definitions remain loadable.
const legacy=`
ch3-shadow-dancing vmuster shadow-line shadow-vessel 2 jumpOutAt
ranger-long-watch kell shadow-vessel shadow-vessel 1 arrival
ch4-apotheosis burn pk vorlon-planet-killer 1 arrival jumpOut
ch4-into-the-fire convergence shadow-fleet shadow-vessel 8 arrival jumpOut
ch4-into-the-fire convergence shadow-vanguard shadow-vessel 4 arrival jumpOut
ch4-into-the-fire convergence shadow-fighters shadow-fighter 8 arrival jumpOut
ch4-into-the-fire convergence shadow-strike shadow-fighter 4 arrival jumpOut
ch4-into-the-fire convergence shadow-killer shadow-planet-killer 1 arrival jumpOut
ch4-into-the-fire convergence vorlon-fleet vorlon-transport 8 arrival jumpOut
ch4-into-the-fire convergence vorlon-vanguard vorlon-transport 4 arrival jumpOut
ch4-into-the-fire convergence vorlon-fighters vorlon-fighter 8 arrival jumpOut
ch4-into-the-fire convergence vorlon-strike vorlon-fighter 4 arrival jumpOut
ch4-into-the-fire convergence vorlon-killer vorlon-planet-killer 1 arrival jumpOut
side-proxima blockade juno omega 1 jumpOut
side-proxima blockade loyal-reinforcements starfury 2 jumpOut
ch4-darkness-light line support artemis 1 arrival jumpOut
ch4-darkness-light corps corpsShip hyperion 1 route
ch4-endgame grid apollo omega 1 arrival
ch5-tragedy chase pursuit-carrier hyperion 1 arrival jumpOut
ch5-ragged-edge raid raiders vorchan 3 arrival
ch5-ragged-edge raid dark dark-ship 1 jumpOut withdrawAt
ch5-movements hunt writ vorchan 1 route
ch5-fall approach bombardment gquan 2 jumpOut
ch5-fall approach drazi sun-hawk 2 jumpOut
ch5-fall approach ninth sun-hawk 1 arrival
ch5-fall line dark dark-ship 1 jumpOut withdrawAt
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
  const [first]=auditTransitOrders(missionDefinitions);
  if(first){
    const strict=run(first.missionId,'--strict');
    assert.equal(strict.status,1);
    for(const field of Object.values(first))assert.ok(strict.stdout.includes(field),field);
  }
  assert.equal(run('ch3-severed-dreams','--strict').status,0);
  assert.equal(run('missing').status,2);
});
