import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import test from 'node:test';
import {addPilot,setInput,tick} from '../../packages/sim/flight.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {gearTemplates,lootStat} from '../../packages/sim/loot-items.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {createRegion,regionalState} from '../../packages/sim/regional.mjs';
import {attachRewardLedger,drawItem,drawWarrant} from './reward-ledger.mjs';
import {auxiliaryRewardPool,rewardOdds} from '../../packages/sim/loot-sources.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

function bytesAt(rarityPick,templatePick=0,statPick=0) {
  const bytes=Buffer.alloc(32);
  bytes.writeUInt32BE(rarityPick,0);
  bytes.writeUInt32BE(templatePick,4);
  bytes.writeUInt32BE(statPick,8);
  return bytes;
}
const edge=probability=>Math.ceil(probability*2**32);

test('every crew tier has exact Rare and Unique boundaries, including half percentages',()=>{
  for(const [captainTier,Regular,Rare,Unique] of [
    ['green',92,8,0],['standard',84,15.5,.5],['veteran',78,20.5,1.5],['elite',71,26,3],['champion',63,32,5],
  ]){
    const event={family:'boarding',key:'procedural-prize',captainTier};
    assert.deepEqual(rewardOdds(event),{Regular,Rare,Unique});
    assert.equal(Regular+Rare+Unique,100);
    const rareAt=edge(Regular/100),uniqueAt=edge((Regular+Rare)/100);
    assert.equal(drawItem(bytesAt(rareAt-1),event).rarity,'Regular',captainTier);
    assert.equal(drawItem(bytesAt(rareAt),event).rarity,'Rare',captainTier);
    assert.equal(drawItem(bytesAt(uniqueAt-1),event).rarity,'Rare',captainTier);
    if(Unique>0)assert.equal(drawItem(bytesAt(uniqueAt),event).rarity,'Unique',captainTier);
  }
});

test('exact exclusive mission-odds boundaries; auxiliary Rare bonuses and general Unique signatures retain fixed ratings',()=>{
  const mission=rewardOdds(),missionRare=mission.Regular/100,missionUnique=(mission.Regular+mission.Rare)/100;
  assert.deepEqual(mission,{Regular:65,Rare:30,Unique:5});
  assert.equal(drawItem(bytesAt(edge(missionRare)-1)).rarity,'Regular');
  assert.equal(drawItem(bytesAt(edge(missionRare))).rarity,'Rare');
  assert.equal(drawItem(bytesAt(edge(missionUnique)-1)).rarity,'Rare');
  assert.equal(drawItem(bytesAt(edge(missionUnique))).rarity,'Unique');
  for (const [index,template] of gearTemplates.entries()) {
    const pick=edge(index/gearTemplates.length);
    const regular=drawItem(bytesAt(0,pick));
    const rare=drawItem(bytesAt(edge(missionRare),pick,2**32-1));
    assert.equal(regular.template,template.template);
    for (const item of [regular,rare]) {
      assert.equal(item.template,regular.template);
      assert.equal(item.baseName,regular.name);
      assert.equal(item.baseStat,regular.stat);
    }
    // Top Rare step per template; plunder-chance is [1,2,4] by owner decision 1ebc499 (boarding upgrades), the rest [3,4,5].
    const topRare=template.quality.rareBonuses.at(-1);
    assert.equal(rare.rolledBonus,topRare);
    assert.equal(rare.stat,regular.stat+topRare);
  }
  const pool=auxiliaryRewardPool('Unique');
  for(const [index,template] of pool.entries()){
    const pick=edge(index/pool.length),unique=drawItem(bytesAt(edge(missionUnique),pick));
    assert.equal(unique.name,template.uniqueName);assert.equal(unique.namedId,template.namedId);
    assert.deepEqual(unique,drawItem(bytesAt(edge(missionUnique),pick,2**32-1)));
    assert.equal(unique.stat,template.baseStat+template.quality.uniqueBonus);
  }
});

test('new favour tables halve random Uniques while pinned and guaranteed mission tables keep their odds',()=>{
  const favour=generateMissionContracts('rarity-test',2258,0).find(definition=>definition.contract.favour);
  const {rewardFamily,odds}=favour.rewards;
  const current={rewardFamily,odds};
  assert.deepEqual(odds,{Regular:55,Rare:40,Unique:5});
  assert.equal(drawItem(bytesAt(edge(.55)-1),current).rarity,'Regular');
  assert.equal(drawItem(bytesAt(edge(.55)),current).rarity,'Rare');
  assert.equal(drawItem(bytesAt(edge(.95)-1),current).rarity,'Rare');
  assert.equal(drawItem(bytesAt(edge(.95)),current).rarity,'Unique');
  const pinned={rewardFamily,odds:{Regular:55,Rare:35,Unique:10}};
  assert.equal(drawItem(bytesAt(edge(.90)),pinned).rarity,'Unique');
  for(const id of ['ch4-into-the-fire','ch5-movements','side-remembrance']){
    const rewards=missionDefinitions.find(definition=>definition.id===id).rewards;
    assert.deepEqual(rewards.odds,{Regular:0,Rare:0,Unique:100},id);
    assert.equal(drawItem(bytesAt(0),rewards).rarity,'Unique',id);
  }
});

test('elite warrant is a separate event bonus and a saved pity counter cannot override the gear tier',()=>{
  assert.ok(drawWarrant(bytesAt(edge(.05)-1)));
  assert.equal(drawWarrant(bytesAt(edge(.05))),undefined);
  const secret=Buffer.alloc(32),region=createRegion(),world=region.get('epsilon');
  attachRewardLedger(region,secret);
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  pilot.account.rewardLedger={sequence:0,issued:{},pending:[],pity:{mission:99,boarding:99}};
  let key;
  for (let index=0;index<1000;index++) {
    const candidate='elite-'+index;
    const seed=JSON.stringify([pilot.id,candidate,'mission',1]);
    const draw=domain=>createHmac('sha256',secret).update(domain).update(seed).digest();
    if (drawItem(draw('gear-v2')).rarity==='Regular' && drawWarrant(draw('warrant-v2'))) {key=candidate;break;}
  }
  assert.ok(key);
  const event={key,destination:'station',title:'Elite assignment',elite:true};
  world.sealLoot(pilot,event);
  world.sealLoot(pilot,event);
  const {sequence,pending,pity}=pilot.account.rewardLedger;
  assert.equal(sequence,1);
  assert.equal(pending.length,2);
  assert.equal(pending[0].item.rarity,'Regular');
  assert.equal(pending[1].item.category,'certificate');
  assert.notEqual(pending[0].item.id,pending[1].item.id);
  assert.deepEqual(pity,{mission:99,boarding:99});
  const expected=pending.map(claim=>({id:claim.item.id,title:claim.title}));
  Object.assign(pilot,{docked:true,portId:'station'});
  world.claimLoot(pilot);
  world.claimLoot(pilot);
  assert.deepEqual(pilot.account.lastLootDelivery,expected);
  assert.equal(pilot.account.items.length,2);
});

test('boarding rolls select the captured champion signature and keep ordinary prizes off champion signatures',()=>{
  const champion=rewardOdds({family:'boarding',key:'salt-jackal-prize'}),championRare=champion.Regular/100,championUnique=(champion.Regular+champion.Rare)/100;
  assert.deepEqual(champion,{Regular:60,Rare:32.5,Unique:7.5});
  const ordinaryOdds=rewardOdds({family:'boarding',key:'contact-harbor-7'}),ordinaryRare=ordinaryOdds.Regular/100,ordinaryUnique=(ordinaryOdds.Regular+ordinaryOdds.Rare)/100;
  for(const [key,namedId] of [['salt-jackal-prize','redshift-drive-governor'],['broken-tooth-prize','spur-ghostscreen-relay']]) {
    const context={family:'boarding',key};
    assert.equal(drawItem(bytesAt(edge(championRare)-1),context).rarity,'Regular');
    assert.equal(drawItem(bytesAt(edge(championRare)),context).rarity,'Rare');
    assert.equal(drawItem(bytesAt(edge(championUnique)-1),context).rarity,'Rare');
    for(const variant of [0,255]) {
      const bytes=bytesAt(edge(championUnique),0xffffffff);
      bytes[12]=variant;
      const item=drawItem(bytes,context);
      assert.equal(item.rarity,'Unique');
      assert.equal(item.namedId,namedId);
      assert.equal(item.tradeable,true);
      const ordinary={family:'boarding',key:'contact-harbor-7'};
      assert.equal(drawItem(bytesAt(edge(ordinaryRare)-1),ordinary).rarity,'Regular');
      assert.equal(drawItem(bytesAt(edge(ordinaryRare)),ordinary).rarity,'Rare');
      assert.equal(drawItem(bytesAt(edge(ordinaryUnique)-1,0xffffffff),ordinary).rarity,'Rare');
      // Ordinary standard crews may now roll Unique (owner 2026-12-05), but never a captured champion's signature.
      const top=drawItem(bytesAt(0xffffffff),ordinary);
      assert.equal(top.rarity,ordinaryOdds.Unique>0?'Unique':'Rare');
      assert.notEqual(top.namedId,namedId);
    }
    // G'Kar's extra draw appends this suffix and still uses the ordinary fallback for an authored prize without a tier.
    const extra={family:'boarding',key:key+'|prize-crew'};
    assert.equal(drawItem(bytesAt(edge(.995)-1),extra).rarity,'Rare');
    const item=drawItem(bytesAt(edge(.995)),extra);
    assert.equal(item.rarity,'Unique');
    assert.notEqual(item.namedId,namedId);
  }
});

test('only the pilot’s own compact equipment can enter a quest Unique hardware roll',()=>{
  for(const [compact,expected] of [['vorlon',['crystalReactor','sheathShield']],['shadow',['phaseDrive']],[undefined,[]]]) {
    const licensed=new Set();
    for(let pick=0;pick<128;pick++) {
      const bytes=bytesAt(edge(.98),edge(pick/128));
      bytes[12]=255;
      const item=drawItem(bytes,{compact});
      if(item.permit) {
        assert.equal(item.permit,compact);
        assert.equal(item.rarity,'Unique');
        licensed.add(item.outfitId);
      }
    }
    assert.deepEqual([...licensed].sort(),expected);
  }
});

test('saved named gear upgrades to its fixed signature and other sealed rolls keep their original stats',t=>{
  const name='loot-test-'+randomBytes(6).toString('hex'),key=saveSeatKey('ab'.repeat(32));
  const filename=new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
  let save=openSortieSave(name);
  t.after(()=>{save.close();unlinkSync(filename);});
  let region=createRegion();attachRewardLedger(region,Buffer.alloc(32,11));save.restore(region);
  save.join(region,'first',key,'Pilot','meridian-courier');
  let world=region.get('epsilon'),pilot=world.pilots.get('first');
  const earned={id:'old-coil',name:'Wayfarer Lifeline Coil',namedId:'wayfarer-lifeline-coil',template:'capacitor',
    category:'outfit',rarity:'Rare',stat:18,tradeable:true};
  const sealed={id:'old-screen',name:'Screen charge relay',template:'screen',category:'outfit',rarity:'Epic',stat:13,tradeable:true};
  pilot.account.items=[earned];
  pilot.account.installedItemId=earned.id;
  pilot.account.wayfarerSignal=true;
  Object.assign(world.objective,{stage:'complete',choice:'rescue'});
  pilot.account.rewardLedger={sequence:1,issued:{'test-mission':1},pity:{mission:4,boarding:2},pending:[
    {sequence:1,key:'test-mission',destination:'station',title:'Reward flight',item:sealed,version:1}]};
  const state=regionalState(region,'first');
  assert.equal(JSON.stringify(state).includes(sealed.id),false);
  save.leave(region,'first');save.close();

  region=createRegion();attachRewardLedger(region,Buffer.alloc(32,33));save=openSortieSave(name);save.restore(region);
  save.join(region,'second',key,'Pilot','meridian-courier');world=region.get('epsilon');pilot=world.pilots.get('second');
  const restored={...earned,rarity:'Unique',baseName:'Capacitor recovery coil',baseStat:8,signatureBonus:13,rolledBonus:0,stat:21};
  assert.equal(lootStat(pilot,'capacitor'),restored.stat/100);
  function land(id,seq) {
    const site=world.sites.find(s=>s.id===id);
    Object.assign(pilot,{docked:false,portId:null,x:site.x,y:site.y,z:site.z});
    setInput(world,pilot.id,{seq,interact:false});tick(world,1/30);
    setInput(world,pilot.id,{seq:seq+1,interact:true});tick(world,1/30);
  }
  land('surface',10);assert.deepEqual(pilot.account.items,[restored]);
  land('station',12);assert.deepEqual(pilot.account.items,[restored,sealed]);
  world.claimLoot(pilot);assert.equal(pilot.account.items.length,2);
  serviceOrder(pilot,{id:1,action:'fitItem',itemId:sealed.id});assert.equal(lootStat(pilot,'screen'),.13);
  serviceOrder(pilot,{id:2,action:'storeItem',itemId:sealed.id});assert.equal(lootStat(pilot,'screen'),0);
  const warrant=drawWarrant(bytesAt(0,2**32-1));
  pilot.account.items.push(warrant);serviceOrder(pilot,{id:3,action:'redeemCertificate',itemId:warrant.id});
  assert.equal(pilot.hullId,warrant.template);assert.equal(pilot.account.credits,120);assert.equal(pilot.account.items.length,2);
  serviceOrder(pilot,{id:4,action:'redeemCertificate',itemId:warrant.id});assert.equal(pilot.account.items.length,2);
});

test('installed speed, screen and capacitor components modify their actual tick behavior',()=>{
  const world=createRegion().get('new_harbor');
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  // Measure recharge in clear space, outside station or traffic collision delays.
  Object.assign(pilot,{x:2500,y:1800,z:600});
  function fit(item) {
    pilot.account.items=[{id:'fit',...item}];
    pilot.account.installedItemId='fit';
  }
  tick(world,1/30);
  const {ratedAcceleration,speedLimit}=pilot;
  fit({template:'drive-speed',stat:9});
  tick(world,1/30);
  assert.equal(pilot.speedLimit,speedLimit*1.09);
  assert.equal(pilot.ratedAcceleration,ratedAcceleration);
  fit({template:'capacitor',stat:20});
  pilot.capacitor=0;
  tick(world,1/30);
  assert.ok(Math.abs(pilot.capacitor-(5+15*pilot.weaponPower)*1.20/30)<1e-10);
  pilot.shield=0;
  tick(world,1/30);
  const unmodifiedShieldGain=pilot.shield;
  assert.ok(unmodifiedShieldGain>0);
  fit({template:'screen',stat:19});
  pilot.shield=0;
  tick(world,1/30);
  assert.ok(Math.abs(pilot.shield-unmodifiedShieldGain*1.19)<1e-10);
});

test('boarding hardware matches the work of the ship at every rarity',()=>{
  const samples=new Map();
  for(const role of ['freighter','runner','survey','heavy','fighter']){
    const baseIds=new Set();
    for(const rarity of [.1,.75,.99]){
      for(let slot=0;slot<32;slot++){
        const item=drawItem(bytesAt(edge(rarity),edge(slot/32)),{family:'boarding',captainTier:'champion',salvageRole:role,key:'traffic-42'});
        assert.equal(item.template,'hardware');
        assert.equal(item.rarity,rarity===.99?'Unique':rarity===.75?'Rare':'Regular');
        assert.ok(item.tradeable);
        baseIds.add(item.baseOutfitId);
      }
    }
    samples.set(role,baseIds);
  }
  assert.ok(samples.get('freighter').has('courierDrive'));
  assert.ok(!samples.get('freighter').has('heavyLauncher'));
  assert.ok(samples.get('heavy').has('heavyLauncher'));
  assert.ok(samples.get('runner').has('listeningArray'));
  assert.ok(samples.get('survey').has('surveyLance'));
  assert.ok(samples.get('fighter').has('pulseHead'));
});
