import test from 'node:test';
import assert from 'node:assert/strict';
import {createSessionLines,LINE_SECONDS,MOST_LINES} from './session-lines.mjs';
import {createRegion,joinRegion,locate} from '../../packages/sim/regional.mjs';
import {place} from '../../packages/sim/mission-autoplay-support.mjs';

test('a session line counts a pilot’s time, visits and refusals, and names nobody',()=>{
  const region=createRegion(),lines=createSessionLines();
  joinRegion(region,'seat-secret','Captain Secret');
  const pilot=locate(region,'seat-secret').pilots.get('seat-secret');
  assert.deepEqual(lines.sample(region,1),[],'nothing is due yet');
  place(region,pilot,'epsilon',{portId:'station'});lines.sample(region,1);
  pilot.account.receipt='Insufficient credits to settle the local warrant.';lines.sample(region,1);lines.sample(region,1);
  const [line]=lines.sample(region,LINE_SECONDS);
  assert.equal(line.kind,'session');assert.equal(line.pilot,1);assert.equal(line.visits,1);assert.equal(line.refused,1,'one refusal counts once');
  assert.ok(line.docked>=LINE_SECONDS&&line.docked<=line.seconds);
  assert.doesNotMatch(JSON.stringify(line),/secret/i,'no names and no ids');
  assert.ok(Object.values(line).every(value=>typeof value==='string'||Number.isFinite(value)),'only finite numbers');
  lines.sample(region,60);locate(region,'seat-secret').pilots.delete('seat-secret');
  assert.equal(lines.sample(region,1)[0].seconds,60,'leaving writes what is left');
});

test('a long host run writes a limited number of session lines',()=>{
  const region=createRegion(),lines=createSessionLines();joinRegion(region,'a','A');
  let count=0;for(let i=0;i<MOST_LINES+50;i++)count+=lines.sample(region,LINE_SECONDS).length;
  assert.equal(count,MOST_LINES);
});
