import assert from 'node:assert/strict';
import test from 'node:test';
import {scaleHullGeometry} from './hull-scale.mjs';
import {fleetFits} from '../../packages/sim/fleet-roster.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {chaseOffsets} from './chase-camera.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';

const vector=value=>({value,scaleInPlace(k){this.value*=k;}});
test('a single geometry transform scales the mesh and sockets, preserving a metre-space root',()=>{
  for(const [id,s] of Object.entries({'white-star':1.4,omega:1.3,'omega-hybrid':1.3,nova:1.3,sharlin:1.3,octurion:1.3,gquan:1.3,
    hyperion:1.35,tloth:1.35,vorchan:1.35,tinashi:1.35,starfury:1,cargo:1})){
    const child={position:vector(-2),scaling:vector(1.5)};
    const original=[[2,0,-1,1]];
    const root={metadata:{driveSockets:original,brakeSockets:original,maneuverBanks:original},getChildren:()=>[child],scaling:vector(1)};
    assert.equal(scaleHullGeometry(root,id),root);
    assert.equal(root.scaling.value,1);
    assert.equal(child.position.value,-2*s,id);
    assert.equal(child.scaling.value,1.5*s,id);
    for(const sockets of Object.values(root.metadata))assert.deepEqual(sockets,[[2*s,0,-s,s]]);
    assert.deepEqual(original,[[2,0,-1,1]]);
  }
});

test('the chase camera clears the wider White Star and flight offsets agree with enlarged geometry',()=>{
  const star={hullId:'white-star'};
  assert.ok(chaseOffsets(star).back>2.5*hullBound(shipBoxes(star)));
  const bow=Math.max(...shipBoxes(star).map(b=>b.z+b.hz));
  assert.ok(Math.abs(bow-fleetFits[star.hullId].battery[0].offset[2])<1);
  for(const hullId of ['omega','gquan','nova']){
    const boxes=shipBoxes({hullId});
    for(const {offset:[x,y,z]} of fleetFits[hullId].fighterComplement.launchMounts){
      assert.ok(boxes.every(b=>Math.abs(x-b.x)>b.hx||Math.abs(y-b.y)>b.hy||Math.abs(z-b.z)>b.hz),hullId);
    }
  }
});
