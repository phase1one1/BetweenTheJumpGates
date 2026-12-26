import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {poolMission,testPool} from './reward-pool-fixture.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {advanceMissionSystem,initializeMissionSystem,missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {alreadyHas,drawFromPool,gradeValue,noBetter,ownedEquipment,poolValue} from '../../packages/sim/reward-draw.mjs';
import {poolItem} from '../../packages/sim/reward-pool.mjs';
import {collectSharedRewards,sharedClaimCollectible} from '../../packages/sim/mission-shared-rewards.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {prizeValue} from '../../packages/sim/prize-hulls.mjs';
import {rewardLine} from '../../packages/sim/mission-brief.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const part=(id,itemId='own-'+id)=>hardwareInstance(grade(id),itemId);
const ballast=()=>({id:'ballast',category:'outfit',massKg:100000,name:'Ballast'});
function stage(definition=poolMission(),names=['a']){
  const region=createRegion(),world=region.get('epsilon');
  attachRewardLedger(region,Buffer.alloc(32,9));attachMissionRewardAdapter(region);
  const pilots=names.map(id=>{addPilot(world,id,'Pilot '+id);return Object.assign(world.pilots.get(id),{legalId:'seat-'+id,docked:true,portId:'station'});});
  region.missionOnline=new Set(pilots.map(pilot=>pilot.legalId));
  initializeMissionSystem(region,[definition]);
  const definitions=[definition],order=(pilot,fields)=>missionOrder(region,pilot,{runId:region.missionGraph.runs[0]?.id,runRevision:region.missionGraph.runs[0]?.revision,...fields},definitions);
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  for(const pilot of pilots.slice(1))order(pilot,{action:'join'});
  return {region,world,pilots,definitions,run:region.missionGraph.runs[0],order,finish:(choiceId='done')=>assert.ok(order(pilots[0],{action:'choose',choiceId}),region.missionGraph.notice)};
}
// What the server's mission engine does for every connected pilot on each pass (mission-engine.mjs).
const serve=c=>{advanceMissionSystem(c.region,.1,c.definitions);for(const pilot of c.pilots)if(c.region.missionOnline.has(pilot.legalId)&&sharedClaimCollectible(c.region,c.run,pilot))collectSharedRewards(c.region,c.run,pilot);};
const prizes=account=>(account.items??[]).filter(item=>item.id.startsWith('drop-'));

test('a list is checked against the catalogue: rows, fields, grades, hulls, duplicates and odds',()=>{
  const check=rewards=>validateMissionDefinitions([poolMission({rewards})]);
  check({pool:testPool});check({pool:testPool,poolFrom:'Zack',gearWhen:{flag:'pool.kept',equals:'yes'}});
  check({pool:testPool,rewardFamily:'reactor',gearWhen:{flag:'pool.kept',equals:'yes'}});
  const row=(change,rest=70)=>[{outfit:'regimePlating',grade:'Rare',odds:30,...change},{outfit:'capacitor',grade:'Rare',odds:rest}];
  for(const [pool,reason] of [[[],/1 to 6/],[Array.from({length:7},()=>testPool[0]),/1 to 6/],[row({},60),/not 100/],[row({odds:0}),/whole numbers/],[row({outfit:'nothing'}),/no public/],
    [row({outfit:'crystalReactor',grade:'Unique'}),/no public/],[row({grade:'Elite Unique'}),/grade must be/],[row({note:1}),/unknown reward pool field/],[row({outfit:'capacitor'}),/twice/],
    [[{hull:'white-star',odds:100}],/commission/],[[{hull:'vorlon-fighter',odds:100}],/permit/],[[{hull:'nothing',odds:100}],/unknown hull/]])assert.throws(()=>check({pool}),reason);
  assert.throws(()=>check({pool:testPool,rewardFamily:'reactor'}),/needs gearWhen/);
  assert.throws(()=>check({poolFrom:'Zack'}),/needs a pool/);
  assert.throws(()=>validateMissionDefinitions([{...poolMission(),policyVersion:undefined}]),/./);
});

test('the prize is drawn when the mission ends, from the gear of that moment, once',()=>{
  const c=stage(),[pilot]=c.pilots,account=pilot.account;
  assert.equal(c.run.rewardV2.slots['seat-a'].item,null,'nothing is chosen at accept');
  // Bought during the mission: only the ship is left on the list.
  account.items=[part('regimePlating_u'),part('heavyLauncher_u'),poolItem({outfit:'capacitor',grade:'Unique'},{id:'own-coil'})];
  const credits=account.credits;c.finish();
  const [prize]=prizes(account);
  assert.equal(prize.category,'certificate');assert.equal(prize.template,'thunderbolt');
  assert.equal(account.credits,credits+420);
  const shown=account.missionResult.items[0];
  assert.equal(shown.status,'received');assert.match(shown.prize.story,/quartermaster/);
  for(let i=0;i<3;i++)serve(c);
  assert.equal(prizes(account).length,1);assert.equal(account.credits,credits+420);
});

test('the same seed gives the same prize, whatever happens to the pilot’s connection',()=>{
  const c=stage(),[pilot]=c.pilots,slot=c.run.rewardV2.slots['seat-a'];
  c.run.stage='success';
  const draw=()=>c.region.missionRewardAdapter.drawPool(c.run,slot.nonce,pilot);
  assert.deepEqual(draw(),draw());
});

test('the removal rule: owned ships and orders, parts owned anywhere at the same or a better grade, and parts no better than the fitted one',()=>{
  const {region,pilots:[pilot]}=stage(),account=pilot.account;
  const has=(row,quality=0)=>{const owned=ownedEquipment(pilot,region),item=poolItem(row,{id:'x',quality});return alreadyHas(owned,item)||noBetter(owned,item);};
  assert.equal(has({hull:'meridian'}),true);assert.equal(has({hull:'aurora'}),false);
  account.parkedShips=[{id:'p',portId:'minbar-port',loadoutId:'aurora-standard'}];assert.equal(has({hull:'aurora'}),true,'a ship parked elsewhere');
  account.items=[poolItem({hull:'frazi'},{id:'o'})];assert.equal(has({hull:'frazi'}),true,'an order not used yet');
  // The hull's own guns and shield count, with no item record.
  assert.equal(has({outfit:'laserHead',grade:'Regular'}),true);assert.equal(has({outfit:'laserHead',grade:'Rare'}),false);
  assert.equal(has({outfit:'compactScreen',grade:'Regular'}),true,'53 against the courier shield’s 65');
  assert.equal(has({outfit:'latticeShield',grade:'Regular'}),false);
  assert.equal(has({outfit:'courierDrive',grade:'Regular'}),false,'better than a factory drive');
  const plate={outfit:'regimePlating',grade:'Rare'};
  assert.equal(has(plate),false);
  const places={
    'another port’s Bonded Storage':()=>{account.bondedStorage={version:1,revision:0,lastSeq:0,items:[part('regimePlating_r1')]};},
    'a delivery waiting at a port':()=>{account.rewardLedger={sequence:1,issued:{},pending:[{item:part('regimePlating_u')}]};},
    'the ship locker':()=>{account.items=[part('regimePlating_r3')];},
  };
  for(const [name,put] of Object.entries(places)){delete account.bondedStorage;delete account.rewardLedger;account.items=[];put();assert.equal(has(plate),true,name);}
  account.items=[part('regimePlating')];assert.equal(has(plate),false,'a lower grade does not count');
  // The White Star's own field is stronger than any shield on a list.
  Object.assign(pilot,{hullId:'white-star',loadoutId:'white-star-ranger'});account.items=[];
  assert.equal(has({outfit:'latticeShield',grade:'Unique'}),true);assert.equal(has({outfit:'houseReactor',grade:'Rare'}),false);
});

test('the odds of what is left scale up, over the whole range of the draw',()=>{
  const {region,pilots:[pilot]}=stage();pilot.account.items=[part('regimePlating_u')];
  const owned=ownedEquipment(pilot,region),count={},steps=600;
  for(let i=0;i<steps;i++){const {item}=drawFromPool(testPool,{pick:(i+.5)/steps,quality:.5,id:'x'},owned),key=item.baseOutfitId??item.template;count[key]=(count[key]??0)+1;}
  assert.deepEqual(count,{heavyLauncher:250,capacitor:250,thunderbolt:100});
});

test('a pilot who owns everything is paid the list’s value, computed from the catalogue',()=>{
  const c=stage(),[pilot]=c.pilots,account=pilot.account;
  account.items=[part('regimePlating_u'),part('heavyLauncher_u'),poolItem({outfit:'capacitor',grade:'Unique'},{id:'own-coil'}),poolItem({hull:'thunderbolt'},{id:'own-order'})];
  const value=poolValue(testPool),credits=account.credits;
  assert.equal(value,Math.round((30*gradeValue('regimePlating','Rare')+25*gradeValue('heavyLauncher','Rare')+25*gradeValue('capacitor','Rare')+10*gradeValue('regimePlating','Unique')+10*prizeValue('thunderbolt'))/100));
  assert.ok(gradeValue('regimePlating','Regular')<gradeValue('regimePlating','Rare')&&gradeValue('regimePlating','Rare')<gradeValue('regimePlating','Unique'));
  c.finish();
  assert.equal(prizes(account).length,0);assert.equal(account.credits,credits+420+value);
  assert.equal(account.missionResult.poolCredits,value);assert.equal(account.missionResult.credits,420+value);assert.equal(account.missionResult.items.length,0);
});

test('a full locker keeps the drawn part waiting; an order weighs nothing and always arrives',()=>{
  const heavy={pool:[{outfit:'regimePlating',grade:'Rare',odds:100}]},c=stage(poolMission({rewards:heavy})),[pilot]=c.pilots,account=pilot.account;
  account.items=[ballast()];c.finish();
  assert.equal(account.items.length,1);assert.equal(account.missionResult.items[0].status,'pending');
  const sealed=structuredClone(c.run.rewardV2.slots['seat-a'].item);
  account.items=[];serve(c);
  assert.deepEqual(account.items.map(item=>[item.id,item.outfitId]),[[sealed.id,sealed.outfitId]]);assert.equal(account.missionResult.items[0].status,'received');
  const s=stage(poolMission({rewards:{pool:[{hull:'aurora',odds:100}]}})),[full]=s.pilots;
  full.account.items=[ballast()];s.finish();
  assert.equal(prizes(full.account)[0].template,'aurora');
});

test('failure draws nothing, and gearWhen decides between a list, nothing and the family’s gift',()=>{
  const when={gearWhen:{flag:'pool.kept',equals:'yes'}},run=(rewards,choice,compact)=>{
    const c=stage(poolMission({rewards})),account=c.pilots[0].account;if(compact)(account.patrons??={}).compact=compact;
    return {c,account,end(){c.finish(choice);return prizes(account);}};
  };
  const pool=[{outfit:'railgun',grade:'Rare',odds:100}];
  assert.equal(run({pool},'lost').end().length,0);
  assert.equal(run({pool,...when},'done').end()[0].baseOutfitId,'railgun');
  assert.equal(run({pool,...when},'refused').end().length,0);
  const both={pool,rewardFamily:'reactor',odds:{Regular:0,Rare:100,Unique:0},...when};
  assert.match(run(both,'done').end()[0].baseOutfitId,/Reactor$/);
  assert.deepEqual(run(both,'refused').end().map(item=>item.baseOutfitId),['railgun']);
});

test('namedGear keeps its place: the pilot who obeyed gets the patron’s part, the one who refused draws from the list',()=>{
  const rewards={pool:[{outfit:'railgun',grade:'Rare',odds:100}],rewardFamily:'mixed',odds:{Regular:0,Rare:0,Unique:100},namedGear:{vorlon:'crystalReactor',shadow:'phaseDrive'},gearWhen:{flag:'pool.kept',equals:'yes'}};
  for(const [choice,expected] of [['done','crystalReactor'],['refused','railgun']]){
    const region=createRegion(),world=region.get('epsilon');attachRewardLedger(region,Buffer.alloc(32,9));attachMissionRewardAdapter(region);
    addPilot(world,'v','V');const pilot=Object.assign(world.pilots.get('v'),{legalId:'seat-v',docked:true,portId:'station'});pilot.account.patrons={compact:'vorlon'};
    const definition=poolMission({rewards});region.missionOnline=new Set(['seat-v']);initializeMissionSystem(region,[definition]);
    missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},[definition]);
    const run=region.missionGraph.runs[0];assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice},[definition]));
    assert.deepEqual(prizes(pilot.account).map(item=>item.baseOutfitId),[expected]);
  }
});

test('a wing: each pilot draws from their own gear, and the one who left gets theirs on return',()=>{
  const c=stage(poolMission(),['a','b']),[a,b]=c.pilots;
  // a owns everything but the ship; b owns everything but the capacitor.
  a.account.items=[part('regimePlating_u'),part('heavyLauncher_u'),poolItem({outfit:'capacitor',grade:'Unique'},{id:'own-coil'})];
  b.account.items=[part('regimePlating_u','b1'),part('heavyLauncher_u','b2'),poolItem({hull:'thunderbolt'},{id:'b3'})];
  const slots=structuredClone(c.run.rewardV2.slots);
  c.world.pilots.delete('b');c.region.missionOnline.delete('seat-b');
  c.finish();
  assert.equal(prizes(a.account)[0].template,'thunderbolt');
  const claim=c.run.rewardV2.frozen.claims['seat-b'];
  assert.equal(claim.pool,'due');assert.equal(claim.cashPaid,false);
  c.world.pilots.set('b',b);c.region.missionOnline.add('seat-b');
  serve(c);serve(c);
  assert.equal(c.run.rewardV2.slots['seat-b'].nonce,slots['seat-b'].nonce);
  assert.deepEqual(prizes(b.account).map(item=>item.template),['capacitor']);assert.equal(prizes(a.account).length,1);assert.equal(b.account.missionResults.length,1);
});

test('a replay draws nothing',()=>{
  const c=stage(),[pilot]=c.pilots;c.region.trainingReplay=true;c.finish();
  assert.equal(prizes(pilot.account).length,0);assert.equal(c.run.rewardV2.frozen.claims['seat-a'].pool,undefined);
});

test('a run accepted before its mission had a list finishes on its stored definition and sealed item, through a real save',()=>{
  const old=poolMission({rewards:{rewardFamily:'thrusters',odds:{Regular:0,Rare:100,Unique:0}}}),next={...poolMission(),version:2};
  const name='pool-save-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  const open=()=>{attachRewardLedger(region,Buffer.alloc(32,9));attachMissionRewardAdapter(region);};
  try{
    open();assert.ok(save.join(region,'one',key,'Pilot','meridian-courier'));let pilot=Object.assign(locate(region,'one').pilots.get('one'),{docked:true,portId:'station'});
    initializeMissionSystem(region,[old]);assert.ok(missionOrder(region,pilot,{action:'accept',missionId:old.id,offerRevision:region.missionGraph.worldRevision},[old]));
    const sealed=structuredClone(Object.values(region.missionGraph.runs[0].rewardV2.slots)[0].item);assert.equal(sealed.rarity,'Rare');
    save.leave(region,'one');save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);open();assert.ok(save.join(region,'two',key,'Pilot','meridian-courier'));pilot=Object.assign(locate(region,'two').pilots.get('two'),{docked:true,portId:'station'});
    initializeMissionSystem(region,[next]);const run=region.missionGraph.runs[0];assert.equal(run.definitionSnapshot.rewards.pool,undefined);
    assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'done'},[next]),region.missionGraph.notice);
    assert.deepEqual(prizes(pilot.account).map(item=>[item.id,item.outfitId]),[[sealed.id,sealed.outfitId]]);
    // The result's extra fields are plain data that a save keeps.
    save.leave(region,'two');save.close();save=openSortieSave(name);region=createRegion();save.restore(region);open();
    assert.ok(save.join(region,'three',key,'Pilot','meridian-courier'));assert.equal(prizes(locate(region,'three').pilots.get('three').account).length,1);
  }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});

test('the offer says kinds, never names, and never the condition',()=>{
  const line=rewards=>rewardLine({credits:420,...rewards});
  assert.equal(line({pool:testPool,poolFrom:'the Narn quartermaster'}),'420 cr per pilot + one thing from the Narn quartermaster: armor, a missile launcher, an auxiliary component or, if you’re lucky, a ship (chance decides)');
  for(const row of testPool)assert.ok(!line({pool:testPool}).toLowerCase().includes((row.outfit??row.hull).toLowerCase()));
  const c=stage(poolMission({rewards:{pool:testPool,gearWhen:{flag:'pool.kept',equals:'yes'}}})),view=missionSystemView(c.region,c.pilots[0],c.definitions);
  assert.ok(!JSON.stringify(view.offers??[]).includes('gearWhen'));
  assert.match(line({pool:testPool,gear:'depends'}),/^420 cr per pilot \+ maybe one thing: .*, depending on what you do$/);
});

test('an order parks the ship beside the pilot’s at any shipyard, with no licence, and is used once',()=>{
  for(const hull of ['thunderbolt','frazi','aurora']){
    const {pilots:[pilot]}=stage(),account=pilot.account,before={hull:pilot.hullId,credits:account.credits,id:account.activeShipId};
    account.items=[poolItem({hull},{id:'o1'}),part('railgun')];account.crates=1;
    serviceOrder(pilot,{id:1,action:'redeemCertificate',itemId:'o1'});
    assert.deepEqual({hull:pilot.hullId,credits:account.credits,id:account.activeShipId},before,'the pilot keeps flying the same ship');
    assert.equal(account.parkedShips.length,1);assert.equal(account.parkedShips[0].portId,'station');assert.match(account.receipt,/parked at this berth/);
    assert.deepEqual(account.items.map(item=>item.id),['own-railgun']);
    serviceOrder(pilot,{id:2,action:'redeemCertificate',itemId:'o1'});assert.equal(account.parkedShips.length,1);
    account.crates=0;serviceOrder(pilot,{id:3,action:'switchHull',shipId:account.parkedShips[0].id});
    assert.equal(pilot.hullId,hull);assert.ok(pilot.hull>0&&pilot.hull===pilot.maxHull);
  }
});
