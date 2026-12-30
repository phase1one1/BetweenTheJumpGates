import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Babylon splits shader source at every semicolon, those in comments too: the words after one became code and the sky failed to compile (2026-12-28).
test('no comment in the hyperspace shaders has a semicolon in it',()=>{
  for(const [file,count] of [['hyperspace-sky.js',3],['hyperspace-mist.js',2],['hyperspace-beam.js',4],['gate-crossing.js',1]]) {
    const source=readFileSync(new URL('./'+file,import.meta.url),'utf8');
    const shaders=[...source.matchAll(/(?:Source=|Vertex = |Fragment = |BEFORE_FRAGCOLOR:)`([^`]*)`/g)];
    assert.equal(shaders.length,count,file+': every shader is found');
    for(const [,shader] of shaders)for(const line of shader.split('\n'))assert.doesNotMatch(line,/\/\/.*;/,file+': '+line.trim());
  }
});
