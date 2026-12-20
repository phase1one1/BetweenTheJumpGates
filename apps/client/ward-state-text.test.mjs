import assert from 'node:assert/strict';
import {test} from 'node:test';
import {wardStateText,wardStateTag} from './mission-roles.mjs';

test('each escort ward state has a target card line and a short label tag',()=>{
  const lines={waiting:'Waiting for an escort',near:'Under way, escort near',alone:'Under way alone, half speed',holding:'Holding: no escort in system'};
  for(const [state,line] of Object.entries(lines))assert.equal(wardStateText({wardState:state}),line);
  assert.match(wardStateText({wardState:'arrived'}),/^Arrived/);assert.match(wardStateText({wardState:'gate'}),/^At the gate/);
  assert.doesNotMatch(wardStateText({wardState:'gathering'}),/jump/,'a ship that waits for the others does not call the jump');
  for(const state of ['waiting','near','alone','holding','arrived','gate','gathering','stopped']){
    const tag=wardStateTag({wardState:state});assert.ok(tag.startsWith(' · ')&&tag.length<16,state+': '+tag);
  }
});

test('ships that are not wards show nothing, and odd values are ignored',()=>{
  for(const entity of [undefined,null,{},{wardState:'toString'},{wardState:'bogus'}]){assert.equal(wardStateText(entity),'');assert.equal(wardStateTag(entity),'');}
});
