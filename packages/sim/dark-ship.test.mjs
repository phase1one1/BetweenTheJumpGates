// Dark ship (chapter 5 visual item C6): a mission-spawn-only medium warship with one cutting beam, and Centauri Prime's moon.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fleetFits,fleetWeapons,navies} from './fleet-roster.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {validateShip} from './ship-invariants.mjs';
import {darkShipMuzzle} from './dark-ship.mjs';
import {systemBodies} from './system-bodies.mjs';
import {landmarkPoint} from './mission-routes.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};

test('the dark ship is a medium warship with one axial beam of its own',()=>{
  const fit=fleetFits['dark-ship'];
  assert.ok(fit,'roster row');
  assert.equal(fit.name,'Dark ship');
  assert.ok(!/drakh/i.test(fit.name+fleetWeapons[fit.weapon].name),'no Drakh in a player-facing string');
  assert.equal(fit.weapon,'darkShipBeam');
  assert.notEqual(fit.weapon,'shadowRay');
  assert.equal(fleetWeapons.darkShipBeam.primitive,'beam');
  assert.ok(fit.hull>fleetFits['shadow-fighter'].hull&&fit.hull<fleetFits.octurion.hull,'medium: between a fighter and a battleship');
  assert.equal(fit.battery.length,1);
  assert.deepEqual(fit.battery[0].offset,[...darkShipMuzzle]);
});

test('the dark ship never joins traffic, navies or shipyards',()=>{
  const text=JSON.stringify([navies,trafficRules]);
  assert.ok(!text.includes('dark-ship'));
  assert.ok(!JSON.stringify(Object.values(navies)).includes('dark-ship'));
});

test('a dark ship passes the ship invariants and has its own collision boxes',()=>{
  const fit=fleetFits['dark-ship'];
  const ship={id:'d1',kind:'raider',hullId:'dark-ship',x:0,y:0,z:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,
    shield:fit.shield,maxShield:fit.shield};
  assert.deepEqual(validateShip(ship),[]);
  assert.ok(shipBoxes({kind:'raider',hullId:'dark-ship'})!==shipBoxes({kind:'raider',hullId:'unknown-hull'}));
  assert.ok(shipBoxes({kind:'raider',hullId:'dark-ship'}).length>10);
});

test('Centauri Prime has a moon the 5.4 battle can hide behind',()=>{
  const moon=systemBodies('centauri_prime').find(body=>body.id==='centauri_prime-moon');
  assert.ok(moon&&moon.kind==='moon');
  assert.ok(moon.radius>=700&&moon.radius<=1000);
  const point=landmarkPoint('centauri_prime','centauri_prime-moon',{});
  assert.ok(point.every(Number.isFinite));
});
