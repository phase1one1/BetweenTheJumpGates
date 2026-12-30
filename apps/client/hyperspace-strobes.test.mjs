import test from 'node:test';
import assert from 'node:assert/strict';
import {LARGE_REACH,STROBE_REACH,strobeBrightness,strobeLevel,strobeSize} from './hyperspace-strobes.js';
import {siteRules} from '../../packages/sim/hyperspace-sites.mjs';

test('a large ship adrift shows faintly from the beam wherever it lies; a small one only from nearer',()=>{
  const furthest=siteRules.offsetM[1];
  assert.ok(LARGE_REACH>furthest&&strobeBrightness(furthest,true)>.05,'the furthest one still shows');
  assert.equal(strobeBrightness(furthest,false),0);
  const light=far=>strobeBrightness(far,true)*(strobeSize(far,true)/far)**2;
  assert.ok(light(furthest)<light(2000)/8,'much fainter than close by');
  assert.equal(strobeBrightness(LARGE_REACH+1,true),0);
  for(const large of [true,false])for(let far=500,last=1;far<LARGE_REACH;far+=500){const now=strobeBrightness(far,large);assert.ok(now<=last,far+' m is no brighter than nearer in');last=now;}
  assert.ok(strobeSize(15000,true)/15000<strobeSize(3000,true)/3000/2,'and it is a small point on screen');
});
test('the rhythm tells them apart: two quick flashes for a small ship, one slow one for a large',()=>{
  const flashes=large=>{const cycle=large?4.4:2.6;let count=0,lit=0;const n=2000;
    for(let i=0;i<n;i++){const now=strobeLevel(i*cycle/n+cycle,0,large),before=strobeLevel((i-1)*cycle/n+cycle,0,large),next=strobeLevel((i+1)*cycle/n+cycle,0,large);
      if(now>=.99&&now>=before&&now>next&&(now-next>0)&&before<=now)count+=before<now||i===0?1:0;if(now>.1)lit+=cycle/n;}
    return {count,lit};};
  const small=flashes(false),large=flashes(true);
  assert.equal(small.count,2);assert.equal(large.count,1);assert.ok(large.lit>2*small.lit,'longer lit: '+large.lit+' s against '+small.lit+' s');
});
