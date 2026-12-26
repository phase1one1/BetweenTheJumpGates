// A mission's prize belongs to the pilot from the moment the mission ends. Each kind of prize, with and without room in the locker, is won
// through the real settlement; nobody opens the case or presses a button; then the save is written, read back and joined again.
import assert from 'node:assert/strict';
import test from 'node:test';
import {poolMission} from './reward-pool-fixture.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate,regionalState} from '../../packages/sim/regional.mjs';
import {missionPilotKey} from '../../packages/sim/mission-entities.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {bondedStorageView} from '../../packages/sim/bonded-storage.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {createAcquisitionTracker} from '../client/acquisition-feed.mjs';
import {compatibleWithOutfitterSlot,lockerItems} from '../client/outfitter-fit-filter.mjs';
import {prizeNotice,prizePlace} from '../client/prize-place.mjs';
import {resultSections} from '../client/mission-result-ui.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const key=saveSeatKey('c1'.repeat(32));
/** One seat in a real in-memory campaign. `reload` writes the save, reads it back and joins again. */
function campaign(definition,saved){
  let last;const save=openMemoryPilotCampaign('prize-kept',saved,text=>{last=text;}),region=createRegion();
  attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));save.restore(region);
  const engine=attachMissionEngine({region,onMessage(){}},[definition],()=>save.commit(region));save.migrateRegion(region,[definition]);
  assert.ok(save.join(region,'a',key,'Pilot','meridian-courier'));
  const world=region.get('epsilon'),pilot=locate(region,'a').pilots.get('a');Object.assign(pilot,{docked:true,portId:'station'});
  region.missionOnline=new Set([missionPilotKey(pilot)]);
  return {region,world,pilot,engine,account:pilot.account,reload(){save.commit(region);return campaign(definition,JSON.parse(last));},
    order(fields){const id=(pilot.account.lastOrder??0)+1;serviceOrder(pilot,{id,...fields},world,{lead:true});},
    client(){return regionalState(region,'a').pilots.find(ship=>ship.id==='a');},
    finish(){
      const graph=region.missionGraph;
      assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},[definition]),graph.notice);
      const run=graph.runs.at(-1);assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'done'},[definition]),graph.notice);
      return pilot.account.missionResult;
    }};
}
const ballast=pilot=>({id:'ballast',category:'outfit',massKg:storageStatus(pilot).remainingKg,name:'Ballast'});
const kinds={'a system part':{outfit:'regimePlating',grade:'Rare',odds:100},'a weapon':{outfit:'heavyLauncher',grade:'Rare',odds:100},'an auxiliary':{outfit:'focus',grade:'Rare',odds:100},'a ship order':{hull:'aurora',odds:100}};

for(const [kind,row] of Object.entries(kinds))test(kind+' nobody opened, fitted or put anywhere is in the locker, in the Outfitter, and still there after a reload',()=>{
  const won=campaign(poolMission({rewards:{pool:[row],poolFrom:'the dock foreman'}})),feed=createAcquisitionTracker();feed.observe(won.client());
  const result=won.finish(),[entry]=result.items;
  assert.equal(result.items.length,1);assert.equal(entry.status,'received');
  assert.deepEqual(feed.observe(won.client()),[],'the pick-up feed never says what arrived, so the notice must');
  assert.equal(prizePlace(entry,won.client().account).at,'locker');
  assert.deepEqual(prizeNotice(result,won.client().account).map(line=>line.name),[entry.name]);
  for(const seen of [won,won.reload(),won.reload().reload()]){
    const {pilot,account,world}=seen,item=account.items.find(owned=>owned.id===entry.id);assert.ok(item);
    if(row.hull)continue;
    // The Outfitter lists it with an old storage view (taken before the prize came), with none, and with a new one, and under its own slot.
    for(const options of [undefined,{},bondedStorageView(world,pilot,{}).options])assert.ok(lockerItems(account,options).some(owned=>owned.id===entry.id));
    const fit=describePilotFit(pilot);assert.ok(['auxiliary',...fit.hull.mounts.map(mount=>mount.id)].some(slot=>compatibleWithOutfitterSlot(fit,pilot,item,slot)));
  }
});

for(const [kind,row] of Object.entries(kinds))test(kind+' that found no room waits, through a reload, and comes aboard by itself once there is room',()=>{
  const full=campaign(poolMission({rewards:{pool:[row],poolFrom:'the dock foreman'}}));full.account.items=[ballast(full.pilot)];
  const [entry]=full.finish().items;
  if(entry.status==='received')return assert.ok(row.hull,'only an order, which weighs nothing, finds room in a full locker');
  assert.equal(prizePlace(entry,full.client().account).at,'waiting');assert.match(prizePlace(entry,full.client().account).text,/waiting at Babylon 5: your ship locker had no room.*comes aboard/);
  const later=full.reload();later.engine.collect(later.pilot);
  assert.ok(!later.account.items.some(item=>item.id===entry.id));
  later.account.items=[];later.engine.collect(later.pilot);
  assert.deepEqual(later.account.items.map(item=>item.id),[entry.id]);assert.equal(later.account.missionResult.items[0].status,'received');
  assert.equal(prizePlace(later.account.missionResult.items[0],later.client().account).at,'locker');
});

test('a real finale closed with both cases sealed: both items are in the locker, and the notice and the Journal name them',()=>{
  // 1.3 Chrysalis as shipped, its own list and its own chapter unique; only its last answer is played here.
  const real=missionDefinitions.find(row=>row.id==='ch1-chrysalis'),won=campaign(poolMission({id:real.id,rewards:structuredClone(real.rewards)})),result=won.finish();
  const [prize,chapter]=result.items;assert.ok(prize.prize&&!prize.chapter);assert.equal(chapter.chapter,1);
  for(const seen of [won,won.reload()]){
    const {account}=seen.client();assert.ok(!seen.account.rewardLedger?.pending.length);
    for(const entry of [prize,chapter])assert.ok(seen.account.items.some(item=>item.id===entry.id),entry.name);
    const notice=prizeNotice(result,account,new Set());assert.deepEqual(notice.map(row=>row.name),[prize.name,chapter.name]);
    assert.ok(notice.every(row=>/case you left closed.*yours, in your ship locker/.test(row.text)));
    assert.doesNotMatch(prizeNotice(result,account,new Set([prize.id]))[0].text,/case/);
    const journal=resultSections(result,{items:account.items}).sections.find(section=>section.id==='gear').rows;
    assert.deepEqual(journal.map(row=>row.text),[prize.name,chapter.name]);assert.ok(journal.every(row=>/in your ship locker/.test(row.note)));
  }
});

test('a finale gives two prizes: the notice names both, and the chapter’s own waits at Babylon 5 when there is no room',()=>{
  const finale=poolMission({id:'ch3-shadow-dancing',rewards:{pool:[kinds['an auxiliary']],poolFrom:'the quartermaster'}});
  const won=campaign(finale);won.pilot.account.items=[];const result=won.finish();
  assert.equal(result.items.length,2);assert.equal(prizeNotice(result,won.client().account).length,2);
  const full=campaign(finale);full.account.items=[ballast(full.pilot)];const chapter=full.finish().items.find(item=>item.chapter);
  assert.equal(chapter.status,'waiting');assert.equal(chapter.berth,'station');
  assert.match(prizePlace(chapter,full.client().account).text,/waiting at Babylon 5: your ship locker had no room/);
  // Making room while still docked there is enough: no undocking, no button.
  const later=full.reload();later.account.items=[];later.engine.collect(later.pilot);
  assert.ok(later.account.items.some(item=>item.id===chapter.id));assert.equal(prizePlace(chapter,later.client().account).at,'locker');
  // Sold afterwards, the old result does not claim that it still waits.
  later.account.items=[];assert.equal(prizePlace(chapter,later.client().account).at,'gone');
});

test('fitting a prize from the result leaves nothing to announce, and trading the hull away keeps a loose prize',()=>{
  const won=campaign(poolMission({rewards:{pool:[{outfit:'courierDrive',grade:'Rare',odds:100}],poolFrom:'the dock foreman'}})),result=won.finish(),[entry]=result.items;
  won.order({action:'fitItem',itemId:entry.id});
  assert.equal(prizePlace(entry,won.client().account).at,'fitted',won.account.receipt);assert.deepEqual(prizeNotice(result,won.client().account),[]);
  const again=won.reload();assert.equal(prizePlace(entry,again.client().account).at,'fitted');assert.ok(again.account.items.some(item=>item.id===entry.id));
  const loose=campaign(poolMission({rewards:{pool:[kinds['a system part']],poolFrom:'the dock foreman'}})),[kept]=loose.finish().items;loose.account.credits=9000;
  const hull=loose.pilot.hullId;for(const portId of ['station','surface'])for(const hullId of ['aurora','kestrel','gantry'])if(loose.pilot.hullId===hull){loose.pilot.portId=portId;loose.order({action:'tradeHull',hullId});}
  assert.notEqual(loose.pilot.hullId,hull,loose.account.receipt);assert.equal(prizePlace(kept,loose.client().account).at,'locker');
});
