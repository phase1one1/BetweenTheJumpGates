import test from 'node:test';
import assert from 'node:assert/strict';
import {beginJumpOut,stepMissionVortex,vortexView} from '../../packages/sim/jump-fx.mjs';
import {createVortexPlayback} from './vortex-playback.mjs';

test('the sound of a giant leaving starts late in its long opening and is not replayed',()=>{
  const context={currentTime:0,state:'running'},plays=[];
  const stage={play(buffer,options){plays.push(options);return {set(){},stop(){}};}};
  const player=createVortexPlayback(context,stage,{bufferFor:id=>({id,duration:8})});
  const ship={id:'pk',hullId:'vorlon-planet-killer',x:0,y:0,z:0,yaw:0,pitch:0};
  beginJumpOut(ship);stepMissionVortex(ship,5);
  const update=()=>player.update({systemId:'epsilon',traffic:[{...ship,vortex:vortexView(ship)}]},{id:'p',x:ship.x,y:0,z:0,yaw:0,pitch:0});
  update();update();
  assert.equal(plays.length,1,'still crossing at an age an ordinary departure would be over');
});
