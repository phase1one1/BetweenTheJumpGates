import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {rm} from 'node:fs/promises';
import test from 'node:test';
import {configureDuels,duelView,requestDuel} from '../../packages/sim/pilot-duels.mjs';
import {startTestDuel} from '../../packages/sim/pilot-duels.fixture.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

test('an in-flight pilot recovers the old launch hold once and both duel balances and receipts survive reopening',async()=>{
  const name='duel-'+randomUUID().slice(0,18);
  const keys=['a','b'].map(c=>saveSeatKey(c.repeat(64)));
  let save=openSortieSave(name),region=createRegion();
  function join(){
    const world=region.get('epsilon');
    const pilots=keys.map((key,i)=>{
      const id='pilot-'+i;
      save.join(region,id,key,id,'meridian-courier');
      return world.pilots.get(id);
    });
    return {pilots,world};
  }
  async function reopen(){
    await save.close();save=openSortieSave(name);region=createRegion();save.restore(region);
    return join();
  }
  try{
    let {pilots:[winner,loser],world}=join();
    Object.assign(loser.account,{credits:15000,crates:2});
    Object.assign(loser,{docked:false,boardable:true,boardingState:'disabled',disabled:true,disableSeconds:30});
    save.commit(region);
    ({pilots:[winner,loser],world}=await reopen());
    assert.equal(loser.account.credits,15000);
    assert.ok(!loser.docked && loser.disabled && !loser.boardable);
    save.commit(region);
    ({pilots:[winner,loser],world}=await reopen());
    assert.equal(loser.account.credits,15000);
    configureDuels(region,()=>save.commit(region));
    Object.assign(loser,{disabled:false,disableSeconds:0,x:3000,y:100,z:3000});
    Object.assign(winner,{x:3000,y:100,z:3100,docked:false});
    startTestDuel(world,winner,loser,region);
    const pair=duelView(region,loser);
    const surrender={action:'surrender',duelId:pair.id,revision:pair.revision};
    assert.ok(requestDuel(region,loser,surrender));assert.equal(requestDuel(region,loser,surrender),false);
    ({pilots:[winner,loser]}=await reopen());
    assert.deepEqual([winner.account.credits,loser.account.credits,loser.account.crates],[1620,13500,2]);
    for(const [p,won] of [[winner,true],[loser,false]]){
      assert.equal(p.account.lastDuel.id,pair.id);assert.equal(p.account.lastDuel.won,won);
      assert.equal(p.account.lastDuel.credits,1500);
    }
    assert.equal(duelView(region,loser),null);
  } finally {
    await save.close();
    await rm(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});
