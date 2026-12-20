import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as validator from 'gltf-validator';
import {validateWithKhronos} from '../../../../tools/validation/khronos_fixture.mjs';

test('independent Khronos validator accepts WIP v006 GLB',async()=>{
  const bytes=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url));
  const result=await validateWithKhronos(bytes,validator,'meridian-v006.glb');
  assert.equal(result.issues.numErrors,0);assert.equal(result.issues.numWarnings,0);
});
