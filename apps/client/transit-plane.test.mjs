import test from 'node:test';
import assert from 'node:assert/strict';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {beginJumpOut,vortexView} from '../../packages/sim/jump-fx.mjs';
import {clipTransitHull,transitPlane,vortexPlane} from './transit-plane.mjs';

const hidden=([nx,ny,nz,d],{x,y,z})=>nx*x+ny*y+nz*z+d>0;

test('a pitched cruiser emerges bow first and disappears bow first at the same plane',()=>{
  const ship={hullId:'sharlin',x:2000,y:500,z:-3400,yaw:Math.PI/2,pitch:Math.PI/4};
  beginJumpOut(ship);
  const mouth=vortexView(ship);
  for(const kind of ['arrive','depart']){
    const cut=vortexPlane({...mouth,kind},ship.yaw,ship.pitch);
    const bow={...mouth,x:mouth.x+30,y:mouth.y+30};
    const stern={...mouth,x:mouth.x-30,y:mouth.y-30};
    assert.equal(hidden(cut,bow),kind==='depart');
    assert.equal(hidden(cut,stern),kind==='arrive');
    // A dorsal fin has crossed the tilted plane before the keel below it.
    assert.equal(hidden(cut,{...mouth,y:mouth.y+10}),kind==='depart');
    assert.equal(hidden(cut,{...mouth,y:mouth.y-10}),kind==='arrive');
  }
});

test('rotated gate phases preserve their inner side, with no plane leaking to other roots',()=>{
  const gate={x:112,y:50,z:-350,yaw:1.4},inner=gatePoint(gate,10,8,gateClipZ-2),outer=gatePoint(gate,10,8,gateClipZ+2);
  const root={};
  for(const phase of ['crossing','departing','arriving','passing']){
    clipTransitHull(root,phase,gate);
    assert.equal(hidden(transitPlane(root),inner),false);
    assert.equal(hidden(transitPlane(root),outer),true);
  }
  root.vortexCut=vortexPlane({...gatePoint(gate,0,0,gateClipZ),kind:'arrive'},gate.yaw,0);
  assert.equal(hidden(transitPlane(root),inner),true);
  assert.equal(hidden(transitPlane({}),inner),false);
  root.vortexCut=null;
  assert.equal(hidden(transitPlane(root),outer),true);
  clipTransitHull(root,null,gate);
  assert.equal(hidden(transitPlane(root),outer),false);
});
