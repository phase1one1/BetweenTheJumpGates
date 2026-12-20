// Raider contracts, the level picker and the waves (owner 2026-12-05), against real generated contracts and the real mission system.
import test from 'node:test';
import assert from 'node:assert/strict';
import {tierOrder,captainTiers} from './npc-captains.mjs';
import {opposition,contractOpposition,shipThreat,tierGear,lethalityPay,scaledCredits,mixesFor,settleContractLevel,levelOfAccount,pickedLevel,validPick,committedLevel,
  RAIDER_PLATEAU,RAIDER_CHAMPION_LEVEL,RAIDER_MAX_SHIPS,MAX_LEVEL} from './combat-rank-scaling.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView as missionView,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const every=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('raider-levels',year,epoch)));
const pick=variant=>every.find(definition=>definition.contract.variant===variant&&definition.contract.war===0)??every.find(definition=>definition.contract.variant===variant);
const raiders=['intercept','convoy','recovery','favour'].map(pick).filter(Boolean);
const strikes=every.filter(definition=>definition.contract.variant==='strike');
const capitalHulls=['hyperion','tloth','omega','nova','gquan','octurion','sharlin'];
const threatOf=ships=>ships.reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0);
const rank=tier=>tierOrder.indexOf(tier);
function accept(definition,account={},orderExtra={}){
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  Object.assign(pilot.account,account);
  const definitions=[...sweepDefinitions,definition];
  prepare(region,definition,pilot);place(region,pilot,contact.systemId,{portId:contact.portId});
  const graph=()=>region.missionGraph;
  const take=(extra=orderExtra)=>missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision,...extra},definitions);
  return {region,pilot,definitions,graph,take};
}

test('raider contracts at every level 0-60: no capital, frigates at most, at most 4 ships',()=>{
  assert.ok(raiders.length>=2);
  for(const definition of raiders)for(let level=0;level<=MAX_LEVEL;level++){
    const ships=contractOpposition(definition,level);
    assert.ok(ships.length>=1&&ships.length<=RAIDER_MAX_SHIPS,definition.contract.variant+' L'+level+' fields '+ships.length);
    for(const ship of ships)assert.ok(ship.class!=='capital'&&!capitalHulls.includes(ship.hullId),'L'+level+' '+ship.hullId);
  }
  for(let level=0;level<=15;level++)assert.ok(mixesFor('pirate',level).length>=2,'two mixes at level '+level);
});
test('past the plateau the pack stays the same size and class while crews climb to all-champion',()=>{
  const base=mixesFor('pirate',RAIDER_PLATEAU);
  for(const level of [16,20,30,60]){
    const mixes=mixesFor('pirate',level);
    assert.equal(mixes.length,base.length);
    mixes.forEach((mix,i)=>{
      assert.ok(mix.length>=1&&mix.length<=base[i].length,'never more ships than the plateau pack');
      assert.deepEqual(mix.map(ship=>ship.hullId),base[i].slice(0,mix.length).map(ship=>ship.hullId),'same hulls, escorts drop off the back');
      mix.forEach((ship,n)=>assert.ok(rank(ship.tier)>=rank(base[i][n].tier),'crews never get worse'));
    });
  }
  // every step of the climb is at least as good as the one before
  for(let level=RAIDER_PLATEAU+1;level<=RAIDER_CHAMPION_LEVEL;level++)mixesFor('pirate',level).forEach((mix,i)=>mix.forEach((ship,n)=>{const before=mixesFor('pirate',level-1)[i][n];if(before)assert.ok(rank(ship.tier)>=rank(before.tier),'crews climb with the level');}));
  for(let level=RAIDER_CHAMPION_LEVEL;level<=MAX_LEVEL;level++)for(const mix of mixesFor('pirate',level))for(const ship of mix)assert.equal(ship.tier,'champion','all champion at level '+level);
  const definition=raiders[0];
  assert.ok(lethalityPay(definition,30)>lethalityPay(definition,RAIDER_PLATEAU),'pay climbs past the plateau');
  assert.ok(lethalityPay(definition,40)>lethalityPay(definition,RAIDER_CHAMPION_LEVEL),'and keeps climbing past the champion level');
  const gear=level=>tierGear(raiders.find(item=>tierGear(item,level))??definition,level);
  assert.ok(gear(RAIDER_CHAMPION_LEVEL),'a frigate-led champion pack can pay gear');
  assert.equal(gear(RAIDER_CHAMPION_LEVEL).odds.Rare,captainTiers.champion.rarePercent);
  assert.equal(gear(RAIDER_CHAMPION_LEVEL).odds.Unique,captainTiers.champion.uniquePercent??0);
  assert.ok(gear(RAIDER_CHAMPION_LEVEL).chance>.35&&gear(40).chance>=gear(RAIDER_CHAMPION_LEVEL).chance);
});
test('a champion raider spawned in a real run keeps its tier and carries the champion loot odds',()=>{
  const definition=raiders[0],game=accept(definition,{contractLevel:30});
  assert.ok(game.take(),game.graph().notice);
  const run=game.graph().runs.at(-1),ships=Object.keys(run.groups).flatMap(group=>findMissionEntities(game.region,run,group)).filter(ship=>ship.missionHostile);
  assert.ok(ships.length>=1);
  for(const ship of ships)assert.equal(ship.captainTier,'champion');
});
test('navy strike contracts still field capitals at high levels',()=>{
  assert.ok(strikes.length>0);
  assert.ok(strikes.some(definition=>[20,30,40].some(level=>contractOpposition(definition,level).some(ship=>ship.class==='capital'))),'a strike offers a capital');
});
test('the picked level: validated, shown on the card, stored on the run, and only the current level moves the ladder',()=>{
  const definition=raiders[0];
  const picked=accept(definition,{contractLevel:14});
  assert.equal(levelOfAccount(picked.pilot.account),14);
  assert.equal(validPick(picked.pilot.account,'7'),null);assert.equal(validPick(picked.pilot.account,3.5),null);assert.equal(validPick(picked.pilot.account,NaN),null);
  assert.equal(validPick(picked.pilot.account,99),null);assert.equal(validPick(picked.pilot.account,-1),null);assert.equal(validPick(picked.pilot.account,0),null);
  // a garbage pick from the client is refused and changes nothing
  for(const bad of [99,-3,2.5,'8',null,{}])assert.equal(missionOrder(picked.region,picked.pilot,{action:'contractLevel',level:bad},picked.definitions),false);
  assert.equal(pickedLevel(picked.pilot.account),14);
  assert.throws(()=>{if(!picked.take({level:99}))throw Error(picked.graph().notice);});
  // the card follows the pick
  assert.ok(missionOrder(picked.region,picked.pilot,{action:'contractLevel',level:6},picked.definitions));
  const view=missionView(picked.region,picked.pilot,picked.definitions),card=[...view.contracts??[],...view.offers??[]].find(row=>row.id===definition.id);
  assert.equal(card.contract.level,6);assert.equal(card.contract.current,14);assert.equal(card.contract.max,14);
  const cardAt=pilot=>{const rows=missionView(picked.region,picked.pilot,picked.definitions);return [...rows.contracts??[],...rows.offers??[]].find(row=>row.id===definition.id);};
  const lowCredits=card.rewards.credits,lowThreat=card.contract.threat;
  missionOrder(picked.region,picked.pilot,{action:'contractLevel',level:14},picked.definitions);
  assert.ok(cardAt().rewards.credits>lowCredits,'the card pays more at the higher level');assert.notEqual(cardAt().contract.threat,lowThreat);
  assert.equal(picked.pilot.account.contractPick,undefined);
  missionOrder(picked.region,picked.pilot,{action:'contractLevel',level:6},picked.definitions);
  assert.ok(picked.take(),picked.graph().notice);
  const run=picked.graph().runs.at(-1);
  assert.equal(run.level,6);assert.equal(run.pickedBelow,true);assert.equal(committedLevel(run),6);
  advanceMissionSystem(picked.region,definition.nodes[run.node].timeout+5,picked.definitions);
  assert.equal(run.stage,'failure');assert.equal(picked.pilot.account.contractLevel,14,'a lost lower level changes nothing');
  // a win at a lower level changes nothing; a win at the current level raises it
  const account={contractLevel:14};
  assert.equal(settleContractLevel(account,definition,'success',{level:6}),null);assert.equal(account.contractLevel,14);
  assert.equal(settleContractLevel(account,definition,'failure',{level:6}),null);assert.equal(account.contractLevel,14);
  assert.deepEqual(settleContractLevel(account,definition,'success',{level:14}),{from:14,to:15});
  assert.equal(settleContractLevel(account,definition,'success',{level:14}),null,'a pilot who levelled mid-run does not move twice');
  assert.deepEqual(settleContractLevel({contractLevel:5},definition,'success',undefined),{from:5,to:6},'a run with no pick behaves as before');
  // picking the current level again drops the stored preference, so the default follows the pilot up
  const fresh=accept(definition,{contractLevel:9});
  missionOrder(fresh.region,fresh.pilot,{action:'contractLevel',level:4},fresh.definitions);assert.equal(fresh.pilot.account.contractPick,4);
  missionOrder(fresh.region,fresh.pilot,{action:'contractLevel',level:9},fresh.definitions);assert.equal(fresh.pilot.account.contractPick,undefined);
});
test('co-op uses the starter\'s pick, whatever level a joiner has',()=>{
  const definition=raiders[0],game=accept(definition,{contractLevel:12});
  missionOrder(game.region,game.pilot,{action:'contractLevel',level:5},game.definitions);
  assert.ok(game.take(),game.graph().notice);
  const run=game.graph().runs.at(-1);
  run.members.push({id:'seat:friend',name:'Friend',paid:false,rank:4,level:30,consents:[]});
  assert.equal(committedLevel(run),5,'the joiner\'s level does not raise the opposition');
  assert.equal(settleContractLevel({contractLevel:30},definition,'success',run),null,'a higher-level joiner moves nothing');
});
test('waves: from level 10 the second wing arrives 30-45 s later or when the first is mostly down, from another bearing',()=>{
  const definition=every.find(item=>item.contract.variant==='intercept'&&contractOpposition(item,12).length>1);
  const low=accept(definition,{contractLevel:9});assert.ok(low.take());
  const lowRun=low.graph().runs.at(-1);assert.equal(lowRun.waves,undefined,'no second wave below level 10');
  const game=accept(definition,{contractLevel:12});assert.ok(game.take(),game.graph().notice);
  const run=game.graph().runs.at(-1),group='toll-collectors';
  const total=opposition(definition,12).length;
  assert.equal(run.waves.length,1);
  const wave=run.waves[0],first=findMissionEntities(game.region,run,group);
  assert.equal(first.length+wave.specs.length,total);assert.ok(first.length>=1&&wave.specs.length>=1);
  const delay=wave.due-run.elapsed;assert.ok(delay>=30&&delay<=45,'delay '+delay);
  assert.notDeepEqual(wave.position,run.groups[group].config.position,'another bearing');
  const away=Math.hypot(wave.position[0]-run.groups[group].config.position[0],wave.position[2]-run.groups[group].config.position[2]);assert.ok(away>1500);
  // by the clock
  advanceMissionSystem(game.region,20,game.definitions);assert.equal(run.waves?.length,1,'not yet at 20 s');
  advanceMissionSystem(game.region,30,game.definitions);advanceMissionSystem(game.region,1,game.definitions);
  assert.equal(run.waves,undefined,'released by the clock');
  assert.equal(findMissionEntities(game.region,run,group).length,total);
  // or when the first wing is mostly down
  const early=accept(definition,{contractLevel:12});assert.ok(early.take());
  const earlyRun=early.graph().runs.at(-1),earlyShips=findMissionEntities(early.region,earlyRun,group);
  for(const ship of earlyShips.slice(0,Math.ceil(earlyShips.length/2)))ship.hull=0;
  advanceMissionSystem(early.region,1,early.definitions);
  assert.equal(earlyRun.waves,undefined,'released as soon as the first wing is down');
  assert.equal(findMissionEntities(early.region,earlyRun,group).filter(ship=>ship.hull>0).length>=1,true);
  // the whole first wing destroyed in one tick (a blast): the destroy objective waits for the second wing instead of finishing early
  const wipe=accept(definition,{contractLevel:12});assert.ok(wipe.take());
  const wipeRun=wipe.graph().runs.at(-1);
  for(const ship of findMissionEntities(wipe.region,wipeRun,group)){ship.hull=0;ship.destroyed=true;}
  advanceMissionSystem(wipe.region,1,wipe.definitions);advanceMissionSystem(wipe.region,1,wipe.definitions);
  assert.equal(wipeRun.stage,'active','not won while a wing is still to come');
  assert.ok(findMissionEntities(wipe.region,wipeRun,group).some(ship=>ship.hull>0),'the second wing is out');
});
