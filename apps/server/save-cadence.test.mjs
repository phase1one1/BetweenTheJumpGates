import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import test from 'node:test';
import {openSortieSave,saveSeatKey,observeCheckpoints,CHECKPOINT_TIMER_FRAMES} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';

// Timer checkpoints run every 15 s (450 frames at 30 Hz); progress saves within a second (marker read every 15 ticks, at most one per 30), and leaving saves at once.
test('the save timer fires every 15 s, progress saves within a second and leaving saves at once',()=>{
  assert.equal(CHECKPOINT_TIMER_FRAMES,450);
  const name='cadence-'+randomBytes(8).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  const region=createRegion();
  const save=openSortieSave(name);
  let count=0;
  observeCheckpoints(()=>{count++;});
  try {
    assert.ok(save.join(region,'pilot',key,'Cadence pilot','meridian-courier'));
    save.tick(region,1);                       // first tick: marker is new, saves once
    let base=count;
    for(let frame=2;frame<450;frame++)save.tick(region,frame);
    assert.equal(count,base,'no checkpoint between timer frames when nothing changed');
    save.tick(region,450);
    assert.equal(count,base+1,'timer checkpoint at frame 450');
    base=count;
    const pilot=locate(region,'pilot').pilots.get('pilot');
    pilot.account.credits=(pilot.account.credits??0)+5;
    save.tick(region,451);
    assert.equal(count,base,'the marker is only read every 15 ticks');
    save.tick(region,465);
    assert.equal(count,base,'progress right after a checkpoint waits for the 1 s debounce');
    save.tick(region,480);
    assert.equal(count,base+1,'a credit change saves within a second');
    base=count;
    pilot.account.items=[...(pilot.account.items??[]),{id:'cadence-test-item'}];
    save.tick(region,495);
    assert.equal(count,base,'a second change inside the debounce window waits');
    save.tick(region,510);
    assert.equal(count,base+1,'a new item saves at the next marker read after the window');
    base=count;
    save.leave(region,'pilot');
    assert.ok(count>base,'leaving saves at once');
  } finally {
    observeCheckpoints(undefined);
    save.close();
    rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});

// The host holds checkpoint work on frames that sent no snapshot and in ticks that already committed (diag 2026-12-02): a due checkpoint
// waits for the next free frame instead of being lost, and runs once.
test('a held checkpoint runs on the next free frame, once, with its phases reported',()=>{
  const name='cadence-'+randomBytes(8).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  const region=createRegion();
  const save=openSortieSave(name);
  const seen=[];
  observeCheckpoints((ms,phases)=>{seen.push({ms,...phases});});
  try {
    save.restore(region);
    assert.ok(save.join(region,'pilot',key,'Held pilot','meridian-courier'));
    save.tick(region,1);
    for(let frame=2;frame<450;frame++)save.tick(region,frame);
    const base=seen.length;
    const counted=save.checkpointCount;
    save.tick(region,CHECKPOINT_TIMER_FRAMES,{hold:true});
    assert.equal(seen.length,base,'a held timer checkpoint does not run on its frame');
    save.tick(region,451,{hold:true});
    assert.equal(seen.length,base,'nor on another held frame');
    save.tick(region,452);
    assert.equal(seen.length,base+1,'it runs on the next free frame');
    assert.equal(save.checkpointCount,counted+1,'checkpointCount counts it');
    for(let frame=453;frame<480;frame++)save.tick(region,frame);
    assert.equal(seen.length,base+1,'and only once');
    const pilot=locate(region,'pilot').pilots.get('pilot');
    pilot.account.credits=(pilot.account.credits??0)+9;
    save.tick(region,495,{hold:true});
    assert.equal(seen.length,base+1);
    save.tick(region,496);
    assert.equal(seen.length,base+2,'a held progress save runs on the next free frame (not only on a marker frame)');
    for(let frame=497;frame<=560;frame++)save.tick(region,frame);
    assert.equal(seen.length,base+2,'the saved state is what the marker compares with: no repeat save');
    const last=seen.at(-1);
    assert.equal(last.path,'behind');
    assert.ok(last.payloadKB>0,'payload size reported');
    for(const field of ['buildMs','serializeMs','writeMs'])assert.ok(Number.isFinite(last[field])&&last[field]>=0,field);
    assert.ok(last.buildMs+last.serializeMs+last.writeMs<=last.ms+0.5,'phases fit inside the checkpoint');
    save.commit(region);
    assert.equal(seen.at(-1).path,'commit');
  } finally {
    observeCheckpoints(undefined);
    save.close();
    rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
