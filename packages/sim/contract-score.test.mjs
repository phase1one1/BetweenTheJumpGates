// Co-op contract scoring and presence (owner 2026-11-28). Real generated contracts, real accept and settle entry points, real damage through applyHit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {applyHit} from './flight-combat.mjs';
import {destroyShip} from './flight-traffic.mjs';
import {weapons} from './flight-content.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';
import {SCORE_RULES,definitionLeaves,scoreOf,settleCoop} from './contract-score.mjs';
import {resultSections} from '../../apps/client/mission-result-ui.mjs';

const gearRewards={rewardFamily:'mixed',odds:{Regular:0,Rare:100,Unique:0}};
const base=variant=>sweepDefinitions.find(definition=>definition.contract?.variant===variant);
const withGear=definition=>({...definition,rewards:{...definition.rewards,...gearRewards}});

// A real run: `names` are the pilots (the first accepts at the issuing berth). Returns the region, pilots and run lookup.
function start(definition,names=['ace']){
  const region=newRegion(),world=region.get(definition.contact.systemId),defs=[...sweepDefinitions.filter(entry=>entry.id!==definition.id),definition];
  const pilots=names.map(name=>{addPilot(world,name,name);const pilot=world.pilots.get(name);pilot.legalId='seat:'+name;pilot.account.credits=1000;return pilot;});
  prepare(region,definition,pilots[0]);
  for(const pilot of pilots)place(region,pilot,definition.contact.systemId,{portId:definition.contact.portId});
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},defs),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  return {region,pilots,run,defs,advance:seconds=>advanceMissionSystem(region,seconds,defs)};
}
const farPort=(region,not)=>{for(const [id,world] of region)if(id!==not){const site=world.sites.find(entry=>entry.kind==='port');if(site)return {systemId:id,portId:site.id};}};
const markedShips=game=>{const group=Object.entries(game.run().groups).find(([,record])=>record.config.hostile)[0];return {group,ships:findMissionEntities(game.region,game.run(),group),systemId:game.run().groups[group].systemId};};
// Hits a ship with the real weapon and damage path until it is destroyed, as pilot `attacker` would.
function shoot(region,systemId,ship,attacker){
  const world=region.get(systemId);
  for(let n=0;n<4000&&ship.hull>0;n++)applyHit(ship,weapons.furyPulse,100,null,{world,attackerId:attacker.id});
  assert.ok(ship.hull<=0,'the marked ship went down');
  destroyShip(world,ship,attacker.id);
}
const claimsOf=run=>run.rewardV2.frozen.claims;

test('choice completion uses only its explicit result system, never a scene or remote collection berth',()=>{
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'one','One');world.pilots.get('one').legalId='one';
  addPilot(region.get('wayfarer'),'two','Two');region.get('wayfarer').pilots.get('two').legalId='two';
  const run={stage:'success',node:'end',members:[],definitionSnapshot:{nodes:{end:{at:{systemId:'epsilon',portId:'station'},objective:{type:'choice',systemId:'wayfarer'}}}}};
  const settle=finish=>settleCoop(region,run,{keys:['one','two'],finish});
  assert.deepEqual([...settle({kind:'dock',systemId:'epsilon',portId:'station'}).present],['two']);
  assert.deepEqual([...settle({kind:'atCompletion'}).present],['two']);
  delete run.definitionSnapshot.nodes.end.objective.systemId;
  assert.deepEqual([...settle({kind:'dock',systemId:'wayfarer',portId:'wayfarer-port'}).present],['one','two']);
  run.stage='failure';assert.deepEqual([...settle({kind:'dock',systemId:'wayfarer',portId:'wayfarer-port'}).present],['one','two']);
  run.stage='success';run.definitionSnapshot.nodes.end.objective={type:'travel',systemId:'epsilon'};
  assert.deepEqual([...settle({kind:'dock',systemId:'wayfarer',portId:'wayfarer-port'}).present],['one']);
});

test('every objective type a generated contract uses has a scoring rule, and every authored type declares one',()=>{
  const types=new Set();
  for(const year of [2258,2259,2260,2261,2262])for(let epoch=0;epoch<6;epoch++)for(const contract of generateMissionContracts('score',year,epoch))for(const leaf of definitionLeaves(contract))types.add(leaf.type);
  assert.ok(types.size>=5,'generated contracts use several objective types: '+[...types]);
  types.delete('choice');// an answer earns no score: it is no work, and the first answer stands for the whole crew
  for(const type of types)assert.ok(SCORE_RULES[type]&&SCORE_RULES[type]!=='none','contract objective type '+type+' has no scoring rule');
  for(const definition of missionDefinitions)for(const leaf of definitionLeaves(definition))assert.ok(leaf.type in SCORE_RULES,'authored objective type '+leaf.type+' does not declare a scoring rule');
});

test('intercept: the worker who does all the damage gets the gear, both pilots get the credits',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace','bob']),[ace,bob]=game.pilots;
  const {ships,systemId}=markedShips(game);
  for(const pilot of game.pilots)place(game.region,pilot,systemId,{position:[0,0,0]});
  game.advance(1);
  for(const ship of ships)shoot(game.region,systemId,ship,ace);
  game.advance(1);
  const run=game.run();assert.equal(run.stage,'success');
  assert.ok(scoreOf(run,'seat:ace')>=100*ships.length,'damage plus the finisher bonus: '+scoreOf(run,'seat:ace'));
  assert.equal(scoreOf(run,'seat:bob'),0);
  const claims=claimsOf(run);
  assert.ok(run.rewardV2.slots['seat:ace'].item&&run.rewardV2.slots['seat:bob'].item,'both seats rolled committed gear');
  assert.ok(['pending','delivered'].includes(claims['seat:ace'].itemStatus));
  assert.equal(claims['seat:bob'].itemStatus,'none');
  assert.ok(claims['seat:ace'].credits>0&&claims['seat:bob'].credits>0,'both are paid');
  assert.equal(claims['seat:bob'].cashPaid,true);
  assert.ok(bob.account.credits>1000,'helper paid');
  assert.ok(ace.account.items?.length>0&&!bob.account.items?.length,'only the top scorer holds the item');
  const result=bob.account.missionResult;
  assert.equal(result.coop.top.name,'ace');assert.equal(result.coop.you,0);assert.equal(result.coop.youGetItem,false);assert.equal(result.coop.itemTo,'ace');
  assert.equal(ace.account.missionResult.coop.youGetItem,true);
  const rows=resultSections(result).sections.find(section=>section.id==='score').rows;
  assert.match(rows[0].text,/^Top score: ace [\d,]+ · you 0$/);
});

test('intercept: a helper docked in another system gets no credits and sees the reason',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace','bob']),[ace,bob]=game.pilots;
  const {ships,systemId}=markedShips(game),away=farPort(game.region,systemId);
  place(game.region,ace,systemId,{position:[0,0,0]});place(game.region,bob,away.systemId,{portId:away.portId});
  game.advance(1);
  const before=bob.account.credits;
  for(const ship of ships)shoot(game.region,systemId,ship,ace);
  game.advance(1);
  const run=game.run(),claim=claimsOf(run)['seat:bob'];
  assert.equal(run.stage,'success');
  assert.ok(claim.absent&&claim.credits===0&&claim.itemStatus==='none');
  assert.equal(bob.account.credits,before);
  assert.match(bob.account.missionResult.absent,/^You weren't in .+ when the job was done\.$/);
  assert.equal(bob.account.missionResult.credits,0);
  assert.ok(claimsOf(run)['seat:ace'].credits>0);
  const sections=resultSections(bob.account.missionResult).sections;
  assert.ok(sections.some(section=>section.id==='absent')&&!sections.some(section=>section.id==='score'));
});

test('intercept: a helper who jumped out within the last 60 s still counts as present',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace','bob']),[ace,bob]=game.pilots;
  const {ships,systemId}=markedShips(game),away=farPort(game.region,systemId);
  place(game.region,ace,systemId,{position:[0,0,0]});place(game.region,bob,systemId,{position:[50,0,0]});
  game.advance(1);
  place(game.region,bob,away.systemId,{portId:away.portId});
  for(const ship of ships)shoot(game.region,systemId,ship,ace);
  game.advance(1);
  assert.equal(claimsOf(game.run())['seat:bob'].absent,undefined);
  assert.ok(claimsOf(game.run())['seat:bob'].credits>0);
});

test('intercept with no damage dealt: a tie goes to the pilot who accepted',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace','bob']);
  const {ships,systemId}=markedShips(game);
  for(const pilot of game.pilots)place(game.region,pilot,systemId,{position:[0,0,0]});
  game.advance(1);
  for(const ship of ships){ship.hull=0;ship.destroyed=true;}
  game.advance(1);
  const claims=claimsOf(game.run());
  assert.ok(['pending','delivered'].includes(claims['seat:ace'].itemStatus));assert.equal(claims['seat:bob'].itemStatus,'none');
});

test('solo intercept: the pilot is paid and rolls the gear as before',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace']),[ace]=game.pilots;
  const {ships,systemId}=markedShips(game);
  place(game.region,ace,systemId,{position:[0,0,0]});game.advance(1);
  for(const ship of ships)shoot(game.region,systemId,ship,ace);
  game.advance(1);
  const claim=claimsOf(game.run())['seat:ace'];
  assert.equal(game.run().stage,'success');
  assert.ok(claim.credits>0&&['pending','delivered'].includes(claim.itemStatus)&&!claim.absent);
  assert.equal(ace.account.missionResult.coop.youGetItem,true);
});

test('escort: the pilot who stays with the ward scores by time; one far away scores nothing',()=>{
  const game=start(base('convoy'),['ace','bob']),[ace,bob]=game.pilots,run=game.run();
  const leaf=definitionLeaves({nodes:{n:run.definitionSnapshot.nodes[run.node]}}).find(item=>item.type==='escort');
  assert.ok(leaf,'the first node of a convoy contract escorts the freighter');
  const record=run.groups[leaf.group],ward=findMissionEntities(game.region,run,leaf.group)[0];
  place(game.region,ace,record.systemId,{position:[ward.x+80,ward.y,ward.z]});
  place(game.region,bob,record.systemId,{position:[ward.x+9000,ward.y,ward.z]});
  for(let n=0;n<30;n++){
    const ship=findMissionEntities(game.region,game.run(),leaf.group)[0];
    place(game.region,ace,record.systemId,{position:[ship.x+80,ship.y,ship.z]});// the pilot keeps formation
    game.advance(1);
    if(game.run().node!==run.node)break;
  }
  assert.ok(scoreOf(game.run(),'seat:ace')>=3,'escort seconds scored: '+scoreOf(game.run(),'seat:ace'));
  assert.equal(scoreOf(game.run(),'seat:bob'),0);
});

test('delivery: the carrier scores the +200 completion',()=>{
  const game=start(base('delivery'),['ace','bob']),[ace]=game.pilots,run=game.run();
  const leaf=definitionLeaves(run.definitionSnapshot).find(item=>item.type==='deliver');
  place(game.region,ace,leaf.systemId,{portId:leaf.portId});
  game.advance(1);
  assert.equal(game.run().stage,'success');
  assert.equal(scoreOf(game.run(),'seat:ace'),200);assert.equal(scoreOf(game.run(),'seat:bob'),0);
});

test('save compatibility: a run saved before scoring settles by the old rules, and a frozen claim pays as stored',()=>{
  const definition=withGear(base('intercept')),game=start(definition,['ace','bob']),[ace,bob]=game.pilots;
  const {ships,systemId}=markedShips(game),away=farPort(game.region,systemId);
  // The saved shape of a run in progress before this feature: no scoring fields at all.
  const live=game.run();for(const field of ['scoreRules','acceptedBy','scores','seen','scored'])delete live[field];
  game.region.missionGraph=JSON.parse(JSON.stringify(game.region.missionGraph));
  place(game.region,ace,systemId,{position:[0,0,0]});place(game.region,bob,away.systemId,{portId:away.portId});
  for(const ship of markedShips(game).ships){ship.hull=0;ship.destroyed=true;}
  game.advance(1);
  const run=game.run(),claims=claimsOf(run);
  assert.equal(run.stage,'success');
  assert.equal(claims['seat:bob'].absent,undefined,'the old rule paid every connected pilot wherever they were');
  assert.ok(claims['seat:ace'].credits>0&&claims['seat:bob'].credits>0);
  assert.ok(['pending','delivered'].includes(claims['seat:ace'].itemStatus)&&['pending','delivered'].includes(claims['seat:bob'].itemStatus),'old runs keep a gear item per pilot');
  assert.equal(run.scores,undefined);
  // A claim frozen by the old code (no coop view, no absent field) collects as stored.
  for(const claim of Object.values(claims)){delete claim.coop;delete claim.absent;}
  game.region.missionGraph=JSON.parse(JSON.stringify(game.region.missionGraph));
  const stored=game.run();
  assert.doesNotThrow(()=>{collectSharedRewards(game.region,stored,ace);collectSharedRewards(game.region,stored,bob);});
  assert.equal(stored.rewardV2.frozen.claims['seat:ace'].cashPaid,true);
  assert.equal(ships.length>0,true);
});
