import assert from 'node:assert/strict';
import test from 'node:test';
import {projectileLaunchOffset,projectileLaunchWeight} from '../../apps/client/projectile-launch.mjs';

test('a buffered round starts on its visible socket and converges to the unmodified track',()=>{
  const socket={x:18,y:-7,z:400},packet={x:14,y:-12,z:475};
  const offset=projectileLaunchOffset(socket,1305,packet,200);
  const sample=now=>Object.fromEntries(['x','y','z'].map(axis=>
    [axis,packet[axis]+offset[axis]*projectileLaunchWeight(offset,now)]));
  assert.deepEqual(sample(200),socket);
  assert.ok(sample(260).z>socket.z && sample(260).z<packet.z);
  assert.deepEqual(sample(320),packet);
  assert.deepEqual(sample(620),packet);
  assert.equal(projectileLaunchOffset(socket,1305,{...packet,z:1300},200),undefined);
});
