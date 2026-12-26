import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createRegion,joinRegion,locate} from '../../packages/sim/regional.mjs';
import {portById,serviceOrder} from '../../packages/sim/port-services.mjs';
import {shippingContainers,containerPool,rewardFamilyPool,rewardOdds,rewardFamilies,rewardPresentationOdds} from '../../packages/sim/loot-sources.mjs';
import {attachRewardLedger,drawContainer,drawItem} from './reward-ledger.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createExchange} from './exchange.mjs';
import {bondedStorageOrder} from '../../packages/sim/bonded-storage.mjs';
import {bondedStorageConfig,validBondedStorage} from '../../packages/sim/bonded-storage-state.mjs';
import {gradeIdOf} from '../../packages/sim/item-affixes.mjs';

function bytes(percentile,design=0,bonus=0){const b=Buffer.alloc(32);b.writeUInt32BE(Math.min(2**32-1,Math.ceil(percentile*2**32/100)),0);b.writeUInt32BE(Math.floor(design*2**32),4);b.writeUInt32BE(Math.floor(bonus*2**32),8);return b;}
const order=(pilot,world,id,containerId='bonded',containerSequence=pilot.account.containerSequence ?? 0)=>serviceOrder(pilot,{id,action:'buyContainer',containerId,containerSequence},world);

test('shipping tiers have exact rarity boundaries and every design/grade remains real tradeable equipment',()=>{
  const bases=containerPool();assert.ok(bases.length>=20);
  assert.equal(new Set(bases.map(item=>item.id)).size,bases.length);
  const expected={bonded:{Regular:70,Rare:29,Unique:1},priority:{Regular:35,Rare:60,Unique:5},vault:{Regular:0,Rare:85,Unique:15}};
  for(const tier of shippingContainers){
    assert.deepEqual(tier.odds,expected[tier.id]);
    assert.equal(tier.odds.Regular+tier.odds.Rare+tier.odds.Unique,100);
    for(const [point,rarity] of [[0,tier.odds.Regular?'Regular':'Rare'],[tier.odds.Regular,'Rare'],[tier.odds.Regular+tier.odds.Rare,'Unique'],[99.999,'Unique']]){
      const item=drawContainer(bytes(point),tier);assert.equal(item.rarity,rarity);
    }
    const justBelow=bytes(tier.odds.Regular+tier.odds.Rare);
    justBelow.writeUInt32BE(justBelow.readUInt32BE(0)-1,0);
    assert.equal(drawContainer(justBelow,tier).rarity,'Rare');
    for(const rarity of ['Regular','Rare','Unique']){
      const pool=rewardFamilyPool(rarity);
      assert.equal(pool.length,bases.length*(rarity==='Rare'?3:1));
      assert.ok(pool.every(item=>!item.permit && bases.some(base=>base.id===item.baseOutfitId)));
    }
  }
  assert.ok(bases.every(base=>!['drive-speed','screen','focus'].includes(base.id)),'Authored auxiliary signatures are excluded.');
  for(const family of Object.keys(rewardFamilies).filter(family=>!['mixed','auxiliary'].includes(family)))
    for(const percentile of [0,81,99]){
      const item=drawItem(bytes(percentile),{rewardFamily:family});
      assert.ok(rewardFamilyPool(item.rarity,family).some(grade=>grade.id===gradeIdOf(item.outfitId)));
    }
  assert.throws(()=>drawItem(bytes(0),{rewardFamily:'invented'}),/Unknown/);
  assert.throws(()=>rewardOdds({odds:{Regular:99,Rare:0,Unique:0}}),/Invalid/);
});

test('shipping purchase validates funds, dealer, warrants, request sequence and rolls back failed storage',()=>{
  const region=createRegion();let shouldFail=false,commits=0;
  attachRewardLedger(region,Buffer.alloc(32,7),()=>{if(shouldFail)throw Error('storage unavailable');commits++;});
  const world=region.get('epsilon');
  const p={id:'buyer',docked:true,portId:'station',account:{credits:599,lastOrder:0}};
  order(p,world,1);assert.equal(p.account.credits,599);assert.equal(p.account.items,undefined);
  p.account.credits=10000;order(p,world,2,'invented');assert.equal(p.account.credits,10000);
  p.account.localHeat={epsilon:2};order(p,world,3);assert.equal(p.account.credits,10000);
  p.account.localHeat={};p.docked=false;order(p,world,4);assert.equal(p.account.lastOrder,3);
  p.docked=true;order(p,world,4);const item=structuredClone(p.account.items[0]);
  assert.equal(p.account.credits,9400);assert.equal(p.account.containerSequence,1);assert.equal(commits,1);
  order(p,world,4,'bonded',0);order(p,world,5,'bonded',0);order(p,world,6,'vault',0);
  assert.equal(p.account.credits,9400);assert.equal(p.account.items.length,1);assert.deepEqual(p.account.lastContainer.item,item);
  shouldFail=true;order(p,world,7,'priority',1);
  assert.equal(p.account.credits,9400);assert.equal(p.account.items.length,1);assert.equal(p.account.containerSequence,1);
  assert.match(p.account.receipt,/No credits were charged/);
  shouldFail=false;order(p,world,8,'priority',1);
  assert.equal(p.account.credits,7600);assert.equal(p.account.items.length,2);assert.equal(p.account.containerSequence,2);
});

test('old SQLite pilot gains containers without reset; durable debit, item, reveal and retry fence reopen together',()=>{
  const name='container-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  // Two random outfits can exceed a courier's real storage mass. Use a salvage
  // hull that can store even two of the heaviest eligible 710 kg components.
  const join=id=>{assert.ok(save.join(region,id,key,'Dock buyer','gantry-standard'));const p=locate(region,id).pilots.get(id);Object.assign(p,{docked:true,portId:'station'});return p;};
  try{
    let p=join('first');p.account.credits=6200;p.account.oldQuestFlag='preserved';
    attachRewardLedger(region,Buffer.alloc(32,6),()=>save.commit(region));
    order(p,region.get('epsilon'),1,'vault',0);
    const item=structuredClone(p.account.items[0]);assert.equal(p.account.credits,1200);
    // The purchase itself already committed; do not rely on leave/periodic saves.
    save.close();region=createRegion();save=openSortieSave(name);save.restore(region);
    attachRewardLedger(region,Buffer.alloc(32,99),()=>save.commit(region));p=join('returned');
    assert.equal(p.account.credits,1200);assert.equal(p.account.oldQuestFlag,'preserved');
    assert.deepEqual(p.account.items.find(entry=>entry.id===item.id),item);
    assert.deepEqual(p.account.lastContainer.item,item);
    order(p,region.get('epsilon'),2,'vault',0);assert.equal(p.account.credits,1200);assert.equal(p.account.items.length,1);
    order(p,region.get('epsilon'),3,'bonded',1);assert.equal(p.account.credits,600);assert.equal(p.account.items.length,2);
  }finally{save.close();unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));}
});

test('a revealed container item moves once through the ordinary two-pilot trade table; receipt grants no second item',()=>{
  const region=createRegion();for(const id of ['buyer','friend'])joinRegion(region,id,id);
  attachRewardLedger(region,Buffer.alloc(32,8));const world=region.get('epsilon');
  const buyer=world.pilots.get('buyer'),friend=world.pilots.get('friend');
  for(const p of [buyer,friend])Object.assign(p,{docked:true,portId:'station'});
  buyer.account.credits=700;order(buyer,world,1);const item=structuredClone(buyer.account.items[0]);
  const exchange=createExchange(region),seq={buyer:0,friend:0};
  const send=(id,action,fields={})=>{const deal=exchange.view(id);exchange.order(id,{action,id:deal?.id,revision:deal?.revision,seq:++seq[id],...fields});};
  assert.equal(exchange.hail('buyer','pilots','friend').ok,true);send('friend','accept-invite');
  send('buyer','revise',{give:{itemIds:[item.id]}});send('buyer','approve');send('friend','approve');
  assert.equal(buyer.account.items.length,0);assert.deepEqual(friend.account.items,[item]);
  assert.deepEqual(buyer.account.lastContainer.item,item);
  assert.equal(exchange.hail('buyer','pilots','friend').ok,true);send('friend','accept-invite');
  send('buyer','revise',{give:{itemIds:[item.id]}});assert.deepEqual(exchange.view('buyer').give.items,[]);
});

test('a container item that does not fit the ship locker goes to Bonded Storage, charged once, and behaves as stored gear',()=>{
  const region=createRegion();let shouldFail=false;
  attachRewardLedger(region,Buffer.alloc(32,5),()=>{if(shouldFail)throw Error('storage unavailable');});
  joinRegion(region,'small','small');
  const world=region.get('epsilon'),p=world.pilots.get('small');
  Object.assign(p,{docked:true,portId:'station'});
  const ballast={id:'ballast',massKg:100000,category:'outfit'};
  p.account.items=[ballast];p.account.credits=5000;
  shouldFail=true;const before=structuredClone(p.account);order(p,world,1);
  assert.equal(p.account.credits,5000);assert.deepEqual(p.account.items,[ballast]);
  assert.equal(p.account.bondedStorage,undefined);assert.equal(p.account.containerSequence,before.containerSequence);
  assert.match(p.account.receipt,/No credits were charged/);
  shouldFail=false;order(p,world,2);
  const item=p.account.lastContainer.item;
  assert.equal(p.account.credits,5000-shippingContainers[0].price,'no custody fee');
  assert.equal(p.account.lastContainer.storage,'bonded');
  assert.match(p.account.receipt,/Bonded Storage because it did not fit in your ship locker/);
  assert.deepEqual(p.account.items,[ballast]);
  assert.deepEqual(p.account.bondedStorage.items,[item]);
  assert.ok(validBondedStorage(p.account.bondedStorage));assert.equal(p.account.bondedStorage.revision,1);
  order(p,world,3,'bonded',0);
  assert.equal(p.account.credits,5000-shippingContainers[0].price);assert.equal(p.account.bondedStorage.items.length,1);
  assert.match(p.account.receipt,/already resolved/);
  const storage=(seq,action)=>bondedStorageOrder(world,p,{seq,action,revision:p.account.bondedStorage.revision,itemIds:[item.id],...(action==='sell'&&{source:'bonded'})});
  const sold=structuredClone(p.account);
  const gone=storage(1,'sell');assert.equal(gone.ok,true,gone.reason);assert.equal(p.account.bondedStorage.items.length,0);assert.ok(p.account.credits>sold.credits);
  p.account=sold;p.account.items=[];
  const back=storage(1,'withdraw');assert.equal(back.ok,true,back.reason);
  assert.deepEqual(p.account.items.map(entry=>entry.id),[item.id]);assert.equal(p.account.bondedStorage.items.length,0);
});

test('a container is refused with no charge when the ship locker and Bonded Storage are both full',()=>{
  const region=createRegion();attachRewardLedger(region,Buffer.alloc(32,5));
  joinRegion(region,'small','small');
  const world=region.get('epsilon'),p=world.pilots.get('small');
  Object.assign(p,{docked:true,portId:'station'});
  p.account.items=[{id:'ballast',massKg:100000,category:'outfit'}];p.account.credits=5000;
  p.account.bondedStorage={version:1,revision:3,lastSeq:0,items:Array.from({length:bondedStorageConfig.maxItems},(_,i)=>({id:'kept-'+i}))};
  const items=structuredClone(p.account.items),stored=structuredClone(p.account.bondedStorage);
  order(p,world,1);
  assert.equal(p.account.credits,5000);assert.equal(p.account.containerSequence??0,0);assert.equal(p.account.lastContainer,undefined);
  assert.deepEqual(p.account.items,items);assert.deepEqual(p.account.bondedStorage,stored);
  assert.match(p.account.receipt,/Bonded Storage is full too.*No credits were charged/);
});

// Keep this last: it registers so many boosted designs that it reaches registrationLimit (affixed-outfits.mjs). A purchase after that can get
// an item without its boosts, which once made the save test above fail about one run in eight.
test('100,000 deterministic draws per tier agree with disclosed rarity and design distribution',()=>{
  for(const tier of shippingContainers){
    const chances=rewardPresentationOdds(tier.odds);
    const counts=Object.fromEntries(Object.keys(chances).map(rarity=>[rarity,0])),designs=new Map();
    for(let i=0;i<100000;i++){
      const item=drawContainer(createHash('sha256').update(tier.id+':'+i).digest(),tier);
      counts[item.rarity]++;designs.set(item.baseOutfitId,(designs.get(item.baseOutfitId) ?? 0)+1);
      assert.equal(item.tradeable,true);
    }
    for(const [rarity,chance] of Object.entries(chances)){
      const expected=chance*1000;
      const deviation=5*Math.sqrt(expected*(1-chance/100));
      assert.ok(Math.abs(counts[rarity]-expected)<=deviation,JSON.stringify({tier:tier.id,counts,rarity,expected}));
    }
    const expected=100000/containerPool().length;
    assert.equal(designs.size,containerPool().length);
    for(const count of designs.values())assert.ok(Math.abs(count-expected)<expected*.15);
  }
});
