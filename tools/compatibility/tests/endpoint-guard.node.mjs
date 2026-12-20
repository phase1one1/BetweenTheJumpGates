import {test} from 'node:test';
import assert from 'node:assert/strict';
import {constrainSpikeEndpoint} from '../web/endpoint-guard.mjs';

test('spike endpoint guard accepts matching HTTP and socket origins',()=>{
  assert.equal(constrainSpikeEndpoint('http://game.test:5173',new URL('http://game.test:5173/game/matchmake/joinOrCreate/proof')),'http://game.test:5173/game/matchmake/joinOrCreate/proof');
  assert.equal(constrainSpikeEndpoint('https://game.test',new URL('wss://game.test/game/p/r?sessionId=x')),'wss://game.test/game/p/r?sessionId=x');
});
test('spike guard rejects wrong origins, schemes, paths, and credentials',()=>{
  for(const url of ['ws://game.test/game/p/r','wss://other.test/game/p/r','wss://game.test:444/game/p/r',
    'wss://user:pass@game.test/game/p/r','wss://game.test/gameevil/p/r','wss://game.test/game/p%2Fr',
    'wss://game.test/game/p/r#secret'])
    assert.throws(()=>constrainSpikeEndpoint('https://game.test',new URL(url)),/Invalid spike endpoint/,url);
});
