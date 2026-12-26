// What can happen in a raider contract after the first pass, the operation, and captains who get away. Real generated contracts through the real
// mission system; the test stages the kills. contract-twists-flown.test.mjs flies the same contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {advanceMissionSystem,autoJoinMissions,missionOrder,missionSystemView} from './mission-system.mjs';
import {locate,tickRegion} from './regional.mjs';
import {flightDistance,missionWorld} from './mission-routes.mjs';
import {acceptContract} from './contract-flight-support.mjs';
import {place} from './mission-autoplay-support.mjs';
import {contractEdition} from './contract-bounty.mjs';
import {contractOpposition,opposition,shipThreat,rivalSlips,tierGear,memberBaseCredits,RAIDER_MAX_SHIPS,MAX_LEVEL} from './combat-rank-scaling.mjs';
import {settleRival,rivalsOf,RIVALS_MAX,LOOSE_MAX} from './rivals.mjs';
import {tierOrder} from './npc-captains.mjs';
import {TWISTS} from './contract-twists.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {confirmRecovery} from './flight.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';

const jobs=['twist-a','twist-b','twist-c'].flatMap(seed=>[2258,2260].flatMap(year=>Array.from({length:8},(_,epoch)=>generateMissionContracts(seed,year,epoch)).flat()));
const intercepts=jobs.filter(def=>def.contract.scene),operations=jobs.filter(def=>def.contract.variant==='operation');
const twisted=kind=>intercepts.find(def=>def.contract.twist===kind&&def.contract.jumps===0);
const advance=(game,seconds=1)=>{for(let n=0;n<seconds;n++)advanceMissionSystem(game.region,1,game.definitions);};
const fly=(game,seconds)=>{for(let n=0;n<seconds*30;n++){advanceMissionSystem(game.region,1/30,game.definitions);tickRegion(game.region,1/30);if(game.run().stage!=='active')return;}};
const kill=(game,group)=>{for(const ship of game.ships(group))Object.assign(ship,{hull:0,destroyed:true});};
// A strong pack comes in two waves: go on until nothing of the group is left.
const clear=(game,group)=>{const {run}=game,at=run().node;for(let n=0;n<40&&run().stage==='active'&&run().node===at;n++){kill(game,group);advance(game);}};
const hurt=ship=>Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.3});
const join=(game,group)=>{const [ship]=game.ships(group),{crew}=game;for(const pilot of crew)game.moveTo(pilot,ship);};
function begin(def,options){
  const game=acceptContract(def,options);
  for(const pilot of game.crew.slice(1))if(!game.order({action:'helpAndTrack'},pilot))throw Error(game.region.missionGraph.notice);
  game.moveTo=(pilot,ship)=>place(game.region,pilot,game.run().groups[ship.missionGroup].systemId,{position:[ship.x+400,ship.y,ship.z]});
  advance(game);return game;
}
const said=(game,pattern)=>(game.run().hailEvents??[]).some(hail=>pattern.test(hail.text));
const bonusText=game=>(game.run().bonuses??[]).map(row=>row.text).join(' ');

test('about three in four raider contracts have a twist, all kinds come up, and the card gives none away',()=>{
  const share=intercepts.filter(def=>def.contract.twist).length/intercepts.length;
  assert.ok(share>.65&&share<.85,'share '+share);
  for(const kind of Object.keys(TWISTS))assert.ok(twisted(kind),kind);
  for(const def of intercepts.filter(def=>def.contract.twist).slice(0,40)){
    const {card}=acceptContract(def,{level:5}),text=JSON.stringify(card);
    assert.ok(!text.includes('bonuses')&&!text.includes('"twist"'),def.id);
    for(const node of Object.values(def.nodes).slice(1))assert.ok(!text.includes(node.title)&&!text.includes(node.text),def.id+' '+node.title);
  }
});

test('ignored, every twist still ends in success on the marked flight alone, with no extra pay',()=>{
  for(const kind of ['runner','caller','heavier']){
    const game=begin(twisted(kind),{level:5});kill(game,'toll-collectors');
    advance(game,400);
    assert.equal(game.run().stage,'success',kind+' at '+game.run().node);
    assert.deepEqual(game.run().bonuses??[],[],kind);
  }
});

test('the courier: stopping it pays, before or after the marked flight',()=>{
  for(const first of [true,false]){
    const game=begin(twisted('runner'),{level:5}),plain=game.run().sharedBonus??0;
    if(first)kill(game,'runner');
    advance(game,2);kill(game,'toll-collectors');advance(game,2);
    if(!first){assert.equal(game.run().node,'chase');kill(game,'runner');advance(game,2);}
    assert.equal(game.run().stage,'success');assert.match(bonusText(game),/records were recovered/);
    assert.ok(game.run().sharedBonus>plain);
    assert.equal(said(game,/isn’t fighting|running for the gate|making for the gate/i)&&first,false,'nobody announces a courier that is already down');
  }
});
test('the courier breaks away when the flight is hurt and leaves through the gate',()=>{
  const game=begin(twisted('runner'),{level:5}),[runner]=game.ships('runner');join(game,'toll-collectors');
  assert.ok(runner.missionHold);
  hurt(game.ships('toll-collectors')[0]);fly(game,3);
  assert.ok(!runner.missionHold,'it is under way');
});

test('the call for help: silenced in time nobody comes; otherwise raiders arrive and the caller leaves',()=>{
  for(const silence of [true,false]){
    const game=begin(twisted('caller'),{level:5});join(game,'toll-collectors');advance(game,2);
    assert.equal(game.ships('reinforcements').length,0);
    if(silence){kill(game,'caller');advance(game,90);assert.equal(game.ships('reinforcements').length,0);}
    else{
      advance(game,80);assert.ok(game.ships('reinforcements').length>0,'help came');
      fly(game,25);assert.ok(!game.ships('caller').some(ship=>!ship.destroyed&&!ship.escaped&&ship.hull>0&&!ship.jumpingOut&&!ship.missionDeparted),'the caller is off');
    }
    kill(game,'toll-collectors');advance(game,3);
    assert.equal(game.run().stage,'success','reinforcements never hold the pay back');
    assert.equal(/call for help/.test(bonusText(game)),silence);
  }
});

test('raiders who give up: let them go, refuse, stay silent, or shoot them anyway; the contract is won each time',()=>{
  const outcome=act=>{
    const game=begin(twisted('surrender'),{level:5});join(game,'toll-collectors');
    for(const ship of game.ships('toll-collectors'))hurt(ship);
    advance(game,2);assert.equal(game.run().node,'offer');
    assert.ok(game.ships('toll-collectors').every(ship=>ship.missionHoldFire),'they stop firing');
    act(game);advance(game,2);return game;
  };
  const choose=id=>game=>assert.ok(game.order({action:'choose',choiceId:id}),game.region.missionGraph.notice);
  const spared=outcome(choose('accept'));assert.equal(spared.run().stage,'success');assert.match(bonusText(spared),/left their cargo/);
  for(const go of [choose('refuse'),game=>advance(game,61)]){
    const game=outcome(go);assert.equal(game.run().node,'finish');
    kill(game,'toll-collectors');advance(game,2);
    assert.equal(game.run().stage,'success');assert.match(bonusText(game),/None of the raiders/);
  }
  const shot=outcome(game=>kill(game,'toll-collectors'));assert.equal(shot.run().stage,'success');assert.deepEqual(shot.run().bonuses,[]);
  const late=outcome(choose('refuse'));advance(late,241);assert.equal(late.run().stage,'success','running out of time after the offer keeps the pay');
});

// ---- the heavier ship ----------------------------------------------------------------------------------------------------------------------
const awaited=(options,def=twisted('heavier'))=>{
  const game=begin(def,{level:8,...options});join(game,'toll-collectors');
  game.before=game.crew.map(pilot=>pilot.account.credits);game.paid=(n=0)=>game.crew[n].account.credits-game.before[n];
  clear(game,'toll-collectors');return game;
};
const headStart=game=>game.run().definitionSnapshot.nodes.warned.timeout;
const arrive=game=>{advance(game,headStart(game)+1);assert.equal(game.run().node,'heavier');assert.equal(game.ships('heavier').length,1);};
const work=game=>game.run().definitionSnapshot.contract.workSystemId;
const dockUp=(game,pilot=game.pilot)=>{const at=locate(game.region,pilot.id).sites.filter(site=>site.kind==='port').at(-1);place(game.region,pilot,work(game),{portId:at.id});};
const jumpOut=(game,pilot=game.pilot)=>place(game.region,pilot,work(game)==='epsilon'?'wayfarer':'epsilon',{position:[0,0,0]});
const panel=(game,pilot=game.pilot)=>missionSystemView(game.region,pilot,game.definitions).active;

test('the port warns of the heavier ship by radio, asks nothing, and the panel says what is coming and that the pay is safe',()=>{
  const game=awaited(),view=panel(game),ship=game.run().definitionSnapshot.nodes.heavier.enter[0].ships[0].name;
  assert.equal(game.run().node,'warned');assert.ok(game.ships('toll-collectors').every(ship=>ship.destroyed),'the whole flight is down first');
  const hails=missionHailsFor(game.region,game.pilot).filter(hail=>hail.id.endsWith(':warned:backup'));
  assert.equal(hails.length,1);assert.ok(hails[0].text.includes(ship)&&/bonus/.test(hails[0].text));
  assert.notEqual(view.objectiveType,'choice');assert.ok(!view.scene&&!view.actions.some(action=>action.action==='choose'));
  assert.match(view.alert,/pay is safe/);assert.equal(view.clockLabel,'It arrives in');assert.ok(view.timeLeft>0&&view.timeLeft<=headStart(game));
  assert.equal(view.systemId,work(game));assert.ok(locate(game.region,'ace').sites.some(site=>site.id===view.siteId&&site.kind==='port'),'the marker leads to a berth');
  arrive(game);
  const later=panel(game);assert.match(later.alert,/pay is safe/);assert.equal(later.targetId,game.ships('heavier')[0].id,'now it leads to the ship');
});

test('the heavier ship suits the level; destroying it pays more than running out of time, which costs nothing',()=>{
  for(const level of [1,8,20,45]){
    const stay=awaited({level});arrive(stay);
    const [ship]=stay.ships('heavier');
    assert.ok(!['hyperion','omega','nova','gquan'].includes(ship.hullId));
    const pack=contractOpposition(stay.run().definitionSnapshot,level).reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0);
    assert.ok(shipThreat(ship.hullId,ship.captainTier)<=pack*1.6,'L'+level+' '+ship.hullId+' '+ship.captainTier);
    kill(stay,'heavier');advance(stay,2);
    assert.equal(stay.run().stage,'success');assert.match(bonusText(stay),/heavier/);
    const late=awaited({level});arrive(late);advance(late,301);
    assert.equal(late.run().stage,'success');assert.deepEqual(late.run().bonuses,[]);
    assert.ok(late.paid()>0&&stay.paid()>late.paid(),'L'+level);
  }
});

test('docking or jumping out ends it at once with the same pay, before the ship arrives and after',()=>{
  const late=awaited();advance(late,headStart(late)+302);
  for(const go of [dockUp,jumpOut])for(const after of [false,true]){
    const game=awaited();if(after)arrive(game);else advance(game,5);
    go(game);advance(game,2);
    assert.equal(game.run().stage,'success',go.name+' '+after);assert.deepEqual(game.run().bonuses,[]);
    assert.equal(game.paid(),late.paid(),'the full pay');
    if(!after){assert.equal(game.ships('heavier').length,0);assert.ok(!game.run().groups.heavier,'it never comes for a pilot who has gone');advance(game,headStart(game)+5);assert.equal(game.ships('heavier').length,0);}
  }
});

test('the head start is long enough to fly home in the slowest starter ship, and longer from a far site than from a near one',()=>{
  const rows=intercepts.filter(def=>def.contract.twist==='heavier').map(({nodes})=>{
    const {systemId,position}=nodes.intercept.enter.find(effect=>effect.group==='toll-collectors'),world=missionWorld(systemId);
    const ways=[world.gate,...world.sites.filter(site=>site.kind==='port')].map(site=>flightDistance(systemId,position,[site.x,site.y,site.z]));
    return {metres:Math.min(...ways),seconds:nodes.warned.timeout};
  }).sort((a,b)=>a.metres-b.metres);
  for(const {metres,seconds} of rows)assert.ok(seconds>metres/300+6,Math.round(metres)+' m in '+seconds+' s');
  assert.ok(rows.at(-1).seconds>rows[0].seconds);
});

test('a jump that is only charging does not end it',()=>{
  const game=awaited();game.pilot.jump={phase:'charging',remaining:5};advance(game,2);assert.equal(game.run().node,'warned');
  game.pilot.jump=null;advance(game,2);assert.equal(game.run().stage,'active');
});

test('a pilot who loses the ship to it keeps the pay',()=>{
  const game=awaited();arrive(game);
  Object.assign(game.pilot,{hull:0,trainingRecoverySeconds:recoveryReadySeconds});advance(game,3);
  assert.equal(game.run().stage,'active','it waits for the pilot to take the new ship');
  assert.ok(confirmRecovery(locate(game.region,'ace'),'ace',game.pilot.account.shipGeneration??0));assert.ok(game.pilot.docked);
  advance(game,2);assert.equal(game.run().stage,'success');assert.ok(game.paid()>0);assert.deepEqual(game.run().bonuses,[]);
});

test('co-op: one pilot goes home, the other fights on for as long as it takes, and both are paid',()=>{
  for(const go of [dockUp,jumpOut])for(const after of [false,true]){
    const game=awaited({pilots:['ace','bee']});if(after)arrive(game);
    go(game,game.crew[1]);advance(game,3);assert.equal(game.run().stage,'active',go.name+' leaves the other one in it');
    if(!after)arrive(game);
    advance(game,120);assert.equal(game.run().node,'heavier');// longer than an absent pilot is remembered elsewhere
    kill(game,'heavier');advance(game,2);
    assert.equal(game.run().stage,'success');assert.ok(game.paid(0)>0);assert.equal(game.paid(1),game.paid(0),go.name+' '+after);
  }
  const both=awaited({pilots:['ace','bee']});arrive(both);dockUp(both);advance(both,2);assert.equal(both.run().stage,'active');
  jumpOut(both,both.crew[1]);advance(both,2);assert.equal(both.run().stage,'success','the last one to go ends it');
});

test('co-op: a pilot who leaves the mission or loses the connection strands nothing',()=>{
  const left=awaited({pilots:['ace','bee']});
  assert.ok(left.order({action:'leave'},left.crew[1]),left.region.missionGraph.notice);
  dockUp(left);advance(left,2);assert.equal(left.run().stage,'success','a former member in the system does not hold it open');
  const lost=awaited({pilots:['ace','bee']});arrive(lost);
  const world=locate(lost.region,'bee'),[,bee]=lost.crew;world.pilots.delete('bee');
  dockUp(lost);advance(lost,2);assert.equal(lost.run().stage,'success');
  world.pilots.set('bee',bee);autoJoinMissions(lost.region,[bee]);collectSharedRewards(lost.region,lost.run(),bee);// as the server does on a return
  assert.equal(lost.paid(1),lost.paid(0),'paid on the return');
});

test('a run stored while the heavier ship was still a choice keeps its choice',()=>{
  const def=structuredClone(twisted('heavier')),{warned,heavier}=def.nodes;
  def.version=15;
  def.nodes.warned={title:'A heavier ship is coming',speaker:{name:'Port control',role:'Port control',channel:'message'},text:warned.text,objective:{type:'choice'},
    choices:[{id:'leave',label:'Leave with full pay',consequence:'You go before it arrives.',effects:[],next:'success'},{id:'stay',label:'Stay for a bonus',consequence:'The heavier ship jumps in.',effects:[],next:'heavier'}],
    timeout:60,failureBranches:[{cause:'timeout',next:'success',turn:true}],onFailure:'success'};
  heavier.objective={type:'destroy',group:'heavier'};
  validateMissionDefinitions([def]);
  const choose=(game,id)=>assert.ok(game.order({action:'choose',choiceId:id}),game.region.missionGraph.notice);
  const stay=awaited({},def);assert.equal(panel(stay).objectiveType,'choice');choose(stay,'stay');advance(stay,2);
  assert.equal(stay.ships('heavier').length,1);dockUp(stay);advance(stay,2);assert.equal(stay.run().stage,'active','the old step ends only with the ship or the clock');
  kill(stay,'heavier');advance(stay,2);assert.equal(stay.run().stage,'success');assert.match(bonusText(stay),/heavier/);
  const leave=awaited({},def);choose(leave,'leave');advance(leave,2);assert.equal(leave.run().stage,'success');
  const silent=awaited({},def);advance(silent,61);assert.equal(silent.run().stage,'success');assert.equal(silent.ships('heavier').length,0);
});

test('a contract stored before the twists keeps its definition and ends as it did',()=>{
  const def=structuredClone(intercepts.find(def=>!def.contract.twist&&def.contract.jumps===0));
  for(const key of ['variedPacks','rivals','twist'])delete def.contract[key];
  delete def.closingHails;
  const game=begin(def,{level:20});clear(game,'toll-collectors');
  assert.equal(game.run().stage,'success');assert.equal(game.run().bonuses,undefined);assert.equal(game.pilot.account.rivals,undefined);
});

test('above level 15 the packs vary by seed at the same threat, and stay raider packs',()=>{
  for(const level of [16,20,35,MAX_LEVEL]){
    const kinds=new Set(),threats=[];
    for(const def of intercepts.filter(def=>def.contract.variedPacks)){
      const ships=contractOpposition(def,level);
      assert.ok(ships.length>=1&&ships.length<=RAIDER_MAX_SHIPS);assert.ok(ships.every(ship=>ship.class!=='capital'));
      kinds.add(ships.map(ship=>ship.hullId).sort().join('+'));threats.push(ships.reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0));
    }
    assert.ok(kinds.size>=5,'L'+level+': '+[...kinds]);
    assert.ok(Math.max(...threats)/Math.min(...threats)<2,'L'+level+' '+Math.min(...threats)+'-'+Math.max(...threats));
  }
});

// ---- operations --------------------------------------------------------------------------------------------------------------------------
const operation=operations.find(def=>def.contract.jumps===0);
test('a board carries an operation fairly often: three linked fights that pay better than three contracts do for one',()=>{
  const share=operations.length/(3*2*8*new Set(jobs.map(def=>def.contact.portId)).size);
  assert.ok(share>.2&&share<.7,'share '+share);
  const pay=rows=>rows.reduce((sum,def)=>sum+def.rewards.credits,0)/rows.length;
  assert.ok(pay(operations)>2*pay(intercepts),pay(operations)+' against '+pay(intercepts));
  for(const def of operations){
    assert.deepEqual(Object.keys(def.nodes),['patrol','hideout','captain']);
    assert.ok(new Set(def.contract.route).size<=2);
    for(const level of [3,10,25]){
      const threat=group=>{const spec=Object.values(def.nodes).flatMap(node=>node.enter).find(effect=>effect.group===group).ships[0];return opposition(def,level,{shift:spec.tierShift??0}).reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0);};
      assert.ok(threat('patrol')<=threat('captain-flight')*1.25,def.id+' L'+level);
      assert.ok(tierGear(def,level),'gear at level '+level);
    }
  }
});
test('an operation is sure to give gear only from the level that opens it',()=>{
  const [def]=operations,needed=def.requirements.contractLevel;
  assert.equal(tierGear(def,needed).chance,1);assert.ok(tierGear(def,needed-1).chance<1);
});
test('an operation needs contract level 3',()=>{
  const game=acceptContract(intercepts.find(def=>def.contact.portId===operation.contact.portId),{level:2}),definitions=[...game.definitions,operation];
  const row=()=>missionSystemView(game.region,game.pilot,definitions).contracts.find(entry=>entry.id===operation.id);
  const take=()=>missionOrder(game.region,game.pilot,{action:'accept',missionId:operation.id,offerRevision:game.region.missionGraph.worldRevision},definitions);
  assert.equal(row().eligible,false);assert.match(row().blockedReason,/contract level 3/);assert.equal(take(),false);
  game.pilot.account.contractLevel=3;assert.ok(row().eligible,row().blockedReason);assert.ok(take());
});
test('an operation runs its three fights in order, tells the pilot what is next, and pays once with gear',()=>{
  const game=begin(operation,{level:6}),before=game.pilot.account.credits;
  assert.equal(game.run().node,'patrol');join(game,'patrol');advance(game,2);assert.ok(said(game,/three/i));
  kill(game,'patrol');advance(game,3);assert.equal(game.run().node,'hideout');
  assert.equal(game.pilot.account.credits,before,'nothing is paid in between');
  kill(game,'hideout-flight');advance(game,3);assert.equal(game.run().node,'captain');
  assert.equal(game.ships('captain-flight')[0].name.includes(operation.contract.captain.ship),true,game.ships('captain-flight')[0].name);
  kill(game,'captain-flight');advance(game,3);
  assert.equal(game.run().stage,'success');assert.ok(game.pilot.account.credits>before+operation.rewards.credits);
  assert.ok(game.pilot.account.missionResult.rewards?.items?.length||JSON.stringify(game.pilot.account.missionResult).includes('gear')||game.run().rewardV2,'gear');
});
test('an operation that ends early pays for the fights already won, by the clock or by giving up',()=>{
  for(const stop of [game=>advance(game,operation.nodes.hideout.timeout+2),game=>game.order({action:'abandon'})]){
    const game=begin(operation,{level:6}),before=game.pilot.account.credits;
    kill(game,'patrol');advance(game,3);stop(game);advance(game,2);
    assert.equal(game.run().stage,'failure');
    const paid=game.pilot.account.credits-before;
    assert.ok(paid>0&&paid<operation.rewards.credits,'paid '+paid);assert.match(bonusText(game),/patrol was destroyed/);
  }
  const none=begin(operation,{level:6}),before=none.pilot.account.credits;none.order({action:'abandon'});advance(none,2);assert.equal(none.pilot.account.credits,before);
});
test('an operation goes on when a member leaves, and the one who comes back is in it again',()=>{
  const game=begin(operation,{level:6,pilots:['ace','bee','cat']}),[,bee,cat]=game.crew,run=game.run();
  kill(game,'patrol');advance(game,3);
  assert.ok(game.order({action:'leave'},game.pilot),game.region.missionGraph.notice);
  const home=locate(game.region,cat.id);home.pilots.delete(cat.id);// a dropped connection
  advance(game,3);assert.equal(run.stage,'active');assert.equal(run.node,'hideout');
  kill(game,'hideout-flight');advance(game,3);assert.equal(run.node,'captain','the fight is still there for the rest');
  home.pilots.set(cat.id,cat);autoJoinMissions(game.region,[cat]);// membership outlasts the connection
  for(const pilot of [bee,cat])game.moveTo(pilot,game.ships('captain-flight')[0]);
  const before=[bee,cat].map(pilot=>pilot.account.credits);
  kill(game,'captain-flight');advance(game,3);assert.equal(run.stage,'success');
  [bee,cat].forEach((pilot,i)=>assert.ok(pilot.account.credits>before[i],pilot.id+' is paid'));
});

// ---- captains who get away -----------------------------------------------------------------------------------------------------------------
const led=intercepts.filter(def=>def.contract.rivals&&def.contract.jumps===0&&contractOpposition(def,12)[0]?.captain);
function escape(){
  for(const def of led)for(const pilots of [['ace','bee']]){
    const game=begin(def,{level:12,pilots});
    if(!rivalSlips(game.run().definitionSnapshot,game.run().id))continue;
    return game;
  }
  throw Error('no captain slips');
}
test('a badly hurt captain can escape once: part of the pay, no gear, and every pilot of the run remembers the name',()=>{
  const game=escape(),def=game.run().definitionSnapshot,[captain]=game.ships('toll-collectors');join(game,'toll-collectors');
  assert.ok(captain.jumpOutAt>0);
  assert.match(game.card.brief.success,/escapes, the job pays 60%/);
  for(const ship of game.ships('toll-collectors').slice(1))Object.assign(ship,{hull:0,destroyed:true});
  hurt(captain);for(const pilot of game.crew)Object.assign(pilot,{x:captain.x+5000});
  fly(game,60);assert.ok(captain.escaped||game.run().groups['toll-collectors'].outcomes[captain.id].departed,'the captain is gone');
  for(const group of ['toll-collectors','runner','heavier'])if(game.run().stage==='active')clear(game,group);
  if(game.run().stage==='active')advance(game,125);
  assert.equal(game.run().stage,'success',game.run().node);
  assert.ok(game.run().drivenOff);
  const {rewards}=def,full=memberBaseCredits({...game.run(),drivenOff:undefined},game.run().members[0]),part=memberBaseCredits(game.run(),game.run().members[0]);
  assert.ok(part<full&&part>full*.4,part+' of '+full+' '+rewards.credits);
  for(const pilot of game.crew){
    const [row]=rivalsOf(pilot.account);assert.equal(row.state,'loose');assert.equal(row.name,def.contract.captain.name);
    assert.ok(JSON.stringify(pilot.account.missionResult.effects).includes('got away'));
  }
  // A later contract brings the captain back with the memory of it, a better crew, the full bounty and certain gear.
  const {account}=game.pilot,back=intercepts.filter(next=>next.contract.epoch>row0(account).epoch).map(next=>contractEdition(next,12,account)).find(next=>next.contract.returning);
  assert.ok(back,'the captain comes back');
  assert.equal(back.contract.captain.name,def.contract.captain.name);
  const taunt=back.nodes.intercept.hails.find(hail=>hail.id==='raider-taunt').text;assert.notEqual(taunt,def.contract.captain.taunt);
  const pack=contractOpposition(back,12);assert.ok(pack[0].captain);assert.ok(tierGear(back,12));
  assert.ok(pack.every(ship=>tierOrder.indexOf(ship.tier)>=0));
  const again=begin(intercepts.find(next=>next.id===back.id&&contractEdition(next,12,account).contract.returning),{level:12,account:{rivals:account.rivals}});
  assert.ok(again.ships('toll-collectors')[0].name.includes(back.contract.captain.ship),again.ships('toll-collectors')[0].name);
  assert.ok(!again.ships('toll-collectors')[0].jumpOutAt,'not a second time');
  clear(again,'toll-collectors');if(again.run().stage==='active')advance(again,200);
  assert.equal(again.run().stage,'success');
  assert.deepEqual(rivalsOf(again.pilot.account).map(row=>row.state),['gone']);
  // Gone for good: no card leads with that captain again.
  for(const next of intercepts)assert.notEqual(contractEdition(next,12,again.pilot.account).contract.captain?.name,back.contract.captain.name);
});
const row0=account=>rivalsOf(account)[0];
test('the list of rivals is capped and a damaged one is read as empty',()=>{
  const account={rivals:[null,{name:7},'x',{name:'Odd',state:'fled'}]};assert.deepEqual(rivalsOf(account),[]);assert.deepEqual(rivalsOf({rivals:{}}),[]);
  const run=(name,extra)=>({stage:'success',definitionId:'contract-x',level:5,members:[],definitionSnapshot:{contract:{rivals:true,epoch:1,captain:{name,ship:'Ship '+name},...extra}}});
  for(let i=0;i<60;i++){
    settleRival(account,{...run('Captain '+i),drivenOff:{captain:'Captain '+i,systemId:'epsilon'}});
    if(i%2)settleRival(account,run('Captain '+i,{returning:{systemId:'epsilon',meetings:1}}));
    assert.ok(account.rivals.length<=RIVALS_MAX&&account.rivals.filter(row=>row.state==='loose').length<=LOOSE_MAX);
  }
  assert.ok(!JSON.stringify(account).includes('null'));
  assert.doesNotThrow(()=>contractEdition(led[0],12,{rivals:'broken'}));
});
