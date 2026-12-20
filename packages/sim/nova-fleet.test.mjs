import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {capitalScale,hullSpatialScale,isCapitalHull} from './capital-hulls.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {novaGunMounts,novaLaunchMounts,novaLength} from './nova-layout.mjs';
import {npcDrive} from './npc-energy.mjs';
import {hullClass} from './formations.mjs';
import {shipThreat} from './combat-rank-scaling.mjs';
import traffic from '../../content/systems/npc-traffic.json' with {type:'json'};
import loadouts from '../../content/systems/npc-loadouts.json' with {type:'json'};

const salvoDps=fit=>fit.salvoSize*fleetWeapons[fit.weapon].damage/fleetWeapons[fit.weapon].cooldown;

test('the Nova is a capital gun platform: more guns than the Omega, each lighter and shorter-ranged, and less capable overall',()=>{
  const nova=fleetFits.nova,omega=fleetFits.omega;
  assert.ok(isCapitalHull('nova')&&hullClass('nova')==='capital');
  assert.equal(nova.battery.length,novaGunMounts.length);
  assert.ok(nova.battery.length>omega.battery.length*2);
  const gun=fleetWeapons[nova.weapon],beam=fleetWeapons[omega.weapon];
  assert.notEqual(nova.weapon,omega.weapon);
  assert.equal(gun.primitive,'projectile');
  assert.ok(gun.damage<beam.damage&&gun.range<beam.range&&gun.energyCost>0);
  assert.ok(nova.salvoSize>omega.salvoSize);
  assert.ok(salvoDps(nova)<salvoDps(omega));
  assert.ok(nova.hull<=omega.hull&&nova.armor<=omega.armor&&nova.shield<=omega.shield);
  assert.ok(shipThreat('nova')<shipThreat('omega'));
  assert.equal(nova.secondaryRack,undefined,'no main beam and no missile rack');
  assert.deepEqual(nova.fighterComplement.launchMounts.map(m=>m.id),novaLaunchMounts.map(m=>m.id));
  assert.equal(nova.fighterComplement.hullId,'starfury');
  assert.deepEqual(npcDrive('nova'),npcDrive('omega'),'capital reactor like the Omega');
});

test('the Nova flies at the Omega scale with no duplicate design-unit conversion',()=>{
  assert.equal(capitalScale('nova'),1);
  const length=boxes=>Math.max(...boxes.map(b=>b.z+b.hz))-Math.min(...boxes.map(b=>b.z-b.hz));
  const boxesOf=id=>shipBoxes({hullId:id,boardable:true});
  const nl=length(boxesOf('nova')),ol=length(boxesOf('omega'));
  assert.ok(Math.abs(nl-ol)/ol<.2,`Nova ${nl} m against Omega ${ol} m`);
  const expected=novaLength*hullSpatialScale('nova');
  assert.ok(nl>expected*.9&&nl<expected*1.3);
  for(const mount of fleetFits.nova.battery)assert.ok(Math.abs(mount.offset[0])<60&&Math.abs(mount.offset[2])<expected);
});

test('Earth navy capital slots roll the Omega and the Nova, and the Nova has a loadout',()=>{
  assert.deepEqual(traffic.navies.earth.capital,{omega:60,nova:40});
  assert.ok(Object.hasOwn(loadouts,'nova'));
  assert.ok(loadouts.nova.some(group=>group.arc==='pd'));
});
