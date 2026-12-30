// What the cards promise is what the mission does: conditional equipment, a target wanted alive, the clinic job, the wait line and the broken compact.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {applyHit} from './combat-strike.mjs';
import {resolvePrizeDamage,DISABLE_HULL_FRACTION} from './boarding.mjs';
import {TAKE_ALIVE_TICKS} from './named-killer.mjs';
import {weapons} from './flight-content.mjs';
import {gearOffer,toldRewards} from './gear-offer.mjs';
import {rewardLine} from './mission-brief.mjs';
import {objectiveLine} from './mission-objective-lines.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {contactPrograms} from './contact-confidence.mjs';
import {compactCard,permitFacts} from './compact-summary.mjs';

const byId=id=>missionDefinitions.find(row=>row.id===id);
test('equipment that hangs on the way through a mission is told as such, and never promised to a pilot who cannot reach it',()=>{
  const conditional=missionDefinitions.filter(row=>row.rewards?.gearWhen);
  assert.ok(conditional.length>=4);
  for(const definition of conditional){
    const told=toldRewards(definition,{compact:'vorlon'});
    assert.equal(told.gear,'depends',definition.id);
    assert.equal(told.gearWhen,undefined,definition.id+' keeps the condition to itself');
    assert.match(rewardLine(told),/depending on what you do/);
  }
  const finale=byId('ch4-into-the-fire');
  assert.equal(gearOffer(finale,{compact:null}),'never');assert.equal(gearOffer(finale,{compact:'shadow'}),'depends');
  assert.equal(toldRewards(finale,{compact:null}).rewardFamily,undefined);
  assert.doesNotMatch(rewardLine(toldRewards(finale,{compact:null})),/equipment|gear|system/i);
  // Certain equipment stays a plain promise.
  const plain=generateMissionContracts('plain-gear',2258,0).find(row=>row.rewards?.rewardFamily&&!row.rewards.gearWhen);
  assert.ok(plain);
  assert.equal(toldRewards(plain,{}),plain.rewards);
});

// The stolen ship of the recovery contract, spawned by the real definition.
function stolenShip(){
  const definition=generateMissionContracts('alive',2258,0).find(row=>row.contract.relationship==='mara_venn'),node=definition.nodes.disable;
  const region=createRegion(),spawn=node.enter.find(row=>row.group==='hijacker'),world=region.get(spawn.systemId);
  addPilot(world,'p','Pilot');
  const run={id:'r',stage:'active',title:definition.title,node:'disable',members:[{id:'p'}],groups:{},receipts:[],definitionSnapshot:definition};
  applyMissionEffect(region,{},run,spawn,'spawn');
  const ship=findMissionEntities(region,run,'hijacker')[0];
  Object.assign(ship,{shield:0,armor:0});world.tick=1000;
  return {world,ship};
}
test('a target wanted alive survives the hit that disables it and the rest of the salvo, but not fire that goes on',()=>{
  const weapon={...Object.values(weapons).find(row=>row.damage>0&&!row.shieldPulse&&row.primitive!=='guided_projectile'),damage:5000};
  const {world,ship}=stolenShip(),source={world,attackerId:'p'};
  const strike=()=>{const before=ship.hull;applyHit(ship,weapon,0,undefined,source);return resolvePrizeDamage(world,ship,before);};
  assert.equal(ship.takeAlive,true);
  assert.equal(strike(),true,'one enormous hit disables it');
  assert.equal(ship.disabled,true);assert.ok(Math.abs(ship.hull-ship.maxHull*DISABLE_HULL_FRACTION)<1e-6);
  world.tick+=TAKE_ALIVE_TICKS-1;strike();assert.ok(ship.hull>0,'shots already in the air do nothing');
  world.tick+=1;strike();assert.equal(ship.hull,0,'a pilot who keeps firing destroys it');
  // Ordinary mission targets die as before.
  const other=stolenShip();delete other.ship.takeAlive;applyHit(other.ship,weapon,0,undefined,{world:other.world,attackerId:'p'});assert.equal(other.ship.hull,0);
});

test('a ship wanted alive breaks up if an ally who shoots to destroy did most of the damage, whoever lands the last hit',()=>{
  const weapon={...Object.values(weapons).find(row=>row.damage>0&&!row.shieldPulse&&row.primitive!=='guided_projectile'),damage:5000};
  for(const [attackerId,noQuarter,destroyed] of [['ally',true,true],['ally',false,false],['p',true,false]]){
    const {world,ship}=stolenShip();world.traffic.push({...structuredClone({id:'ally',hull:100}),...(noQuarter&&{noQuarter:true})});
    applyHit(ship,weapon,0,undefined,{world,attackerId});
    assert.equal(ship.hull===0,destroyed,attackerId+(noQuarter?' without quarter':''));
  }
  for(const [first,last,destroyed] of [['ally','p',true],['p','ally',false]]){
    const {world,ship}=stolenShip();world.traffic.push({id:'ally',hull:100,noQuarter:true});
    applyHit(ship,{...weapon,damage:ship.maxHull*.6},0,undefined,{world,attackerId:first});assert.ok(ship.hull>ship.maxHull*DISABLE_HULL_FRACTION);
    applyHit(ship,{...weapon,damage:ship.maxHull*.4},0,undefined,{world,attackerId:last});
    assert.equal(ship.hull===0,destroyed,first+' did most, '+last+' the last hit');
  }
});

test('the clinic job names the clinic, what it needs and who thanks the pilot, for everything it can ask for',()=>{
  const asked=new Set();
  for(let epoch=0;epoch<24;epoch++){
    const job=generateMissionContracts('clinic',2260,epoch).find(row=>row.contract.relationship==='ha_rin'),goods=job.nodes.supply.objective;
    asked.add(goods.commodityId);
    assert.ok(contactPrograms.ha_rin.words[goods.commodityId],'words for '+goods.commodityId);
    assert.match(job.premise,/Ha’Rin runs the clinic on Narn/);assert.match(job.brief.job,new RegExp(goods.quantity+' units'));
    assert.equal(job.closingHails.success.speaker,'Ha’Rin');
    if(goods.commodityId==='ore')assert.doesNotMatch(job.brief.job+job.stakes,/\bbuy/i,'ore is sold nowhere');
  }
  assert.equal(asked.size,2);
});

test('every passive wait says what the pilot waits for',()=>{
  let waits=0;
  for(const definition of missionDefinitions)for(const node of Object.values(definition.nodes??{}))for(const item of leafObjectives(node.objective))if(item.type==='wait'){
    waits++;const line=objectiveLine(definition,item);
    if(item.label)assert.equal(line,item.noHold?item.label:item.label+' · '+item.seconds+' s');else assert.match(line,/^(Hold|Wait|Stand by)/,definition.id);assert.doesNotMatch(line,/confirmation|operation update/);
    if(item.until)assert.notEqual(line,'Stand by',definition.id);
  }
  assert.ok(waits>15);
  assert.equal(objectiveLine({nodes:{a:{enter:[{type:'spawn',group:'g',ships:[{name:'Mercy Bell'}]}]}}},{type:'wait',seconds:0,until:{groupDeparted:'g'}}),'Wait for Mercy Bell to leave');
});

test('whoever heard the compact broken remembers it, and nobody dead does',()=>{
  const remembered=options=>compactCard('vorlon','broken',options).rows.find(row=>row.id==='remember').text;
  assert.equal(remembered({broker:byId('compact-vorlon-quill-break').contact.name}),'Neris Quill will remember.');
  assert.match(permitFacts('vorlon',{year:2259,flags:{}}).breakCost.join(' '),/Kosh will remember/);
  for(const after of [{year:2260,flags:{'canon.koshDead':true}},{year:2261,flags:{}}])assert.doesNotMatch(permitFacts('vorlon',after).breakCost.join(' '),/Kosh/);
});
test('a step that ends when a friend gets away or is lost asks the pilot to see her off, not to wait for her end',()=>{
  const definition=missionDefinitions.find(row=>row.id==='ch4-apotheosis'),line=objectiveLine(definition,definition.nodes.run.objective);
  assert.match(line,/^Wait for .*Night Scale to leave$/);
  const left=objectiveLine(definition,definition.nodes.run.objective,null,undefined,{settled:group=>group!=='coop-night-scale'});
  assert.equal(left,'Wait for Night Scale to leave','a ship that has gone or is lost is not waited for');
});
