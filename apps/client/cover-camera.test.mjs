import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoverCamera} from './cover-camera.mjs';
import {chaseOffsets} from './chase-camera.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullExtents} from '../../packages/sim/compound-sweep.mjs';
import {keelOf} from '../../packages/sim/mission-cover.mjs';

const fov=.88,DT=1/30,offsets=chaseOffsets({hullId:'meridian'}),shelter={x:0,y:0,z:0,right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1}},forward={x:0,y:0,z:1},up={x:0,y:1,z:0};
const coverFor=hullId=>{const boxes=shipBoxes({hullId}),{x,z}=hullExtents(boxes);return {below:true,within:120,distance:55,keel:keelOf(boxes),half:[x,z]};};
const base=ship=>({eye:{x:ship.x,y:ship.y+offsets.up,z:ship.z-offsets.back},aim:{x:ship.x,y:ship.y+offsets.aimUp,z:ship.z+offsets.aimForward}});
// Height in the picture of a world point (0 bottom, 1 top), for a view in the y-z plane.
const height=({eye,aim},p)=>{const look=Math.atan2(aim.y-eye.y,aim.z-eye.z),to=Math.atan2(p.y-eye.y,p.z-eye.z);return .5+Math.tan(to-look)/Math.tan(fov/2)/2;};
function hold(camera,ship,cover,seconds,here=shelter){let view;for(let t=0;t<seconds;t+=DT){view=base(ship);camera.apply(view.eye,view.aim,{ship,forward,up,offsets,cover,shelter:here,fov,dt:DT});}return view;}

test('under a hull its belly fills the top of the picture and the pilot’s own ship and sights stay in view below it',()=>{
  for(const hullId of ['octurion','sharlin','vorchan']){
    const cover=coverFor(hullId),ship={x:0,y:cover.keel-54,z:0},before=base(ship),view=hold(createCoverCamera(),ship,cover,3),edge={y:cover.keel,z:cover.half[1]};
    const at=height(view,edge);assert.ok(at>.5&&at<(hullId==='octurion'?.62:.85),hullId+' edge at '+at.toFixed(2));assert.ok(height(before,edge)>at,'lower than in the ordinary view');
    const own=height(view,ship),aimed=height(view,{y:ship.y,z:1000});assert.ok(own>.2&&own<aimed&&aimed<at,hullId+' own ship '+own.toFixed(2)+', sights '+aimed.toFixed(2));
    assert.ok(view.eye.y<cover.keel-20,'the camera stays out of the hull');
  }
});
test('it comes and goes smoothly, and leaves the ordinary view alone elsewhere',()=>{
  const camera=createCoverCamera(),cover=coverFor('octurion'),ship={x:0,y:-75,z:0};let last=null;
  const angle=({eye,aim})=>Math.atan2(aim.y-eye.y,aim.z-eye.z);
  for(let t=0;t<6;t+=DT){const view=base(ship),on=t<3;camera.apply(view.eye,view.aim,{ship,forward,up,offsets,cover:on?cover:undefined,shelter:on?shelter:null,fov,dt:DT});
    const now=angle(view);if(last!==null)assert.ok(Math.abs(now-last)<.02,'no jump at '+t.toFixed(2));last=now;}
  assert.equal(camera.weight,0);
  for(const [name,over,at] of [['far off',{distance:400},{x:0,y:-450,z:0}],['above her',{distance:55},{x:0,y:90,z:0}],['cover beside a ship',{below:false},ship]]){
    const view=hold(createCoverCamera(),at,{...cover,...over},2);assert.deepEqual(view,base(at),name);
  }
});
