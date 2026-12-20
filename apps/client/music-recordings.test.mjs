import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cues} from './music/cues/index.mjs';
import {tracks} from './music/recorded/manifest.mjs';
import {recordedPlaylist} from './music/recorded-score.mjs';

test('director playlists reach every recording and fit the web download budget',()=>{
  const files=new Map();
  for(const cue of Object.keys(cues)){
    for(const level of [1,2,3]){
      for(const track of recordedPlaylist(cue,level))files.set(track.id,track.url);
    }
  }
  assert.deepEqual([...files.keys()].sort(),tracks.map(t=>t.id));
  assert.equal(new Set(files.values()).size,tracks.length);
  let bytes=0;
  for(const url of files.values()){
    const data=readFileSync(new URL(url));
    assert.equal(data.toString('ascii',0,4),'OggS');
    assert.ok(data.subarray(0,64).includes('OpusHead'));
    bytes+=data.length;
  }
  assert.ok(bytes<4_000_000,bytes+' bytes');
});
