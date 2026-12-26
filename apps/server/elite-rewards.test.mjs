import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import test from 'node:test';
import {ELITE_RARITY,eliteDesignOfItem,eliteDesigns} from '../../packages/sim/elite-uniques.mjs';
import {gearTemplates} from '../../packages/sim/loot-items.mjs';
import {rewardPresentationOdds,rewardOdds,shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {availableRegionalVaults,regionalVaults} from '../../packages/sim/regional-vaults.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {normalizeSharedRewardItem} from '../../packages/sim/mission-shared-rewards.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {attachRewardLedger,drawContainer,drawItem} from './reward-ledger.mjs';
import {openSortieSave,refreshItemStats,saveSeatKey} from './sortie-save.mjs';

const promotionEdge=Math.ceil(.95*2**24);
function rolls(percentile,design=0,promotion=promotionEdge,hardware=true){
  const bytes=Buffer.alloc(32,11);
  bytes.writeUInt32BE(Math.floor(percentile*2**32/100),0);
  bytes.writeUInt32BE(Math.floor(design*2**32),4);
  bytes[12]=hardware?255:0;
  bytes.writeUIntBE(promotion,13,3);
  return bytes;
}
const vault=shippingContainers.find(container=>container.id==='vault');

test('heavy boarding and Vault rewards carry fixed tracking turrets with independent Elite promotion',()=>{
  for(const draw of [bytes=>drawContainer(bytes,vault),bytes=>drawItem(bytes,{family:'boarding',key:'traffic-prize',captainTier:'champion',salvageRole:'heavy'})]){
    const reached=new Set();
    for(let i=0;i<200;i++){
      const ordinary=draw(rolls(99,i/200,promotionEdge-1));
      if(!['lumenTurret','gridTurret'].includes(ordinary.baseOutfitId))continue;
      reached.add(ordinary.baseOutfitId);
      assert.equal(ordinary.outfitId,ordinary.baseOutfitId+'_u');
      const promoted=draw(rolls(99,i/200));
      assert.equal(promoted.outfitId,ordinary.baseOutfitId+'_e');
      assert.equal(promoted.rarity,ELITE_RARITY);
    }
    assert.deepEqual(reached,new Set(['lumenTurret','gridTurret']));
  }
});

test('only the independent Elite gate changes a selected random Unique, and only for boarding salvage',()=>{
  const favour=generateMissionContracts('elite-provenance',2258,0).find(m=>m.contract.favour);
  const context={family:'boarding',key:'traffic-prize',captainTier:'champion',salvageRole:'freighter'};
  const base=drawItem(rolls(99,.5,promotionEdge-1),context);
  const elite=drawItem(rolls(99,.5),context);
  assert.equal(base.rarity,'Unique');
  assert.equal(elite.rarity,ELITE_RARITY);
  assert.equal(elite.baseOutfitId,base.baseOutfitId);
  assert.equal(elite.id,base.id);
  for(const percentile of [0,80]){
    assert.deepEqual(drawItem(rolls(percentile,.5,promotionEdge-1),context),drawItem(rolls(percentile,.5),context));
  }
  // No mission of any kind: story, side, contract, favour, or the plain default.
  for(const mission of [...missionDefinitions.filter(m=>m.rewards?.rewardFamily),...generateMissionContracts('elite-provenance',2258,0),favour,{id:'default',rewards:{}}])for(const compact of [undefined,'vorlon','shadow'])for(const hardware of [true,false]){
    const {rewardFamily,odds}=mission.rewards??{},draw=promotion=>drawItem(rolls(99.999,.5,promotion,hardware),{family:'mission',compact,rewardFamily,odds});
    assert.notEqual(draw(2**24-1).rarity,ELITE_RARITY,mission.id);assert.deepEqual(draw(2**24-1),draw(0),mission.id);
  }
  assert.deepEqual(rewardPresentationOdds(vault.odds),{Regular:0,Rare:85,Unique:14.25,[ELITE_RARITY]:.75});
  for(const [key,champion] of Object.entries(prizeChampions)){
    const prize={family:'boarding',key,compact:'vorlon',faction:'shadow'};
    const signature=gearTemplates.find(row=>row.namedId===champion.signatureId);
    for(const position of [0,.5,.999]){
      const ordinary=drawItem(rolls(99,position,promotionEdge-1),prize);
      const upgraded=drawItem(rolls(99,position),prize);
      assert.equal(ordinary.namedId,champion.signatureId);
      assert.equal(upgraded.eliteId,signature.template+'_e');
      assert.equal(upgraded.template,signature.template);
      assert.equal(upgraded.namedId,undefined);
    }
    assert.deepEqual(rewardPresentationOdds(rewardOdds(prize)),{Regular:60,Rare:32.5,Unique:7.125,[ELITE_RARITY]:.375});
  }
});

// No mission gives an Elite Unique, and no container or boarded hull class holds these four auxiliaries, so nothing gives their Elites today.
const unobtainable=['capacitor_e','focus_e','plunder-chance_e','regulator_e'];
test('the actual Vault, boarding and regional Vault pools make every approved Elite but four auxiliaries obtainable',()=>{
  const reached=new Set();
  function record(item,source){
    assert.equal(item.rarity,ELITE_RARITY,source);
    reached.add(item.eliteId);
  }
  for(let i=0;i<240;i++){
    const fraction=i/240;
    record(drawContainer(rolls(99,fraction),vault),'Vault');
    for(const compact of ['shadow','vorlon'])
      record(drawItem(rolls(99,fraction),{family:'boarding',key:'traffic-prize',captainTier:'champion',salvageRole:'freighter',compact}),'Compact boarding');
  }
  for(const key of Object.keys(prizeChampions))record(drawItem(rolls(99),{family:'boarding',key}),'Named champion');
  for(const lot of regionalVaults){
    const local=new Set();
    for(const [index,base] of lot.eliteBaseIds.entries()){
      const fraction=(index+.5)/lot.eliteBaseIds.length;
      const item=drawContainer(rolls(99,fraction),lot);
      assert.equal(item.baseOutfitId,base);
      local.add(item.eliteId);
      record(item,lot.id);
      assert.deepEqual(drawContainer(rolls(99,fraction,promotionEdge-1),lot),drawContainer(rolls(99,fraction,promotionEdge-1),vault));
      assert.deepEqual(drawContainer(rolls(80,fraction),lot),drawContainer(rolls(80,fraction),vault));
    }
    assert.equal(local.size,lot.eliteBaseIds.length,lot.id);
  }
  assert.deepEqual([...reached].sort(),eliteDesigns.map(design=>design.id).filter(id=>!unobtainable.includes(id)).sort());
});

test('Elite refresh validates stored identity and preserves trusted provenance and finite cooldown',()=>{
  const original=drawContainer(rolls(99),vault);
  const item={...original,name:'Outdated name',acquisition:'Vault · New Harbor',eliteCooldownSeconds:1};
  refreshItemStats(item);
  assert.deepEqual(item,{...original,acquisition:'Vault · New Harbor',eliteCooldownSeconds:1});
  for(const corrupt of [{eliteId:'unknown_e'},{baseOutfitId:'laserHead'===original.baseOutfitId?'pulseHead':'laserHead'}]){
    const malformed={...item,...corrupt};
    assert.equal(normalizeSharedRewardItem(malformed),null);
    refreshItemStats(malformed);
    assert.equal(malformed.id,item.id);
    assert.equal(eliteDesignOfItem(malformed),undefined);
    assert.equal(malformed.tradeable,false);
  }
  const damaged={...item,eliteCooldownSeconds:Infinity};
  assert.equal(normalizeSharedRewardItem(damaged).eliteCooldownSeconds,undefined);
  refreshItemStats(damaged);
  assert.equal(damaged.eliteCooldownSeconds,undefined);
  assert.ok(eliteDesignOfItem(damaged));
  const contradictory={...item,rarity:'Rare',sharedRewardRoll:{id:item.id,rarity:ELITE_RARITY}};
  assert.equal(normalizeSharedRewardItem(contradictory),null);
});

test('regional Vaults enforce their real berths, permits and original hull unlocks at purchase',()=>{
  const region=createRegion();
  attachRestrictedSystems(region);
  attachRewardLedger(region,Buffer.alloc(32,26));
  const ranger={missionReceipts:[{missionId:'ch5-fall',outcome:'success',policyVersion:2,worker:true,choices:['who']}]};
  const cases=[
    ['vault-survey-freight','new_harbor','harbor',{},'epsilon','station'],
    ['vault-ranger','minbar','minbar-port',ranger],
    ['vault-nial','minbar','minbar-port',{missionLicenses:{minbar:4},training:{xp:pilotTrainingXpForLevel(10)}}],
    ['vault-interface','minbar','minbar-port',{missionLicenses:{minbar:2}}],
    ['vault-vorlon','vorlon_homeworld','vorlon_homeworld-port',{patrons:{compact:'vorlon'}}],
    ['vault-technomage','outer_veil','outer_veil-port',{patrons:{haven:true}}],
  ];
  for(const [containerId,system,portId,unlock,deniedSystem=system,deniedPort=portId] of cases){
    const p={id:containerId,docked:true,portId:deniedPort,account:{credits:10000,lastOrder:0}};
    const order=(id,world)=>serviceOrder(p,{action:'buyContainer',id,containerId,containerSequence:0},world);
    assert.ok(!availableRegionalVaults(p).some(lot=>lot.id===containerId));
    order(1,region.get(deniedSystem));
    assert.equal(p.account.credits,10000);
    Object.assign(p.account,unlock);p.portId=portId;
    assert.ok(availableRegionalVaults(p).some(lot=>lot.id===containerId));
    order(2,region.get(system));
    assert.equal(p.account.credits,5000,p.account.receipt);
    assert.equal(p.account.lastContainer.containerId,containerId);
    order(3,region.get(system));
    assert.equal(p.account.items.length,1);
  }
});

test('a sealed Elite and an already sealed ordinary item survive version 7 reopen and claim once',()=>{
  const saveName='elite-claim-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(saveName),region=createRegion();
  function join(id){
    assert.ok(save.join(region,id,key,'Elite claim','gantry-standard'));
    return locate(region,id).pilots.get(id);
  }
  function prizeSecret(pilot,key,sequence,wanted){
    const event={family:'boarding',key};
    const seed=JSON.stringify([pilot.legalId||pilot.id,key,event.family,sequence]);
    for(let n=0;n<5000;n++){
      const secret=Buffer.alloc(32);
      secret.writeUInt32BE(n);
      const bytes=createHmac('sha256',secret).update('gear-v2').update(seed).digest();
      if(drawItem(bytes,event).rarity===wanted)return secret;
    }
    assert.fail('No deterministic prize seed for '+wanted);
  }
  try{
    let pilot=join('initial'),world=locate(region,pilot.id);
    const first={key:'broken-tooth-prize',family:'boarding',title:'Broken Tooth',destination:'station',defer:true};
    const second={...first,key:'salt-jackal-prize',title:'Salt Jackal'};
    attachRewardLedger(region,prizeSecret(pilot,first.key,1,'Unique'));
    world.sealLoot(pilot,first);
    attachRewardLedger(region,prizeSecret(pilot,second.key,2,ELITE_RARITY));
    const elite=world.sealLoot(pilot,second);
    elite.eliteCooldownSeconds=1;
    const shared={...elite,sharedRewardRoll:{id:elite.id,rarity:ELITE_RARITY}};
    assert.deepEqual(normalizeSharedRewardItem(shared),shared);
    const sealed=structuredClone(pilot.account.rewardLedger.pending);
    save.commit(region);save.close();
    save=openSortieSave(saveName);region=createRegion();save.restore(region);
    attachRewardLedger(region,Buffer.alloc(32,253));
    pilot=join('returned');world=locate(region,pilot.id);
    assert.deepEqual(pilot.account.rewardLedger.pending,sealed);
    assert.equal(world.sealLoot(pilot,second),undefined);
    Object.assign(pilot,{docked:true,portId:'station'});
    world.claimLoot(pilot);world.claimLoot(pilot);
    for(const claim of sealed)assert.deepEqual(pilot.account.items.filter(item=>item.id===claim.item.id),[claim.item]);
    assert.equal(pilot.account.rewardLedger.pending.length,0);
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+saveName+'.sqlite',import.meta.url));
  }
});
