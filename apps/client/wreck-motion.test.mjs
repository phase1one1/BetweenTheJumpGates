import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shipBlastProfile} from '../../packages/sim/ship-blast.mjs';
import {compartmentFlare,coolSection,wreckTravel} from './wreck-motion.mjs';

test('sections coast apart after the first kick, including late in the capital aftermath',()=>{
  const {radius,blastClass}=shipBlastProfile({hullId:'omega'});
  assert.equal(blastClass,'capital');
  const separation=age=>radius*.1*wreckTravel(age);
  assert.equal(separation(0),0);
  const first=separation(1),last=separation(8)-separation(7);
  assert.ok(first>last&&last>first/4);
  assert.ok(separation(8)<radius);
});

test('secondary failures flare then cool on their own clocks',()=>{
  const first=1.4,last=2.65;
  assert.equal(compartmentFlare(0,first),0);
  assert.ok(compartmentFlare(1.55,first)>compartmentFlare(2,first));
  assert.equal(compartmentFlare(1.55,last),0);
  assert.equal(compartmentFlare(2.8,first),0);
  assert.ok(compartmentFlare(2.8,last)>0);
  assert.equal(compartmentFlare(4,last),0);
});

test('plate afterglow reddens, then leaves char and extinguishes the original lights',()=>{
  const color=()=>({
    copyFrom(c){Object.assign(this,c);return this;},
    scaleInPlace(k){this.r*=k;this.g*=k;this.b*=k;return this;},
  });
  const plate={diffuseColor:color(),emissiveColor:color()};
  const diffuse={r:.5,g:.5,b:.5},emissive={r:0,g:0,b:.4};
  const materials=[{m:plate,diffuse,emissive,alpha:.85}];
  coolSection(materials,.8,1,1);
  const hot=plate.emissiveColor.g/plate.emissiveColor.r;
  coolSection(materials,.27,.55,1);
  assert.ok(plate.emissiveColor.g/plate.emissiveColor.r<hot);
  coolSection(materials,0,.25,.5);
  assert.equal(plate.emissiveColor.r,0);
  assert.ok(plate.emissiveColor.b<emissive.b*.1);
  assert.ok(plate.diffuseColor.r<diffuse.r&&plate.diffuseColor.r>0);
  assert.equal(plate.alpha,.425);
  assert.equal(emissive.b,.4);
  assert.equal(diffuse.r,.5);
});
