import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY,cityLevel} from './city-level.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';

const R=planetBody.radius,size=600;
test('a town is drawn whole over its roofs, simply from orbit, and not at all from the other side of the planet',()=>{
  assert.equal(cityLevel('near',[0,120,0],size),'near');assert.equal(cityLevel('near',[size,90,0],size),'near');
  assert.equal(cityLevel('near',[0,CITY.far+size+50,0],size),'far');
  assert.equal(cityLevel('far',[0,-2*R-900,0],size),'hidden');assert.equal(cityLevel('near',[R+400,-R,0],size),'hidden');
});
test('a town at the planet’s edge is still drawn, and no level flickers at its border',()=>{
  // From far out, a quarter turn round the planet: the towers stand on the rim.
  assert.equal(cityLevel('far',[40000,-R,0],size),'far');
  const at=[0,(CITY.far+CITY.near)/2+size,0];assert.equal(cityLevel('near',at,size),'near');assert.equal(cityLevel('far',at,size),'far');
});
