import assert from 'node:assert/strict';
import test from 'node:test';
import {poolMission} from './reward-pool-fixture.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {migrations} from './save-migrations.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {chapterUniqueItem,chapterUniqueProblems,chapterUniqueTable,grantChapterUnique} from '../../packages/sim/chapter-uniques.mjs';
import {eliteInstanceForBase} from '../../packages/sim/elite-instances.mjs';
import {ELITE_RARITY} from '../../packages/sim/elite-uniques.mjs';
import {campaignRecordFor} from '../../packages/sim/campaign-record.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

// A table for the tests of the rule; the shipped one has its own tests below.
const designs={chapters:{1:[{outfit:'courierScreen',grade:'Unique',story:'Off the courier that carried the news.'},{outfit:'coilgun',grade:'Unique',story:'Signed out of evidence.'},{outfit:'focus',grade:'Unique',story:'Fleet stores.'}]}};
const baseOf=item=>item?.baseOutfitId??item?.template;
const own=(base,id='own-'+base)=>eliteInstanceForBase(base,id);
function stage({table=designs,finale='ch1-chrysalis',secret=9}={}){
  const region=createRegion(),world=region.get('epsilon');
  attachRewardLedger(region,Buffer.alloc(32,secret),undefined,{chapterUniques:table});attachMissionRewardAdapter(region);
  addPilot(world,'a','Pilot');
  const pilot=Object.assign(world.pilots.get('a'),{legalId:'seat-a',docked:true,portId:'station'});
  region.missionOnline=new Set(['seat-a']);
  const definition=poolMission({id:finale,title:'The last night of the year',rewards:{}});
  initializeMissionSystem(region,[definition]);
  return {region,world,pilot,account:pilot.account,end(choiceId='done'){
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},[definition]),region.missionGraph.notice);
    const run=region.missionGraph.runs.at(-1);
    assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},[definition]),region.missionGraph.notice);
    return run;
  }};
}
const uniques=account=>(account.items??[]).filter(item=>['Unique',ELITE_RARITY].includes(item.rarity)&&item.id.startsWith('drop-'));

test('the shipped table has three designs a chapter, Elite only on the campaign record, and a table is checked: chapters, designs, grades, repeats and story lines',()=>{
  const named=Object.fromEntries(Object.entries(chapterUniqueTable.chapters).map(([number,rows])=>[number,rows.map(row=>chapterUniqueItem(row,'x').name)]));
  assert.deepEqual(named,{1:['Convoy Lantern shield generator','Quiet Rivet','Blue Shift Express'],2:['Red Hill Carapace','Red Mass Driver','The Long Night'],3:['Dawnline Focus Sleeve','Grey Council Aegis shield generator','Mothwing Crown'],
    4:['The Two Emperors','Silent Umbrella','Imperial Dispatch Eight'],5:['Medbay Entry Section','Farpost Buoy Breech','Violet Hour']});
  assert.deepEqual(chapterUniqueTable.onRecord,[5]);
  for(const [number,rows] of Object.entries(chapterUniqueTable.chapters))for(const row of rows)assert.equal(chapterUniqueItem(row,'x').rarity,number==='5'?ELITE_RARITY:'Unique',row.outfit);
  assert.deepEqual(chapterUniqueProblems(chapterUniqueTable),[]);assert.deepEqual(chapterUniqueProblems(designs),[]);
  const row={outfit:'coilgun',grade:'Unique',story:'A line.'},elite={...row,grade:ELITE_RARITY};
  assert.deepEqual(chapterUniqueProblems({chapters:{1:[elite]},onRecord:[1]}),[]);
  for(const bad of [{},{chapters:[]},{chapters:{6:[row]}},{chapters:{1:[]}},{chapters:{1:[{...row,outfit:'nothing'}]}},{chapters:{1:[{...row,outfit:'crystalReactor'}]}},{chapters:{1:[row],2:[row]}},{chapters:{1:[{outfit:'coilgun',grade:'Unique'}]}},{chapters:{1:[elite]}},{chapters:{1:[{...row,grade:'Rare'}]}},{chapters:{1:[row]},onRecord:[6]}])
    assert.ok(chapterUniqueProblems(bad).length,JSON.stringify(bad));
});

test('a chapter that ends, won or lost, gives one of its uniques at once, with its story line, and only once',()=>{
  for(const outcome of ['done','lost']){
    const {world,pilot,account,end}=stage();end(outcome);
    assert.equal(uniques(account).length,1,outcome);
    const [item]=uniques(account),row=designs.chapters[1].find(entry=>entry.outfit===baseOf(item));
    assert.equal(item.rarity,'Unique');
    assert.equal(item.acquisition,row.story);
    const shown=account.missionResult.items.find(entry=>entry.chapter===1);
    assert.equal(shown.id,item.id);assert.equal(shown.prize.story,row.story);assert.equal(shown.status,'received');
    assert.deepEqual(account.chapterUniques,{owed:[],given:[1]});
    world.claimLoot(pilot);world.grantChapterUniques(pilot);assert.equal(uniques(account).length,1);
    // A second finale of the same chapter gives nothing more.
    migrations.find(entry=>entry.id==='2026-12-24-chapter-uniques').run({account});
    assert.deepEqual(account.chapterUniques,{owed:[],given:[1]});
  }
});

test('a design the pilot owns, as a Unique or better, is never given; with all of them owned the pilot is paid',()=>{
  for(let secret=1;secret<=6;secret++){const {account,end}=stage({secret});account.items=designs.chapters[1].slice(0,2).map((row,i)=>chapterUniqueItem(row,'own-'+i));end();assert.deepEqual(uniques(account).map(baseOf),['focus']);}
  for(let secret=1;secret<=12;secret++){
    const {account,end}=stage({secret});account.items=[own('courierScreen'),own('coilgun')];end();
    assert.deepEqual(uniques(account).map(baseOf),['focus']);
  }
  const {account,end}=stage();account.items=[own('courierScreen'),own('coilgun'),own('focus')];
  const before=account.credits;end();
  assert.equal(uniques(account).length,0);const paid=account.missionResult.chapterCredits;
  assert.ok(paid>0);assert.equal(account.credits,before+420+paid);assert.deepEqual(account.chapterUniques.given,[1]);
});

test('a full locker leaves the unique at Babylon 5',()=>{
  const {world,pilot,account,end}=stage({table:{chapters:{1:[designs.chapters[1][0]]}}});
  account.items=[{id:'ballast',category:'outfit',massKg:100000,name:'Ballast'}];end();
  assert.equal(account.missionResult.items.find(entry=>entry.chapter===1).status,'waiting');
  assert.deepEqual(account.rewardLedger.pending.map(claim=>claim.destination),['station']);
  account.items=[];pilot.portId='surface';world.claimLoot(pilot);assert.equal(uniques(account).length,0);
  pilot.portId='station';world.claimLoot(pilot);assert.equal(uniques(account).length,1);
});

test('the shipped table: chapters 1 to 4 each give one ordinary Unique at their finale, and a pilot owed chapter 2 gets its own at Babylon 5',()=>{
  for(const [number,finale] of [[1,'ch1-chrysalis'],[2,'ch2-twilight'],[3,'ch3-shadow-dancing'],[4,'ch4-endgame']])for(let secret=1;secret<=4;secret++){
    const {account,end}=stage({table:chapterUniqueTable,finale,secret});end();
    const [item]=uniques(account),row=chapterUniqueTable.chapters[number].find(entry=>entry.outfit===baseOf(item));
    assert.ok(row,finale);assert.equal(item.rarity,'Unique');assert.equal(item.acquisition,row.story);assert.deepEqual(account.chapterUniques,{owed:[],given:[number]});
  }
  // Chapters 1 and 3 already gave an Elite Unique under the old table: it stays, and nothing is given for them again.
  const listed=stage({table:chapterUniqueTable}),kept=[{...own('courierDrive'),acquisition:chapterUniqueTable.chapters[1][2].story},own('latticeShield')];
  listed.account.items=structuredClone(kept);listed.account.chapterUniques={owed:[2],given:[1,3]};
  listed.world.claimLoot(listed.pilot);listed.world.claimLoot(listed.pilot);
  const [item]=uniques(listed.account);assert.equal(uniques(listed.account).length,1);assert.equal(item.rarity,'Unique');
  assert.ok(chapterUniqueTable.chapters[2].some(row=>row.outfit===baseOf(item)&&row.story===item.acquisition));
  assert.deepEqual(listed.account.items.slice(0,2),kept);assert.deepEqual(listed.account.chapterUniques,{owed:[],given:[1,2,3]});
});

const record=(c,commit)=>campaignRecordFor(c.region,c.pilot,missionDefinitions,commit);
const elites=account=>(account.items??[]).filter(item=>item.rarity===ELITE_RARITY);
test('winning the campaign gives one Elite Unique, on the campaign record, and one only: reopened, reloaded or finished twice',()=>{
  for(let secret=1;secret<=6;secret++){
    const c=stage({table:chapterUniqueTable,finale:'ch5-fall',secret});c.end();c.world.claimLoot(c.pilot);
    assert.equal(uniques(c.account).length,0,'not at the mission’s end, and not at Babylon 5');assert.equal(c.account.missionResult.recordPrize,true);assert.deepEqual(c.account.chapterUniques,{owed:[5],given:[]});
    let saves=0;const shown=record(c,()=>saves++),[item]=elites(c.account);
    assert.equal(uniques(c.account).length,1);assert.equal(saves,1);assert.ok(chapterUniqueTable.chapters[5].some(row=>row.outfit===baseOf(item)&&row.story===item.acquisition));
    assert.equal(shown.prize.id,item.id);assert.equal(shown.prize.status,'received');
    assert.equal(record(c,()=>saves++).prize.id,item.id);assert.equal(saves,1);
    c.pilot.account=JSON.parse(JSON.stringify(c.pilot.account));// a reload
    for(const migration of migrations.filter(entry=>entry.id==='2026-12-24-chapter-uniques'))migration.run({account:c.pilot.account});
    c.region.missionGraph.resolved=[];c.end();c.world.claimLoot(c.pilot);c.region.missionGraph.resolved=['ch5-fall'];record(c);
    assert.deepEqual(elites(c.pilot.account).map(row=>row.id),[item.id]);assert.deepEqual(c.pilot.account.chapterUniques,{owed:[],given:[5]});
  }
});

test('the record: a refused save gives nothing, a full locker leaves it at Babylon 5, and a pilot who never finished gets none',()=>{
  const c=stage({table:chapterUniqueTable,finale:'ch5-fall'});c.end();const before=structuredClone(c.pilot.account);
  assert.throws(()=>record(c,()=>{throw Error('disk');}));assert.deepEqual(c.pilot.account,before);
  c.pilot.account.items=[{id:'ballast',category:'outfit',massKg:100000,name:'Ballast'}];
  const waiting=record(c).prize;assert.equal(waiting.status,'waiting');assert.equal(waiting.berth,'station');assert.equal(record(c).prize.id,waiting.id);
  c.pilot.account.items=[];c.world.claimLoot(c.pilot);assert.equal(record(c).prize.status,'received');assert.equal(elites(c.pilot.account).length,1);
  addPilot(c.world,'late','Late');const late=c.world.pilots.get('late');
  assert.ok(campaignRecordFor(c.region,late,missionDefinitions));assert.equal((late.account.items??[]).length,0);assert.equal(late.account.chapterUniques,undefined);
});

test('a pilot who has all three of the campaign’s is paid their worth on the record',()=>{
  const c=stage({table:chapterUniqueTable,finale:'ch5-fall'});c.end();c.account.items=chapterUniqueTable.chapters[5].map((row,i)=>({...own(row.outfit),id:'own-'+i}));
  const before=c.account.credits,shown=record(c);assert.ok(shown.prizeCredits>0);assert.equal(c.pilot.account.credits,before+shown.prizeCredits);assert.equal(record(c).prizeCredits,undefined);
});

test('a screen hands over a chapter’s unique only when it is owed',()=>{
  const direct=stage();assert.equal(grantChapterUnique(direct.region,direct.pilot,1),undefined);assert.equal(uniques(direct.account).length,0);
  direct.account.chapterUniques={owed:[1],given:[]};assert.equal(grantChapterUnique(direct.region,direct.pilot,1).status,'received');
  assert.equal(grantChapterUnique(direct.region,direct.pilot,1),undefined);direct.end();assert.equal(uniques(direct.account).length,1);
});

test('a chapter without designs owes its unique, handed over at the first docking at Babylon 5 once there are some',()=>{
  const first=stage({table:{chapters:{}}});first.end();
  assert.deepEqual(first.account.chapterUniques,{owed:[1],given:[]});assert.equal(first.account.missionResult.items.length,0);
  first.world.claimLoot(first.pilot);assert.deepEqual(first.account.chapterUniques.owed,[1]);
  const later=stage();later.account.chapterUniques=structuredClone(first.account.chapterUniques);
  later.pilot.portId='surface';later.world.claimLoot(later.pilot);assert.equal(uniques(later.account).length,0);
  later.pilot.portId='station';later.world.claimLoot(later.pilot);later.world.claimLoot(later.pilot);
  assert.equal(uniques(later.account).length,1);assert.deepEqual(later.account.chapterUniques,{owed:[],given:[1]});assert.equal(later.account.lastLootDelivery.length,1);
});

test('replays and ordinary missions owe nothing',()=>{
  const replay=stage();replay.region.trainingReplay=true;replay.end();assert.equal(replay.account.chapterUniques,undefined);
  const plain=stage({finale:'pool-test'});plain.end();assert.equal(plain.account.chapterUniques,undefined);
});

test('the migration owes every chapter a pilot finished, from resets and from receipts of either outcome, and runs twice without a change',()=>{
  const {run}=migrations.find(entry=>entry.id==='2026-12-24-chapter-uniques');
  const receipt=(missionId,outcome,more={})=>({runId:missionId,missionId,outcome,policyVersion:2,worker:true,...more});
  const seat={account:{training:{resetChapters:[1]},missionReceipts:[receipt('ch1-chrysalis','success'),receipt('ch2-twilight','failure'),receipt('ch3-shadow-dancing','success',{worker:false}),receipt('ch2-geometry','success'),receipt('ch5-objects-at-rest','success')]}};
  run(seat);assert.deepEqual(seat.account.chapterUniques,{owed:[1,2,5],given:[]});
  const once=structuredClone(seat);run(seat);assert.deepEqual(seat,once);
  for(const odd of [{},{account:null},{account:{training:null,missionReceipts:'x'}}])run(odd);
});
