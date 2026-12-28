import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Babylon splits shader source at every semicolon, those in comments too: the words after one became code and the sky failed to compile (2026-12-28).
test('no comment in the hyperspace shaders has a semicolon in it',()=>{
  for(const file of ['hyperspace-sky.js','hyperspace-mist.js']) {
    const source=readFileSync(new URL('./'+file,import.meta.url),'utf8');
    for(const [,shader] of source.matchAll(/(?:fragmentSource=|vertexSource ?[=:] ?)`([^`]*)`/g))
      for(const line of shader.split('\n'))assert.doesNotMatch(line,/\/\/.*;/,file+': '+line.trim());
  }
});
