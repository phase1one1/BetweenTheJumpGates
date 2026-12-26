// Contract level of generated combat contracts, against real generated contracts and the real mission system (owner 2026-11-28; replaces the rank shapes).
import test from 'node:test';
import assert from 'node:assert/strict';
import {rewardLine} from './mission-brief.mjs';
import {captainTiers,tierOrder} from './npc-captains.mjs';
import {bountyAt,runOpposition,rankScaling,scaledCredits,lethalityPay,opposition,contractOpposition,tierGear,gearRoll,levelOfAccount,settleContractLevel,committedLevel,memberBaseCredits,
  mixesFor,levelThreat,shipThreat,threatSummary,floorOfRank,rankOfLevel,MAX_LEVEL,LEVEL_THREAT,TABLE_LEVEL,MAX_SHIPS} from './combat-rank-scaling.mjs';
import {combatRanks} from './pilot-record.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView as missionView,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const years=[2258,2259,2260,2261,2262];
const every=years.flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
const pick=(variant,war)=>every.find(definition=>definition.contract.variant===variant&&(war===undefined||definition.contract.war===war))
  ??every.find(definition=>definition.contract.variant===variant);
const atWar=(variant,war)=>every.find(definition=>definition.contract.variant===variant&&definition.contract.war===war);
const levels=Array.from({length:31},(_,n)=>n);// the table (0-15) and the open-ended levels past it
const threatOfShips=ships=>ships.reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0);

test('the rank table has one floor per combat rank and the level of an account starts at its rank floor',()=>{
  assert.equal(rankScaling.length,combatRanks.length);
  assert.deepEqual(rankScaling.map(row=>row.floor),[0,2,4,6,9]);
  assert.equal(levelOfAccount({}),0);
  assert.equal(levelOfAccount({combatRecord:{kills:combatRanks[2].kills}}),4,'a Veteran with no stored level');
  assert.equal(levelOfAccount({contractLevel:7}),7);
  assert.equal(levelOfAccount({contractLevel:1,combatRecord:{kills:combatRanks[3].kills}}),6,'the rank floor is applied afterwards');
  assert.equal(levelOfAccount({contractLevel:99}),MAX_LEVEL);
  assert.equal(rankOfLevel(5),2);assert.equal(rankOfLevel(9),4);assert.equal(floorOfRank(4),9);
});
test('+1 on a won generated combat contract, -1 on a lost one, never below the floor; other contracts do not count',()=>{
  const intercept=pick('intercept'),delivery=pick('delivery');
  const account={};
  assert.deepEqual(settleContractLevel(account,intercept,'success'),{from:0,to:1});
  assert.deepEqual(settleContractLevel(account,intercept,'success'),{from:1,to:2});
  assert.deepEqual(settleContractLevel(account,intercept,'failure'),{from:2,to:1});
  assert.deepEqual(settleContractLevel(account,intercept,'failure'),{from:1,to:0});
  assert.deepEqual(settleContractLevel(account,intercept,'failure'),{from:0,to:0});
  assert.equal(settleContractLevel(account,delivery,'success'),null);
  const rookie={combatRecord:{kills:combatRanks[1].kills}};
  settleContractLevel(rookie,intercept,'failure');assert.equal(rookie.contractLevel,2,'a Rookie is not pushed under level 2');
  const top={contractLevel:MAX_LEVEL};settleContractLevel(top,intercept,'success');assert.equal(top.contractLevel,MAX_LEVEL);
});
test('the ladder: threat rises about 15-25 % a level in the mixes, every level has a mix, printed per side',()=>{
  const lines=[];
  for(const side of ['pirate','earth','narn','centauri','minbari']){
    for(const level of levels){
      const mixes=mixesFor(side,level);assert.ok(mixes.length>=1,side+' L'+level);
      for(const mix of mixes){
        mix.forEach((ship,i)=>{assert.ok(tierOrder.includes(ship.tier));if(i>0)assert.ok(tierOrder.indexOf(ship.tier)<=tierOrder.indexOf(mix[0].tier),'an escort is not better crewed than its leader');});
      }
      if(side==='pirate'){
        const threats=mixes.map(mix=>threatOfShips(mix));
        lines.push('L'+level+' target '+levelThreat(level)+' mixes '+mixes.length+' threat '+Math.min(...threats).toFixed(0)+'-'+Math.max(...threats).toFixed(0)+' e.g. '+threatSummary(mixes[0]));
        if(level<=TABLE_LEVEL)for(const threat of threats)assert.ok(Math.abs(threat/levelThreat(level)-1)<=.6,'pirate L'+level+' mix '+threat.toFixed(0)+' is near its target');
      }
    }
  }
  for(let level=1;level<=30;level++){
    const step=levelThreat(level)/levelThreat(level-1);
    assert.ok(step>=1.05&&step<=1.25,'target step at level '+level+' is '+step.toFixed(2));
  }
  assert.equal(levelThreat(TABLE_LEVEL),LEVEL_THREAT.at(-1));
  assert.ok(levelThreat(25)>levelThreat(20)*1.9,'the threat keeps growing about 15 % a level past the table');
  // Open ended: past the table a higher level never spawns less than the one before, up to the ship cap.
  for(const side of ['pirate','earth','narn','centauri','minbari'])for(let level=TABLE_LEVEL+2;level<=30;level++){
    const now=Math.min(...mixesFor(side,level).map(threatOfShips)),before=Math.min(...mixesFor(side,level-1).map(threatOfShips));
    assert.ok(now>=before-1e-9,side+' L'+level+' spawns '+now.toFixed(0)+' after '+before.toFixed(0));
    for(const mix of mixesFor(side,level))assert.ok(mix.length<=MAX_SHIPS);
  }
  console.log('# pirate ladder\n# '+lines.join('\n# '));
});
test('variety: levels from 5 up draw different mixes for different contracts, and sometimes a leader is a tier better',()=>{
  const seen=new Map();
  for(const level of [5,8,9,10,12]){
    const kinds=new Set();
    for(let n=0;n<40;n++)kinds.add(threatSummary(opposition({id:'variety-'+n,contract:{variant:'intercept',rankScaled:true,war:0}},level)));
    seen.set(level,kinds.size);
  }
  for(const [level,count] of seen)assert.ok(count>=2,'level '+level+' draws '+count+' kind(s)');
  for(let level=6;level<=TABLE_LEVEL;level++)assert.ok(mixesFor('pirate',level).length>=3,'pirate level '+level+' has '+mixesFor('pirate',level).length+' mixes');
  for(const side of ['pirate','earth','narn','centauri','minbari'])for(let level=0;level<=30;level++)assert.ok(mixesFor(side,level).length>=2,side+' level '+level+' offers at least two mixes');
  // Pirates at the bottom: two different hulls or tiers within the (opened) window.
  for(let level=0;level<=5;level++)assert.ok(new Set(mixesFor('pirate',level).map(mix=>mix.map(ship=>ship.hullId+'/'+ship.tier).join('+'))).size>=2,'pirate L'+level);
  const leaders=new Set([6,7,8,9,10,11,12].flatMap(level=>mixesFor('pirate',level).map(mix=>mix[0].tier)));
  assert.ok(leaders.size>=3,'several leader tiers on the upper ladder: '+[...leaders]);
});
test('every combat contract template is rank scaled, the others are not',()=>{
  for(const definition of every)assert.equal(!!definition.contract.rankScaled,['intercept','strike','favour','convoy','recovery','operation'].includes(definition.contract.variant),definition.id);
  const intercept=pick('intercept'),delivery=pick('delivery');
  assert.equal(scaledCredits(delivery,100,12),100);
  assert.equal(scaledCredits(intercept,100,0),100);
});
test('pay rises monotonically with level and with war on real contracts',()=>{
  for(const variant of ['intercept','convoy','strike']){
    const byWar=[0,1,2,3].map(war=>atWar(variant,war)).filter(Boolean);
    assert.ok(byWar.length>=2,variant+' needs two war levels in the sample');
    for(const definition of byWar){
      for(const level of levels.slice(1))assert.ok(lethalityPay(definition,level)>=lethalityPay(definition,level-1)-1e-9,definition.id+' pay at level '+level);
      assert.ok(lethalityPay(definition,MAX_LEVEL)>lethalityPay(definition,0));
    }
    // A mix is drawn per contract, so only the trend is asserted: war work never pays clearly less at the same level.
    for(let i=1;i<byWar.length;i++)for(const level of [0,4,8,12])assert.ok(lethalityPay(byWar[i],level)>=lethalityPay(byWar[i-1],level)*.6,'war pay '+variant+' L'+level);
  }
});
test('war raises the level by 1 (war 1-2) or 2 (war 3) instead of a class jump; raiders hunting a ward skip it and are a tier lower',()=>{
  const calm={id:'x',contract:{variant:'intercept',rankScaled:true,war:0}};
  const level=(war,at)=>threatOfShips(opposition({...calm,contract:{...calm.contract,war}},at));
  assert.equal(level(1,4),level(0,5),'war 1 is one level up');
  assert.equal(level(2,4),level(0,5));
  assert.equal(level(3,4),level(0,6),'war 3 is two levels up');
  const convoy=pick('convoy');
  const run={definitionSnapshot:convoy,members:[{level:6}]},group=JSON.stringify(convoy.nodes).match(/"group":"(ambush\d)"/)[1];
  const specs=runOpposition(run,group,{hullId:'starfury',name:'Raider',role:'attacker'}),plain=opposition(convoy,6,{war:false});
  assert.ok(specs.every(spec=>tierOrder.indexOf(spec.tier)>=0&&spec.strength===undefined));
  assert.ok(specs.reduce((sum,spec)=>sum+shipThreat(spec.hullId,spec.tier),0)<=threatOfShips(plain)+1e-9,'ward raiders are no stronger than the plain level');
});
test('the hulls come from the side being fought; a strike uses the enemy navy',()=>{
  const strike=pick('strike'),side={earth:['starfury','artemis','hyperion','omega'],narn:['frazi','thentus','dagkar','vorchan','gquan','tloth'],centauri:['sentri','maximus','octurion'],minbari:['nial','torotha','tinashi','sharlin']}[strike.contract.enemy];
  for(const level of levels)for(const ship of opposition(strike,level))assert.ok(side.includes(ship.hullId),ship.hullId+' at L'+level+' for '+strike.contract.enemy);
  const pirates=['salt-jackal','starfury','frazi','sentri','thentus','dagkar','vorchan','hyperion','tloth'];
  for(const level of levels)for(const ship of opposition(pick('intercept',0),level))assert.ok(pirates.includes(ship.hullId));
});
test('gear odds follow the toughest crew: none for fighters, 35 % for a frigate leader, certain for a capital, odds from the tier table',()=>{
  const intercept=every.find(item=>item.contract.variant==='intercept'&&levels.every(level=>!bountyAt(item,level)));// a captain brings gear of its own (contract-variety.test.mjs)
  assert.equal(tierGear(intercept,0),null);
  const ships=level=>contractOpposition(intercept,level);
  const mediumLevel=levels.find(level=>ships(level).some(ship=>ship.class==='medium'||ship.class==='capital'));
  assert.ok(mediumLevel!==undefined&&mediumLevel>=6,'a frigate is on the ladder: '+mediumLevel);
  const gear=tierGear(intercept,mediumLevel),prize=ships(mediumLevel).find(ship=>ship.class==='capital')??ships(mediumLevel).find(ship=>ship.class==='medium');
  assert.equal(gear.chance,prize.class==='capital'?.5:.35);assert.equal(gear.odds.Rare,captainTiers[prize.tier].rarePercent);
  const favour=pick('favour');if(favour)assert.equal(tierGear(favour,12),null,'a favour keeps its own reward');
  const rolls=Array.from({length:2000},(_,n)=>gearRoll('mission-'+n+'-x')<.35).filter(Boolean).length/2000;
  assert.ok(rolls>.3&&rolls<.4,'the roll is about 35 %: '+rolls);
});
test('the threat summary reads like a card',()=>{
  assert.equal(threatSummary([{hullId:'starfury',tier:'veteran',class:'light'},{hullId:'starfury',tier:'standard',class:'light'}]),'Veteran-led Starfury pair');
  assert.equal(threatSummary([{hullId:'salt-jackal',tier:'green',class:'light'}]),'Green Salt Jackal');
  assert.equal(threatSummary([{hullId:'thentus',tier:'standard',class:'medium'},{hullId:'salt-jackal',tier:'green',class:'light'},{hullId:'salt-jackal',tier:'green',class:'light'}]),'Standard Thentus frigate with 2 Salt Jackal escorts');
});

function accept(definition,account={}){
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  Object.assign(pilot.account,account);
  const definitions=[...sweepDefinitions.filter(item=>item.id!==definition.id),definition];
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  return {region,pilot,definitions,graph:()=>region.missionGraph};
}
test('the card shows level, threat, pay and gear for the viewing level; the run spawns that opposition and keeps it',()=>{
  const definition=pick('intercept'),base=definition.rewards.credits;
  for(const level of [0,3,6,9,12]){
    const {region,pilot,definitions,graph}=accept(definition,{contractLevel:level});
    const view=missionView(region,pilot,definitions);
    const card=[...view.contracts??[],...view.offers??[]].find(row=>row.id===definition.id);
    assert.ok(card,'the contract is on the terminal');
    assert.equal(card.rewards.credits,scaledCredits(definition,base,level),'pay at level '+level);
    assert.equal(card.contract.level,level);
    assert.equal(card.contract.threat,threatSummary(contractOpposition(definition,level)));
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision},definitions),graph().notice);
    const run=graph().runs.at(-1),ships=findMissionEntities(region,run,'toll-collectors');
    assert.equal(run.members[0].level,level,'the committed level is stored on the run');
    // From level 10 the second wing waits in run.waves (mission-waves.mjs); every ship of the opposition is spawned or pending.
    const pending=(run.waves??[]).flatMap(wave=>wave.specs);
    assert.deepEqual([...ships.map(ship=>ship.hullId),...pending.map(spec=>spec.hullId)],opposition(definition,level).map(entry=>entry.hullId),'spawned hulls at level '+level);
    assert.deepEqual([...ships.map(ship=>ship.captainTier),...pending.map(spec=>spec.tier)],opposition(definition,level).map(entry=>entry.tier),'spawned tiers at level '+level);
    // the pilot's level moving later does not change the run in progress
    pilot.account.contractLevel=0;assert.equal(committedLevel(run),level);
  }
});
test('a failed run settles the level down and the result screen record carries "from -> to"; pay uses the committed level',()=>{
  const definition=pick('intercept'),game=accept(definition,{contractLevel:5});
  assert.ok(missionOrder(game.region,game.pilot,{action:'accept',missionId:definition.id,offerRevision:game.graph().worldRevision},game.definitions),game.graph().notice);
  advanceMissionSystem(game.region,definition.nodes.intercept.timeout+5,game.definitions);
  const run=game.graph().runs.at(-1);
  assert.equal(run.stage,'failure');
  assert.equal(game.pilot.account.contractLevel,4);
  assert.deepEqual(game.pilot.account.missionResult.contractLevel,{from:5,to:4});
  assert.equal(memberBaseCredits(run,run.members[0]),scaledCredits(definition,run.rewardCredits,5));
});
test('the reward line carries the possible gear',()=>{
  assert.match(rewardLine({credits:440,possibleGear:'Rare (35 %)'}),/^440 cr per pilot \+ possible gear: Rare \(35 %\)$/);
});
test('a skirmish is not a war: no strike contracts in 2258, strikes once the war is on',()=>{
  const early=generateMissionContracts('rank-test',2258,0).filter(definition=>definition.contract.variant==='strike');
  assert.equal(early.length,0,'no strike before the 2259 war');
  assert.ok(generateMissionContracts('rank-test',2260,0).some(definition=>definition.contract.variant==='strike'),'strikes exist during the war');
});
