import test from 'node:test';
import assert from 'node:assert/strict';
import {audioWorldKey} from './audio-world-key.mjs';

// Shot ids restart at 1 in each hyperspace lane and fight world while the snapshot keeps the departure system's id
// (owner 2026-12-05: "sound when I fire weapons doesn't seem to be working"). The key must change between them.
test('system, lane and fight snapshots of one system are different audio worlds', () => {
  const system={systemId:'epsilon',hyper:null};
  const lane={systemId:'epsilon',hyper:{phase:'hyperspace',instance:'h3',state:'lane',combat:{active:false,worldId:null}}};
  const fight={systemId:'epsilon',hyper:{phase:'hyperspace',instance:'h3',state:'lane',combat:{active:true,worldId:'ambush-7'}}};
  const keys=[system,lane,fight].map(audioWorldKey);
  assert.equal(new Set(keys).size,3);
});

test('the key is stable within one world and changes with the lane instance or fight world', () => {
  const lane=instance=>({systemId:'epsilon',hyper:{instance,combat:{active:false}}});
  const fight=worldId=>({systemId:'epsilon',hyper:{instance:'h3',combat:{active:true,worldId}}});
  assert.equal(audioWorldKey(lane('h3')),audioWorldKey(lane('h3')));
  assert.notEqual(audioWorldKey(lane('h3')),audioWorldKey(lane('h4')));
  assert.notEqual(audioWorldKey(fight('a')),audioWorldKey(fight('b')));
  assert.notEqual(audioWorldKey({systemId:'epsilon'}),audioWorldKey({systemId:'sol'}));
  assert.equal(typeof audioWorldKey(undefined),'string');
});
