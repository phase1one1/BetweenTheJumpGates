import assert from 'node:assert/strict';
import {test} from 'node:test';
import {telepathsRun,telepaths} from './telepaths-support.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';

// 5.1 A Tragedy of Telepaths: what the earlier answers change on the run to Tau Ceti, the third way out, and what each answer pays.
// The flown escape and the losses are in chapter5.test.mjs.
const met={flags:{'side.sera':'fled'},completed:['side-missing']};
const firing=ships=>ships.filter(ship=>ship.missionHostile&&!ship.missionHoldFire);

test('a crate that was heard brings a third fighter to the departure lane',()=>{
  for(const heard of [false,true]){
    const s=telepathsRun({choices:{runaway:'hide'}});s.to('run');s.region.missionGraph.flags['ch5.crateHeard']=heard;
    s.launch(s.pilot);s.until(()=>false,3,()=>s.send(s.pilot,{brake:true}));
    assert.equal(s.ships('departure-flight').length,2);assert.equal(s.ships('departure-third').length,heard?1:0);
    assert.equal(s.ships('margin').length,0,'no freighter for a pilot the road does not know');
    assert.ok(s.heard().has('thrust'));
    s.until(()=>false,12,()=>s.send(s.pilot,{brake:true}));assert.ok(s.heard().has('worst-sera')&&!s.heard().has('steering-gone'));
  }
});

test('the road sends a freighter with bad steering: Black Omega holds its fire for fifteen seconds, then comes on',()=>{
  const s=telepathsRun({...met,choices:{runaway:'hide'}});s.pilot.account.missionReceipts=[{runId:'mw',missionId:'ch1-mind-war',title:'x',outcome:'success',credits:0,choices:['unregistered']},
    {runId:'om',missionId:'side-missing',title:'x',outcome:'success',credits:0,choices:['fixer','fled']}];
  s.to('run');s.launch(s.pilot);
  const [margin]=s.ships('margin');assert.ok(margin&&!margin.missionHostile);
  const patrol=()=>s.ships('departure-flight'),idle=()=>s.send(s.pilot,{brake:true});
  s.until(()=>false,2,idle);assert.equal(firing(patrol()).length,2);
  s.until(()=>!firing(patrol()).length,8,idle);s.until(()=>false,1,idle);
  assert.equal(firing(patrol()).length,0,'the lane is blocked');const x=margin.x;
  s.until(()=>false,8,idle);assert.ok(Math.abs(margin.x-x)>50,'she really does drift across');assert.ok(s.heard().has('steering-gone'),'and says why');assert.equal(firing(patrol()).length,0);
  s.until(()=>false,8,idle);assert.equal(firing(patrol()).length,2,'they come round her');
  assert.ok(!s.heard().has('worst-sera'),'one voice at a time');
});

test('at Tau Ceti: Daniel Marsh goes home when the crystal is aboard, and nobody goes home for Lochley’s statement',()=>{
  const crystal=telepathsRun({choices:{runaway:'hide'}});crystal.to('chase');
  assert.equal(crystal.ships('hounds').length+crystal.ships('marsh').length,4);
  crystal.pilot.invulnerable=true;crystal.until(()=>false,3);assert.ok(crystal.heard().has('marsh-named-sera')&&!crystal.heard().has('marsh-home'));crystal.to('cutterRun');
  crystal.place('wayfarer',[-1100,170,2230]);crystal.until(()=>false,6,()=>crystal.send(crystal.pilot,{brake:true}));assert.equal(crystal.run().node,'cutterRun');
  assert.ok(crystal.heard().has('marsh-named-sera')&&crystal.heard().has('marsh-home')&&!crystal.heard().has('four'));
  assert.equal(firing(crystal.ships('marsh')).length,0);assert.equal(firing(crystal.ships('hounds')).length,3,'the other three stay');
  const terms=telepathsRun({choices:{byron:'terms',runaway:'hide'}});terms.to('chase');
  terms.pilot.invulnerable=true;terms.until(()=>false,22);
  assert.ok(terms.heard().has('four')&&!terms.heard().has('marsh-named-sera')&&!terms.heard().has('marsh-home'));
  assert.equal(firing(terms.ships('marsh')).length,1);
});

test('a captain who helped both Iona and Sera meets a fifth fighter; one who shot Marsh down hears nothing about him',()=>{
  const s=telepathsRun({flags:{...met.flags,'ch1.ionaRegistered':false},completed:met.completed,choices:{runaway:'hide'}});
  s.to('chase');s.until(()=>false,.3);assert.equal(s.ships('habits').length,1);
  const [marsh]=s.ships('marsh');marsh.hull=0;marsh.destroyed=true;
  s.pilot.invulnerable=true;s.until(()=>false,20);assert.ok(!s.heard().has('marsh-named-sera')&&!s.heard().has('marsh-home'));
  const plain=telepathsRun({flags:{'ch1.ionaRegistered':true},choices:{runaway:'hide'}});plain.to('chase');plain.until(()=>false,1);
  assert.equal(plain.ships('habits').length,0);
});

test('the quarantine: nobody chases, both hear why, forty credits for the ward',()=>{
  const third=telepaths.nodes.runaway.choices.find(choice=>choice.id==='quarantine');assert.deepEqual(third.when,{word:'sixty-days'});
  const s=telepathsRun({choices:{runaway:'quarantine'}});s.to('runaway');
  const answer=()=>s.view().actions.find(action=>action.choiceId==='quarantine');
  assert.equal(!!answer()?.enabled,false,'shut until the keeper at Mokafa has told the story');
  s.pilot.account.word={held:{'sixty-days':{at:2262}}};s.step();assert.ok(answer().enabled);
  const before=s.pilot.account.credits;s.choose('quarantine');assert.equal(s.run().node,'isolation');
  s.launch(s.pilot);s.until(()=>false,3,()=>s.send(s.pilot,{brake:true}));assert.ok(s.heard().has('lochley-hold'));
  assert.equal(s.ships('departure-flight').length,0);
  s.arrive('new_harbor');s.until(()=>false,1);assert.ok(s.heard().has('bester-hold'));
  s.arrive('wayfarer');s.until(()=>false,1);assert.ok(s.heard().has('cutter-ward'));assert.equal(s.ships('hounds').length,0);
  s.dock('wayfarer','wayfarer-port');assert.equal(s.run().node,'ward','its own scene: nobody fought to get here');
  s.choose('ashore');assert.equal(s.run().stage,'success');
  collectSharedRewards(s.region,s.run(),s.pilot);assert.equal(s.pilot.account.credits-before,-40+(s.run().rewardCredits??0));
  assert.equal(s.flags()['ch5.sera'],'hidden');assert.equal(s.flags()['ch5.quarantine'],true);
});

test('what the answers pay: the statement 150, the crystal nothing, Bester 150',()=>{
  const paid=choices=>{const s=telepathsRun({choices});s.to('lockRun');s.to('runaway');s.choose(choices.runaway);
    if(s.run().stage==='active'&&s.run().node==='handover')s.choose('done');collectSharedRewards(s.region,s.run(),s.pilot);return s.pilot.account.credits;};
  const none=paid({byron:'dossier',runaway:'handover'}),statement=paid({byron:'terms',runaway:'handover'});
  assert.equal(statement-none,150);
  const credits=choice=>choice.effects.filter(effect=>effect.type==='credits').reduce((sum,effect)=>sum+effect.amount,0);
  assert.deepEqual(telepaths.nodes.runaway.choices.map(credits),[0,150,-40]);assert.deepEqual(telepaths.nodes.byron.choices.map(credits),[0,150]);
});
