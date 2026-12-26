import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateMission,serializeMissionTrace} from './mission-evaluator.mjs';
import {evaluateMindWar} from './mind-war-evaluation.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {definitions} from './mission-autoplay-support.mjs';

test('illegal choice and stalled evaluation preserve the diagnostic trace',()=>{
  assert.throws(()=>evaluateMission({missionId:'ch1-mind-war',choices:{ask:'not-a-choice'}}),error=>{
    assert.match(error.message,/Choice refused/);
    assert.equal(error.trace.at(-1).ok,false);
    assert.ok(error.trace.some(event=>event.kind==='scene'&&event.actions.length));
    return true;
  });
  assert.throws(()=>evaluateMission({missionId:'ch1-mind-war',choices:{ask:'fly',corps:'later'},maxSteps:3,
    onObjective(c){c.advance(.01);}}),error=>{
    assert.match(error.message,/stuck/);assert.equal(error.trace.at(-1).kind,'advance');return true;
  });
});

for(const choice of ['register','unregistered'])for(const survives of [true,false]){
  test(`Mind War ${choice}, ferry ${survives?'survives':'lost'}: real mission and co-op settlement`,()=>{
    const c=evaluateMindWar({choice,survives}),run=c.run(),flags=c.graph().flags;
    assert.equal(run.stage,survives?'success':'failure');
    assert.equal(flags['ch1.ionaRegistered'],survives?choice==='register':undefined,'the fork comes after the crossing');
    assert.equal(flags['ch1.ionaFate'],survives?(choice==='register'?'registered':'free'):'ferry-failed');
    assert.equal(flags['ch1.mordenPending'],true);
    assert.equal(run.pullChoices?.[0]?.side,survives?(choice==='register'?'ambition':'order'):undefined);
    assert.ok(c.trace.some(e=>e.kind==='scene'&&e.node==='corps'));
    assert.ok(c.trace.some(e=>e.kind==='advance'&&e.node===(survives?'crossing':'ferryLost')));
    const saved=JSON.parse(serializeMissionTrace(c));
    assert.equal(saved.missionId,'ch1-mind-war');assert.equal(JSON.stringify(saved.trace),JSON.stringify(c.trace));
    const claims=run.rewardV2.frozen.claims;
    // The third pilot remains at the offer port; the first two finish together on success.
    if(survives){
      const fee=choice==='register'?300:260;
      assert.equal(claims['seat-0'].credits,fee);
      assert.equal(claims['seat-1'].credits,fee);
      assert.ok(claims['seat-2'].absent);
      assert.equal(claims['seat-3'].credits,fee);
      assert.equal(claims['seat-3'].finish.systemId,'wayfarer');
      assert.equal(claims['seat-3'].finish.portId,'wayfarer-port');
      assert.match(c.trace.find(e=>e.kind==='scene'&&e.node==='ashore')?.voices[0]?.text??'',choice==='register'?/They gave me the black gloves/:/yours next to it/);
      assert.equal(c.pilots[3].account.credits,1000,'present pilot must dock to collect');
      c.place(c.region,c.pilots[3],'new_harbor',{portId:'harbor'});
      assert.equal(collectSharedRewards(c.region,run,c.pilots[3]),false,'docking at the departure port cannot collect');
      assert.equal(c.pilots[3].account.credits,1000);
      c.place(c.region,c.pilots[3],'wayfarer',{portId:'wayfarer-port'});
      for(const p of c.pilots){
        collectSharedRewards(c.region,run,p);const after=structuredClone(p.account);
        collectSharedRewards(c.region,run,p);assert.deepEqual(p.account,after,'collection is idempotent');
      }
      assert.deepEqual(c.pilots.map(p=>p.account.credits),[1000+fee,1000+fee,1000,1000+fee]);
    }else{
      assert.equal(run.rewardCredits,0);
      assert.match(c.trace.find(e=>e.kind==='scene'&&e.node==='ferryLost')?.text??'',/never checked in at Cutter Anchorage/);
      assert.deepEqual(c.pilots.map(p=>p.account.credits),[1000,1000,1000,1000]);
    }
  });
}

test('solo Mind War settles and its serializable trace excludes private reward material',()=>{
  const c=evaluateMindWar({coop:false}),json=serializeMissionTrace(c);
  assert.equal(c.run().stage,'success');assert.equal(c.pilot.account.credits,1300);
  assert.ok(!json.includes(c.run().rewardV2.seed));
  const slots=Object.values(c.run().rewardV2.slots);assert.ok(slots.length,'the run holds private reward slots');
  for(const slot of slots){
    assert.ok(!json.includes(slot.nonce));if(slot.item?.id)assert.ok(!json.includes(slot.item.id));
  }
});

test('trace includes physical and HUD navigation details and excludes injected nested secrets',()=>{
  const secret='PRIVATE_REWARD_SENTINEL';
  const c=evaluateMindWar({coop:false,onStep(ctx,event){
    if(event.kind==='order'&&ctx.run().stage==='success'){
      ctx.run().rewardV2.frozen.claims['seat-0'].nested={private:secret};
      ctx.run().rewardV2.frozen.claims['seat-0'].finish.private=secret;
    }
  }});
  const trace=serializeMissionTrace(c);
  assert.ok(!trace.includes(secret));
  const depart=c.trace.find(e=>e.node==='depart'&&e.navigation?.systemId);
  assert.equal(depart.actor.systemId,'new_harbor');assert.equal(depart.navigation.systemId,'new_harbor');
  assert.ok(depart.objective.some(row=>row.systemId==='new_harbor'));
});

test('injected catalog negative control detects reversed Corps pull',()=>{
  const draft=structuredClone(definitions),mission=draft.find(d=>d.id==='ch1-mind-war');
  mission.nodes.ramp.choices.find(c=>c.id==='register').pull='order';
  const run=evaluateMindWar({coop:false,definitions:draft}).run();
  assert.throws(()=>assert.equal(run.pullChoices[0].side,'ambition'),assert.AssertionError);
  assert.equal(definitions.find(d=>d.id==='ch1-mind-war').nodes.ramp.choices.find(c=>c.id==='register').pull,'ambition');
});
