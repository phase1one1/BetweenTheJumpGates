import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {advanceBountyHunters,launchStandingHunt,warshipHuntRange} from './bounty-hunters.mjs';
import {huntBand,huntBands,huntHail,huntSenders,huntSettleSeconds,standingHuntSeconds} from './standing-hunters.mjs';
import {setInput,snapshot,tick as flightTick} from './flight.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {standingDockDenied} from './dock-clearance.mjs';
import {moveAlertTraffic,reactToAttack,trafficWeapon} from './flight-traffic.mjs';
import {negotiateWithdrawal} from './npc-parley.mjs';
import {publicEnemy,standingBand} from './faction-standing.mjs';
import {setWorldAccessContext} from './consequences.mjs';
import {worldRegions} from './world-region.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {settleStanding,contractStandingNote} from './mission-standing-effects.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

// A pilot 5 km beyond the gate, in the slowest starter unless a test says otherwise.
function setup({system='vesari_gate',standing={narn:-12},fit='frontier-hauler',world=createWorld(system),id='pilot'}={}){
  addPilot(world,id,'Pilot',fit);
  const pilot=world.pilots.get(id),{gate}=world,scale=1+5000/Math.hypot(gate.x,gate.z);
  Object.assign(pilot,{x:gate.x*scale,y:0,z:gate.z*scale,docked:false,legalId:'seat-'+id});
  Object.assign(pilot.account,{missionStanding:standing,credits:1000,missionReceipts:[{missionId:'any',outcome:'success'}]});
  return {world,pilot};
}
const always=()=>0,never=()=>.999;
const advance=(world,seconds,random=always)=>{for(let left=seconds;left>0;left-=5)advanceBountyHunters(world,Math.min(5,left),moveAlertTraffic,random);};
const hunters=world=>(world.raiders??[]).filter(ship=>ship.standingHunterFaction);
const chasing=world=>hunters(world).filter(ship=>!ship.withdrawal&&!ship.destroyed&&!ship.disabled);
const gapOf=value=>huntBand(value).gap;
const readySeconds=huntSettleSeconds+60;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clearSky=world=>{world.raiders=[];};

test('public enemy keeps its own title inside the enemy band',()=>{
  assert.equal(publicEnemy(-89),false);assert.equal(publicEnemy(-90),true);
  assert.equal(standingBand(-90),'enemy');assert.equal(standingBand(-60),'enemy');
});

test('nobody hunts at −9, a hunt comes at −10, and the lowest standing sends it',()=>{
  const quiet=setup({standing:{narn:-9}});advance(quiet.world,7200);assert.equal(hunters(quiet.world).length,0);
  const {world,pilot}=setup({standing:{drazi:-11,narn:-10,ranger:-99}});
  advance(world,huntSettleSeconds-5);assert.equal(hunters(world).length,0,'not within the settling time after arrival');
  advance(world,65);
  assert.ok(chasing(world).length>=2);
  assert.ok(hunters(world).every(ship=>ship.standingHunterFaction==='drazi'),'the lowest sends it, and the Rangers never do');
  assert.match(world.raiders.find(ship=>ship.standingHunterFaction).bountyHail,/Drazi/);
  assert.ok(!pilot.account.lawNotice,'the hail is not shown a second time over the crosshair');
});

test('a lower band never sends a weaker group, and warships start at −60',()=>{
  const group=value=>{const {world,pilot}=setup();return launchStandingHunt(world,pilot,{faction:'earth',band:huntBand(value)},()=>.5);};
  const strength=ships=>ships.reduce((sum,ship)=>sum+(ship.maxHull+ship.maxArmor+ship.maxShield)*trafficWeapon(ship).damage,0);
  const groups=[-10,-30,-60,-90].map(group);
  for(let i=1;i<groups.length;i++){
    assert.ok(groups[i].length>groups[i-1].length);
    assert.ok(strength(groups[i])>strength(groups[i-1]));
    assert.ok(huntBands[i].gap<=huntBands[i-1].gap&&huntBands[i].chance>=huntBands[i-1].chance);
  }
  assert.deepEqual(groups.map(ships=>ships.filter(ship=>ship.huntWarship).length>0),[false,false,true,true]);
  assert.ok(groups[3].some(ship=>['omega','nova'].includes(ship.hullId)),'a capital ship leads the fleet');
});

test('the gap holds in every system and after each ending, and a restart keeps it',()=>{
  const {world,pilot}=setup();advance(world,readySeconds);assert.ok(chasing(world).length);
  advance(world,standingHuntSeconds);assert.equal(chasing(world).length,0,'the hunt gives up');
  clearSky(world);
  const second=createWorld('ragesh');world.pilots.delete(pilot.id);second.pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:second.gate.x*2.5,y:0,z:second.gate.z*2.5});
  pilot.account=JSON.parse(JSON.stringify(pilot.account));
  advance(second,gapOf(-12)-120);assert.equal(hunters(second).length,0,'the same gap in the next system');
  advance(second,120+readySeconds);assert.ok(hunters(second).length,'and then another hunt');
});

test('falling into a lower band shortens the wait to that band’s gap',()=>{
  const {world,pilot}=setup();pilot.account.bountyChecks={standing:gapOf(-12)};
  pilot.account.missionStanding.narn=-65;advance(world,5);
  assert.ok(pilot.account.bountyChecks.standing<=gapOf(-65));
});

test('the chance is a roll, not a clock',()=>{
  const {world}=setup();advance(world,3600,never);assert.equal(hunters(world).length,0);
});

test('a pilot can pay in the slowest starter: the group leaves, standing stays, the whole gap starts',()=>{
  const {world,pilot}=setup();advance(world,readySeconds);
  const [ship]=chasing(world);ship.inTransit=false;
  const {withdrawalOffer:offer}=negotiateWithdrawal(world,pilot,{kind:'traffic',id:ship.id},1);
  assert.equal(offer.price,huntBand(-12).price);
  pilot.account.credits=1;
  const poor=negotiateWithdrawal(world,pilot,{...offer,action:'pay-withdrawal'},2);
  assert.match(poor.line,/gate or a port/);assert.ok(chasing(world).length,'nothing changed');
  pilot.account.credits=1000;
  negotiateWithdrawal(world,pilot,{...offer,action:'pay-withdrawal'},3);
  assert.equal(chasing(world).length,0);
  assert.equal(pilot.account.credits,1000-offer.price);assert.equal(pilot.account.missionStanding.narn,-12);
  assert.ok(pilot.account.bountyChecks.standing>gapOf(-12)-10);
});

test('a fleet takes no payment and says how to escape',()=>{
  const {world,pilot}=setup({standing:{narn:-95}});
  const [ship]=launchStandingHunt(world,pilot,{faction:'narn',band:huntBand(-95)},()=>.5);ship.inTransit=false;
  const reply=negotiateWithdrawal(world,pilot,{kind:'traffic',id:ship.id},1);
  assert.equal(reply.withdrawalOffer,undefined);assert.match(reply.line,/no price.*gate or a port/);
});

function fly({value,fit,policy,at=5000,seconds=170}){
  const {world,pilot}=setup({standing:{earth:value},fit});
  const scale=1+at/Math.hypot(world.gate.x,world.gate.z);
  Object.assign(pilot,{x:world.gate.x*scale,z:world.gate.z*scale});
  const ships=launchStandingHunt(world,pilot,{faction:'earth',band:huntBand(value)},()=>.5),bot=createBot();
  const nearest=Math.min(...ships.map(ship=>range(ship,pilot)));
  for(let i=0;i<seconds*30&&chasing(world).length&&!pilot.trainingRecoverySeconds;i++){
    const input=policy==='fight'?bot.step(pilot,{hostiles:chasing(world)}):{...steerToward(pilot,world.gate),thrust:1};
    setInput(world,pilot.id,{strafe:0,lift:0,roll:0,brake:false,fire:false,kinetic:false,...input,seq:i+1});
    flightTick(world,1/30);
  }
  return {world,pilot,ships,nearest,alive:!pilot.trainingRecoverySeconds&&pilot.hull>0};
}
test('the slowest starter can fight off the first band, and the kills cost no standing or heat',()=>{
  const {world,pilot,ships,alive}=fly({value:-12,fit:'frontier-hauler',policy:'fight'});
  assert.ok(alive);assert.ok(ships.every(ship=>ship.destroyed||ship.disabled||ship.hull<=0));
  assert.equal(pilot.account.missionStanding.earth,-12);
  assert.equal(pilot.account.localHeat?.[world.systemId]??0,0);
  assert.equal(pilot.account.combatRecord?.civilianKills??0,0);
});
test('every band can be outrun to the gate from as far out as a hunt can start',()=>{
  for(const fit of ['frontier-hauler','kestrel-interceptor'])for(const value of [-12,-40,-70,-95]){
    const {world,ships,alive,nearest}=fly({value,fit,policy:'flee',at:14500});
    assert.ok(alive,fit+' '+value);assert.equal(chasing(world).length,0);
    assert.ok(nearest>=6000,'nothing arrives on top of the pilot');
    if(value<=-60)assert.ok(ships.every(ship=>!ship.huntWarship||ship.withdrawal||ship.destroyed));
  }
});
test('warships arrive beyond their own weapons, away from the way to safety, and leave without using the gate',()=>{
  for(const faction of huntSenders)for(const value of [-60,-90]){
    const {world,pilot}=setup({standing:{[faction]:value}});
    const ships=launchStandingHunt(world,pilot,{faction,band:huntBand(value)},()=>.5);
    const warships=ships.filter(ship=>ship.huntWarship);
    assert.ok(warships.every(ship=>range(ship,pilot)>trafficWeapon(ship).range),faction);
    assert.ok(warships.every(ship=>range(ship,world.gate)>range(pilot,world.gate)),faction);
    assert.ok(range(warships[0],pilot)>=warshipHuntRange*.9);
    Object.assign(pilot,{x:world.gate.x,y:0,z:world.gate.z});
    for(let i=0;i<30*12;i++)flightTick(world,1/30);
    assert.ok(!(world.raiders??[]).some(ship=>ship.huntWarship&&!ship.destroyed),faction+' warships are gone');
  }
});

test('hunts wait for room for the whole group and for the sender’s patrols to be elsewhere',()=>{
  const crowd=setup({standing:{narn:-95}}),filler=[];
  for(let i=0;i<shipBudgetFor('vesari_gate',0);i++)filler.push({id:'f'+i,kind:'freighter',hull:1,x:0,y:0,z:0});
  crowd.world.targets.push(...filler);advance(crowd.world,3600);
  assert.equal(hunters(crowd.world).length,0);
  crowd.world.targets=crowd.world.targets.filter(ship=>!filler.includes(ship));advance(crowd.world,60);
  assert.equal(hunters(crowd.world).length,6);
  const near=setup({standing:{narn:-65}});
  near.world.traffic.push({id:'patrol',kind:'patrol',faction:'narn',hull:10,x:near.pilot.x+900,y:0,z:near.pilot.z});
  advance(near.world,3600);assert.equal(hunters(near.world).length,0);
});

test('no hunt at Babylon 5, in a replay, in training, in protected space, too far out or during a story mission',()=>{
  const blocked=(label,change,options)=>{const rig=setup(options);change(rig);advance(rig.world,3600);assert.equal(hunters(rig.world).length,0,label);};
  blocked('Babylon 5',()=>{},{system:'epsilon'});
  blocked('replay',({world})=>worldRegions.set(world,{trainingReplay:true}));
  blocked('opening missions',({pilot})=>{pilot.account.missionReceipts=[];});
  blocked('protected space',({world,pilot})=>Object.assign(pilot,{x:world.gate.x,z:world.gate.z}));
  blocked('too far from a gate or port',({world,pilot})=>Object.assign(pilot,{x:world.gate.x*7,z:world.gate.z*7}));
  blocked('docked',({pilot})=>{pilot.docked=true;});
  blocked('jump',({pilot})=>{pilot.jump={phase:'charge'};});
  blocked('a call',({world})=>{world.frontierEncounter={id:'call'};});
  blocked('a battle',({world})=>{world.clash={phase:'live'};});
  blocked('another attacker',({world,pilot})=>world.traffic.push({id:'x',kind:'raider',hull:10,aggressor:pilot.id,x:0,y:0,z:0}));
  blocked('a boarding',({world,pilot})=>world.traffic.push({id:'x',kind:'freighter',hull:10,disabled:true,boardingState:'boarding',boardingPilotId:pilot.id,x:0,y:0,z:0}));
  blocked('orders from that faction',({pilot})=>{pilot.account.missionSide={faction:'narn',seconds:60};});
  blocked('a contract for that faction',({pilot})=>{pilot.account.contractSide={faction:'narn',seconds:60};});
  const definition=missionDefinitions.find(d=>d.kind!=='contract');
  blocked('a story mission',({world,pilot})=>setWorldAccessContext(world,()=>({runs:[{stage:'active',definitionSnapshot:definition,members:[{id:pilot.legalId}]}]})));
});

test('a hunt ends in protected space, with new orders and when the standing recovers',()=>{
  for(const change of [
    ({world,pilot})=>Object.assign(pilot,{x:world.gate.x,y:0,z:world.gate.z}),
    ({pilot})=>{pilot.account.missionSide={faction:'narn',seconds:60};},
    ({pilot})=>{pilot.account.missionStanding.narn=-9;},
  ]){const rig=setup();advance(rig.world,readySeconds);assert.ok(chasing(rig.world).length);change(rig);advance(rig.world,1);assert.equal(chasing(rig.world).length,0);}
});

test('two pilots: one is hunted, the other may help freely, and leaving strands nothing',()=>{
  const {world,pilot}=setup();
  const {pilot:friend}=setup({world,id:'friend',standing:{}});
  advance(world,readySeconds);const group=chasing(world);
  assert.equal(group.length,2,'the same size with two pilots');
  assert.ok(group.every(ship=>ship.aggressor===pilot.id));
  reactToAttack(world,group[0],friend,1e6);
  assert.equal(friend.account.localHeat?.[world.systemId]??0,0);assert.equal(group[0].aggressor,pilot.id);
  recordNpcDestruction(world,friend.account,{...group[1],hull:0},10,friend.legalId);
  assert.equal(friend.account.combatRecord.kills,1);assert.equal(friend.account.combatRecord.civilianKills,0);
  world.pilots.delete(pilot.id);advance(world,20);
  assert.equal(chasing(world).length,0,'the hunt goes home');
  assert.equal(friend.account.bountyChecks?.standing,undefined);
});

test('the same seed gives the same hunt',()=>{
  const run=()=>{const {world,pilot}=setup({standing:{centauri:-95}});world.rngState=7;
    for(let i=0;i<400;i++)advanceBountyHunters(world,5,moveAlertTraffic);
    return JSON.stringify([hunters(world),pilot.account.bountyChecks]);};
  assert.equal(run(),run());
});

test('every hail names a price or none, both ways out and the way back, and fits the comms log',()=>{
  for(const faction of huntSenders)for(const band of huntBands){
    const hail=huntHail(faction,band,'A callsign of 24 letters');
    assert.ok(hail.length<=300,faction+' '+band.id+' '+hail.length);
    assert.match(hail,/gate or (a )?port/);assert.match(hail,/[Rr]elief work/);assert.match(hail,/Babylon 5/);
    assert.equal(hail.includes(String(band.price)),band.price>0);assert.doesNotMatch(hail,/[{}]/);
  }
});

test('a fleet in flight stays inside the snapshot budget',()=>{
  const {world,pilot}=setup({standing:{earth:-95}});launchStandingHunt(world,pilot,{faction:'earth',band:huntBand(-95)},()=>.5);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot(world)))<65536);
});

test('Babylon 5 never closes its dock to a public enemy, so the way back stays open',()=>{
  for(const faction of huntSenders){
    const {world,pilot}=setup({system:'epsilon',standing:{[faction]:-95}});
    assert.equal(standingDockDenied(world,pilot,'station'),false,faction);
  }
});

test('real Babylon 5 survey repairs Ranger standing and relief escort repairs the lowest faction',()=>{
  const all=Array.from({length:8},(_,epoch)=>generateMissionContracts('standing-test',2258,epoch,{flags:{}})).flat();
  const survey=all.find(d=>d.contact.portId==='station'&&d.contract.variant==='observation');
  const relief=all.find(d=>d.contact.portId==='station'&&d.contract.variant==='convoy');
  assert.ok(survey);assert.ok(relief);
  const account={missionStanding:{ranger:-95,narn:-50}};
  assert.match(contractStandingNote(survey.contract,account),/Rangers/);
  settleStanding(account,{stage:'success',definitionSnapshot:survey},[]);assert.equal(account.missionStanding.ranger,-85);
  settleStanding(account,{stage:'failure',definitionSnapshot:relief},[]);assert.equal(account.missionStanding.ranger,-85);
  settleStanding(account,{stage:'success',definitionSnapshot:relief},[]);assert.equal(account.missionStanding.ranger,-75);
});
