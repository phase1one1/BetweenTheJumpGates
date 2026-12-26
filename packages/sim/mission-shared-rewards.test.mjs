import {test} from 'node:test';import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createRegion} from './regional.mjs';import {addPilot} from './flight.mjs';import {missionTransaction} from './mission-scenarios.mjs';
import {initializeSharedRewards,admitSharedRewards,finalizeSharedRewards,collectSharedRewards,sharedClaimView,normalizeSharedRewardItem} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {rangerQualified} from './white-star.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {changeTrainingAllocation,trainingView} from './pilot-training-account.mjs';
function fixture(finish={kind:'atCompletion'}){const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);const pilots=[];for(let i=0;i<4;i++){addPilot(world,'p'+i,'Pilot '+i);const p=world.pilots.get('p'+i);p.legalId='seat-'+i;pilots.push(p);}const run={id:'shared-one',title:'Operation',definitionId:'ch5-objects-at-rest',stage:'active',rewardCredits:0,sharedBonus:0,members:[{id:'seat-0',consents:[],reputation:[]},{id:'seat-1',consents:[],reputation:[]}],history:[{choice:'who'}],definitionSnapshot:{rewards:{credits:100,rewardFamily:'auxiliary',permits:['haven']}}};region.missionGraph={runs:[run]};initializeSharedRewards(region,run);return {region,world,pilots,run,finish};}
const finalize=c=>{c.run.stage='success';c.run.rewardCredits=100;finalizeSharedRewards(c.region,c.run,c.finish);};
function settleFinale(id,{replay=false,outcome='success'}={}){
  const c=fixture(),{region,run,pilots,finish}=c;
  region.trainingReplay=replay;
  const definition=missionDefinitions.find(m=>m.id===id);
  Object.assign(run,{definitionId:id,definitionSnapshot:definition,title:definition.title});
  admitSharedRewards(region,run,pilots);
  run.stage=outcome;
  finalizeSharedRewards(region,run,finish);
  for(const pilot of pilots)collectSharedRewards(region,run,pilot);
  return c;
}
test('chapters 3 and 5 award one banked reset per worker, disclosed on the result even without a year change',()=>{
  for(const [id,number] of [['ch3-shadow-dancing',3],['ch5-fall',5]]){
    const {region,run,pilots}=settleFinale(id);
    for(const pilot of pilots.slice(0,2)){
      const {account}=pilot;
      assert.equal(trainingView(account).resets,1);
      assert.equal(account.missionResult.skillResetChapter,number);
      assert.ok(changeTrainingAllocation(pilot,{revision:0,action:'train',skillId:'beam-1'}).ok);
      assert.ok(changeTrainingAllocation(pilot,{revision:1,action:'reset'}).ok);
      collectSharedRewards(region,run,pilot);
      assert.equal(trainingView(account).resets,0);
      assert.deepEqual(account.training.resetChapters,[number]);
    }
    for(const {account} of pilots.slice(2)){
      assert.equal(trainingView(account).resets,0);
      assert.equal(account.missionResult.skillResetChapter,undefined);
    }
  }
});
test('other chapters, failed finales, replays and ordinary missions grant no reset',()=>{
  for(const [id,options] of [['ch1-chrysalis',{}],['ch2-twilight',{}],['ch4-endgame',{}],['ch3-shadow-dancing',{outcome:'failure'}],['ch3-shadow-dancing',{replay:true}],['ch2-geometry',{}]]){
    const {pilots}=settleFinale(id,options);
    for(const {account} of pilots){
      assert.equal(trainingView(account).resets,0);
      assert.equal(account.missionResult.skillResetChapter,undefined);
      if(options.outcome==='failure')assert.equal(account.missionResult.chapterEnd,undefined);
    }
  }
});
test('banked resets survive a finale already paid for, and a new paying one adds only itself',()=>{
  for(const [id,paid,expected] of [['ch3-shadow-dancing',[1,2,3],3],['ch5-fall',[1,2,3],4]]){
    const c=fixture(),{region,run,pilots,finish}=c,[first]=pilots;
    first.account.training={xp:0,revision:0,ranks:{},cooldowns:{},resets:3,resetChapters:paid};
    const definition=missionDefinitions.find(m=>m.id===id);
    Object.assign(run,{definitionId:id,definitionSnapshot:definition,title:definition.title});
    admitSharedRewards(region,run,pilots);run.stage='success';finalizeSharedRewards(region,run,finish);
    collectSharedRewards(region,run,first);
    assert.equal(trainingView(first.account).resets,expected,id);
    assert.equal(first.account.missionResult.skillResets,expected===4?4:undefined);
  }
});
test('an old default roll stays sealed and an unfilled slot uses the current default odds',()=>{
  const c=fixture(),[first,late]=c.pilots,seed=Buffer.alloc(32),nonces=[];
  c.run.rewardV2.seed=seed.toString('hex');
  for(let i=0;i<1000&&nonces.length<2;i++){
    const nonce=String(i);
    const bytes=createHmac('sha256',seed).update('shared-mission-gear-v2').update(JSON.stringify([c.run.id,nonce])).digest();
    const percentile=bytes.readUInt32BE(0)*100/2**32;
    if(percentile>=90&&percentile<95)nonces.push(nonce);
  }
  assert.equal(nonces.length,2);
  // Reproduce an already-issued slot by making the previous default odds explicit for this draw.
  c.run.definitionSnapshot.rewards.odds={Regular:65,Rare:25,Unique:10};
  c.region.missionRewardAdapter.nonce=()=>nonces[0];
  admitSharedRewards(c.region,c.run,[first]);
  const original=structuredClone(c.run.rewardV2.slots[first.legalId]);
  assert.equal(original.item.rarity,'Unique');
  delete c.run.definitionSnapshot.rewards.odds;

  c.run.rewardV2=JSON.parse(JSON.stringify(c.run.rewardV2));
  attachMissionRewardAdapter(c.region);
  c.region.missionRewardAdapter.nonce=()=>nonces[1];
  assert.equal(admitSharedRewards(c.region,c.run,[first]),false);
  admitSharedRewards(c.region,c.run,[late]);
  assert.deepEqual(c.run.rewardV2.slots[first.legalId],original);
  assert.equal(c.run.rewardV2.slots[late.legalId].item.rarity,'Rare');
  assert.notEqual(c.run.rewardV2.slots[late.legalId].item.id,original.item.id);
});
test('four audience slots seal once and only workers gain personal receipts; offline reconnect is automatic and idempotent',()=>{const c=fixture();admitSharedRewards(c.region,c.run,c.pilots);const sealed=structuredClone(c.run.rewardV2.slots['seat-2'].item);assert.equal(admitSharedRewards(c.region,c.run,[c.pilots[2]]),false);assert.deepEqual(c.run.rewardV2.slots['seat-2'].item,sealed);c.world.pilots.delete('p2');finalize(c);for(const p of [c.pilots[0],c.pilots[1],c.pilots[3]])assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(rangerQualified(c.pilots[0].account),true);assert.equal(rangerQualified(c.pilots[3].account),false);assert.equal(c.pilots[3].account.missionReceipts,undefined);c.world.pilots.set('p2',c.pilots[2]);assert.equal(collectSharedRewards(c.region,c.run,c.pilots[2]),true);assert.equal(collectSharedRewards(c.region,c.run,c.pilots[2]),false);for(const p of c.pilots){assert.equal(p.account.credits,220);assert.equal(p.account.sharedMissionReceipts.length,1);assert.equal(p.account.items.length,1);}assert.equal(c.pilots[2].account.items[0].id,sealed.id);assert.equal(new Set(c.pilots.map(p=>p.account.items[0].id)).size,4);assert.equal(admitSharedRewards(c.region,c.run,[{id:'late',account:{}}]),false);});
test('exact dock and full mass pay cash once, retain item, retry after space and late consent without second personal receipt',()=>{const c=fixture({kind:'dock',systemId:'epsilon',portId:'station',fallback:{systemId:'epsilon',portId:'surface'}}),p=c.pilots[0];admitSharedRewards(c.region,c.run,[p]);p.account.items=[{id:'ballast',category:'outfit',massKg:100000}];finalize(c);assert.equal(collectSharedRewards(c.region,c.run,p),false);assert.equal(p.account.credits,120);Object.assign(p,{docked:true,portId:'station'});assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.credits,220);assert.equal(p.account.items.length,1);assert.equal(sharedClaimView(c.region,c.run,p).item.status,'pending');p.account.items=[];assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.credits,220);assert.equal(p.account.items.length,1);c.run.members[0].consents.push('haven');assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.patrons.haven,true);assert.equal(p.account.missionReceipts.length,1);assert.equal(p.account.sharedMissionReceipts.length,1);assert.equal(collectSharedRewards(c.region,c.run,p),false);});
test('failed checkpoint rolls graph and live account back together',()=>{const c=fixture();admitSharedRewards(c.region,c.run,[c.pilots[0]]);finalize(c);assert.throws(()=>missionTransaction(c.region,()=>collectSharedRewards(c.region,c.run,c.pilots[0]),()=>{throw Error('disk');}),/disk/);assert.equal(c.pilots[0].account.credits,120);assert.equal(c.region.missionGraph.runs[0].rewardV2.frozen.claims['seat-0'].cashPaid,false);assert.equal(c.pilots[0].account.items,undefined);});
test('private seeds and item ids do not enter the own public pending view and v2 audience receipts do not qualify Ranger',()=>{const c=fixture(),p=c.pilots[2];admitSharedRewards(c.region,c.run,[p]);assert.equal(sharedClaimView(c.region,c.run,p),null);finalize(c);const v=sharedClaimView(c.region,c.run,p),json=JSON.stringify(v);assert.ok(!json.includes(c.run.rewardV2.seed));assert.ok(!json.includes(c.run.rewardV2.slots['seat-2'].nonce));assert.ok(!json.includes(c.run.rewardV2.slots['seat-2'].item.id));assert.equal(v.item.status,'pending');assert.equal(rangerQualified({missionReceipts:[{missionId:'ch5-objects-at-rest',outcome:'success',choices:['who'],policyVersion:2,worker:false}]}),false);assert.equal(rangerQualified({missionReceipts:[{missionId:'ch5-objects-at-rest',outcome:'success',choices:['who']}]}),true);});
test('item normalization preserves sealed identity rarity and rolled bonus',()=>{const c=fixture();admitSharedRewards(c.region,c.run,[c.pilots[0]]);const item=c.run.rewardV2.slots['seat-0'].item,updated=normalizeSharedRewardItem(item);assert.equal(updated.id,item.id);assert.equal(updated.rarity,item.rarity);assert.equal(updated.rolledBonus,item.rolledBonus);});


test('closed primary records only declared fallback, while unavailable fallback keeps claim pending',()=>{const c=fixture({kind:'dock',systemId:'epsilon',portId:'station',fallback:{systemId:'new_harbor',portId:'harbor'}}),p=c.pilots[0];admitSharedRewards(c.region,c.run,[p]);finalize(c);c.world.dockingClosed=true;const fallback=c.region.get('new_harbor');fallback.dockingClosed=true;assert.equal(collectSharedRewards(c.region,c.run,p),false);assert.match(sharedClaimView(c.region,c.run,p).requirement,/Both collection berths/);fallback.dockingClosed=false;assert.equal(collectSharedRewards(c.region,c.run,p),true);let view=sharedClaimView(c.region,c.run,p);assert.equal(view.finish.systemId,'new_harbor');assert.ok(view.finish.fallbackReason);assert.equal(p.account.credits,120);c.world.pilots.delete(p.id);fallback.pilots.set(p.id,p);Object.assign(p,{docked:true,portId:'harbor'});assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.credits,220);});

test('catalog refresh preserves sealed rarity and roll while adopting the new base stat',async()=>{const {hardwareGrades,hardwareInstance}=await import('./hardware-inventory.mjs');const grade=hardwareGrades().find(g=>g.rarity==='Rare'&&Number.isFinite(g.stat)&&Number.isFinite(g.rolledBonus));assert.ok(grade);const original={stat:grade.stat,rarity:grade.rarity,rolledBonus:grade.rolledBonus};try{const sealed=hardwareInstance(grade,'sealed-item');sealed.sharedRewardRoll={id:sealed.id,rarity:sealed.rarity,rolledBonus:sealed.rolledBonus,affixes:sealed.affixes};grade.stat+=20;grade.rolledBonus+=7;grade.rarity='Unique';const result=normalizeSharedRewardItem(sealed);assert.equal(result.id,'sealed-item');assert.equal(result.rarity,'Rare');assert.equal(result.rolledBonus,original.rolledBonus);assert.deepEqual(result.affixes,sealed.affixes,'the sealed boost list is kept');assert.equal(result.stat,original.stat+13);}finally{Object.assign(grade,original);}});

test('actor adjustment remains with admitted seat after leaving worker roster; no personal qualification follows',()=>{const c=fixture(),p=c.pilots[0];admitSharedRewards(c.region,c.run,[p]);c.run.rewardV2.slots['seat-0'].actorBonus=17;c.run.members=c.run.members.filter(m=>m.id!=='seat-0');finalize(c);assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.credits,237);assert.equal(p.account.missionReceipts,undefined);assert.equal(rangerQualified(p.account),false);});
test('late worker consent applies once even after departing the collection berth',()=>{const c=fixture({kind:'dock',systemId:'epsilon',portId:'station',fallback:{systemId:'epsilon',portId:'surface'}}),p=c.pilots[0];admitSharedRewards(c.region,c.run,[p]);finalize(c);Object.assign(p,{docked:true,portId:'station'});assert.equal(collectSharedRewards(c.region,c.run,p),true);Object.assign(p,{docked:false,portId:null});c.run.members[0].consents.push('haven');assert.equal(collectSharedRewards(c.region,c.run,p),true);assert.equal(p.account.patrons.haven,true);assert.equal(p.account.missionReceipts.length,1);assert.equal(p.account.sharedMissionReceipts.length,1);assert.equal(collectSharedRewards(c.region,c.run,p),false);});

test('readmitted existing seat retains sealed result after adapter restart while a late seat gets a distinct result',()=>{const c=fixture();admitSharedRewards(c.region,c.run,[c.pilots[0]]);const original=structuredClone(c.run.rewardV2.slots['seat-0']);attachMissionRewardAdapter(c.region);assert.equal(admitSharedRewards(c.region,c.run,[c.pilots[0]]),false);assert.deepEqual(c.run.rewardV2.slots['seat-0'],original);assert.equal(admitSharedRewards(c.region,c.run,[c.pilots[1]]),true);assert.notEqual(c.run.rewardV2.slots['seat-1'].nonce,original.nonce);assert.notEqual(c.run.rewardV2.slots['seat-1'].item.id,original.item.id);});

test('access-denial fallback is per recipient and mere distance never changes another claim',()=>{const c=fixture({kind:'dock',systemId:'new_harbor',portId:'harbor',fallback:{systemId:'epsilon',portId:'station'}}),[a,b]=c.pilots;admitSharedRewards(c.region,c.run,[a,b]);finalize(c);c.region.get('new_harbor').permit='haven';b.account.patrons={haven:true};Object.assign(a,{docked:true,portId:'station'});assert.equal(collectSharedRewards(c.region,c.run,a),true);assert.equal(a.account.credits,220);assert.equal(sharedClaimView(c.region,c.run,a).finish.systemId,'epsilon');assert.equal(collectSharedRewards(c.region,c.run,b),false);assert.equal(sharedClaimView(c.region,c.run,b).finish.systemId,'new_harbor');assert.equal(b.account.credits,120);});

test('training XP is frozen for present recipients and paid once across reconnect and retry',()=>{
  for(const [kind,chapter,expected] of [['campaign',1,75],['campaign',2,100],['campaign',3,125],['campaign',4,150],['campaign',5,175],['arc',5,60],['contract',5,40]]){
    const c=fixture(),[a,b]=c.pilots;Object.assign(c.run.definitionSnapshot,{kind,chapter});
    admitSharedRewards(c.region,c.run,[a,b]);finalize(c);
    c.world.pilots.delete(b.id);assert.equal(collectSharedRewards(c.region,c.run,a),true);
    assert.equal(a.account.training.xp,expected);assert.equal(a.account.missionResult.xp,expected);
    assert.equal(collectSharedRewards(c.region,c.run,a),false);assert.equal(a.account.training.xp,expected);
    c.world.pilots.set(b.id,b);assert.equal(collectSharedRewards(c.region,c.run,b),true);assert.equal(b.account.training.xp,expected);
  }
});
test('failed, replay and historical frozen claims do not award training XP',()=>{
  for(const mode of ['failure','replay','legacy']){
    const c=fixture(),p=c.pilots[0];c.run.definitionSnapshot.kind='campaign';admitSharedRewards(c.region,c.run,[p]);
    if(mode==='replay')c.region.trainingReplay=true;
    if(mode==='failure'){c.run.stage='failure';finalizeSharedRewards(c.region,c.run,c.finish);}else finalize(c);
    if(mode==='legacy'){delete c.run.rewardV2.frozen.claims['seat-0'].xp;delete c.run.rewardV2.frozen.claims['seat-0'].xpPaid;}
    collectSharedRewards(c.region,c.run,p);assert.equal(p.account.training?.xp??0,0,mode);
  }
});
test('training XP, chapter reset and payment flags roll back with a failed mission transaction',()=>{
  const c=fixture(),p=c.pilots[0];
  c.run.definitionSnapshot=missionDefinitions.find(m=>m.id==='ch3-shadow-dancing');
  c.run.definitionId=c.run.definitionSnapshot.id;
  admitSharedRewards(c.region,c.run,[p]);finalize(c);
  assert.throws(()=>missionTransaction(c.region,()=>collectSharedRewards(c.region,c.run,p),()=>{throw Error('disk');}),/disk/);
  assert.equal(p.account.training?.xp??0,0);assert.equal(c.region.missionGraph.runs[0].rewardV2.frozen.claims['seat-0'].xpPaid,false);
  assert.equal(trainingView(p.account).resets,0);
  const restored=c.region.missionGraph.runs[0];
  assert.equal(restored.rewardV2.frozen.claims[p.legalId].skillResetChapter,undefined);
  assert.ok(collectSharedRewards(c.region,restored,p));
  assert.equal(trainingView(p.account).resets,1);
});
