// The patron finale (owner plan 2026-12-11), on real content through the real entry points:
//  1. 4.2 Into the Fire's named patron gift (rewards.namedGear), solo and wing settlement;
//  2. the homeworld roads close when the ancients leave (location-access.mjs travelAuthorized, patron-departure.mjs);
//  3. a Ranger who signs with Morden loses the White Star (ship-shop.mjs withdrawRangerCommission).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,locate,plotCourse,regionalState,requestJump,tickRegion} from './regional.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {collectSharedRewards,finalizeSharedRewards} from './mission-shared-rewards.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {attachRestrictedSystems} from '../../apps/server/restricted-systems.mjs';
import {approachLinks} from '../../apps/server/approach-links.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {factRows,permitFacts} from './compact-summary.mjs';
import {patronRoadOpen} from './location-access.mjs';
import {serviceOrder} from './port-services.mjs';
import {visiblePortIntel} from './port-intel.mjs';
import {rangerFitId,rangerQualified,rangerEarned} from './white-star.mjs';
import {returnRangerShip} from './ship-shop.mjs';
import {licenseLevel} from './faction-duty.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';

const DEPARTED='canon.ancientsDeparted';
const chapters123=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];

function region({year=2261,resolved=[...chapters123,'ch4-apotheosis']}={}){
  const r=createRegion();attachRestrictedSystems(r);attachMissionRewardAdapter(r);attachRewardLedger(r,Buffer.alloc(32,7));r.missionOnline=new Set();
  const state=initializeMissionSystem(r,missionDefinitions);state.year=year;state.resolved=[...resolved];state.completed=[...resolved];
  return {region:r,state};
}
function pilotAt(c,systemId,n,{portId,compact,haven,fit}={}){
  const world=c.region.get(systemId);addPilot(world,'p'+n,'Pilot '+n,fit);
  const p=world.pilots.get('p'+n);p.legalId='seat-'+n;p.account.credits=1000;c.region.missionOnline.add(p.legalId);
  const site=portId&&world.sites.find(s=>s.id===portId);
  Object.assign(p,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null},{speed:0});
  applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'red',grant:true},{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
  p.account.patrons={...(compact&&{compact}),...(haven&&{haven:true})};
  return p;
}
const accept=(c,pilot,id)=>missionOrder(c.region,pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
const choose=(c,pilot,choiceId)=>{const run=c.state.runs.at(-1);return missionOrder(c.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions);};
const owns=(pilot,outfit)=>(pilot.account.items??[]).filter(item=>item.baseOutfitId===outfit||item.outfitId===outfit);
// Settle an accepted 4.2 run as a success through the shared settlement helpers (the same ones advanceMissionSystem calls).
function settle(c,run,pilots,answer='obeyed'){
  c.state.flags['ch4.patronAnswer']=answer;run.stage='success';run.rewardCredits=900;
  finalizeSharedRewards(c.region,run,{kind:'atCompletion'});
  for(const pilot of pilots){collectSharedRewards(c.region,run,pilot);collectSharedRewards(c.region,run,pilot);}
}

// ---- 1. the named patron gift ---------------------------------------------------------------------------------------
test('4.2 gives a Vorlon pilot the Harmonic crystal core and a Shadow pilot the Veil phase drive, once, on the result screen',()=>{
  for(const [compact,outfit,name] of [['vorlon','crystalReactor','Harmonic crystal core'],['shadow','phaseDrive','Veil phase drive']]){
    const c=region(),p=pilotAt(c,'copper_exchange',0,{portId:'copper_exchange-port',compact});
    assert.ok(accept(c,p,'ch4-into-the-fire'),c.state.notice);
    const run=c.state.runs.at(-1);
    assert.deepEqual(run.definitionSnapshot.rewards.namedGear,{vorlon:'crystalReactor',shadow:'phaseDrive'});
    settle(c,run,[p]);
    assert.equal(owns(p,outfit).length,1,compact+' pilot holds exactly one '+name);
    assert.equal(owns(p,outfit)[0].rarity,'Unique');
    assert.deepEqual(p.account.missionResult.items.map(item=>[item.name,item.status]),[[name,'received']]);
  }
});

test('a mixed wing gets each pilot’s own patron gift; a pilot with no compact still draws a Unique',()=>{
  const c=region(),v=pilotAt(c,'copper_exchange',0,{portId:'copper_exchange-port',compact:'vorlon'}),
    s=pilotAt(c,'copper_exchange',1,{portId:'copper_exchange-port',compact:'shadow'}),n=pilotAt(c,'copper_exchange',2,{portId:'copper_exchange-port'});
  assert.ok(accept(c,v,'ch4-into-the-fire'),c.state.notice);
  const run=c.state.runs.at(-1);
  assert.deepEqual(Object.keys(run.rewardV2.slots).sort(),['seat-0','seat-1','seat-2']);
  settle(c,run,[v,s,n]);
  assert.equal(owns(v,'crystalReactor').length,1);assert.equal(owns(v,'phaseDrive').length,0);
  assert.equal(owns(s,'phaseDrive').length,1);assert.equal(owns(s,'crystalReactor').length,0);
  assert.equal(n.account.items.length,1,'the unsworn pilot gets one item');
  assert.equal(n.account.items[0].rarity,'Unique');
  assert.ok(!['crystalReactor','phaseDrive'].includes(n.account.items[0].baseOutfitId),'no patron gift without a compact');
});

test('gearWhen still gates the patron gift: a pilot who defied the patron draws from the mission’s list instead',()=>{
  const c=region(),p=pilotAt(c,'copper_exchange',0,{portId:'copper_exchange-port',compact:'vorlon'});
  assert.ok(accept(c,p,'ch4-into-the-fire'));
  settle(c,c.state.runs.at(-1),[p],'defied');
  const [prize]=p.account.items;
  assert.equal(p.account.items.length,1);assert.equal(p.account.missionResult.items.length,1);
  assert.ok(missionDefinitions.find(row=>row.id==='ch4-into-the-fire').rewards.pool.some(row=>row.outfit===prize.baseOutfitId&&row.grade===prize.rarity),prize.name);
  assert.equal(p.account.credits,1900);
});

test('an old 4.2 run pinned before namedGear settles with its old random Unique and does not crash',()=>{
  const c=region(),p=pilotAt(c,'copper_exchange',0,{portId:'copper_exchange-port',compact:'shadow'});
  assert.ok(accept(c,p,'ch4-into-the-fire'));
  const run=c.state.runs.at(-1);
  delete run.definitionSnapshot.rewards.namedGear;run.definitionSnapshot.version=18;
  run.rewardV2.slots={};run.rewardV2.slots['seat-0']={nonce:'00',compact:'shadow',item:c.region.missionRewardAdapter.draw(run,'00',p),actorBonus:0};
  assert.doesNotThrow(()=>settle(c,run,[p]));
  assert.equal(p.account.items.length,1);assert.equal(p.account.items[0].rarity,'Unique');
});

test('the solo (legacy) settlement path seals the same named gift through sealLoot',()=>{
  const c=region(),p=pilotAt(c,'copper_exchange',0,{portId:'copper_exchange-port',compact:'vorlon'});
  const world=locate(c.region,p.id);
  const gear=world.sealLoot(p,{key:'mission:legacy-41',destination:'copper_exchange-port',title:'Into the Fire',rewardFamily:'mixed',odds:{Regular:0,Rare:0,Unique:100},
    namedGear:{vorlon:'crystalReactor',shadow:'phaseDrive'},immediate:true,defer:true});
  assert.equal(gear.baseOutfitId,'crystalReactor');assert.equal(owns(p,'crystalReactor').length,1);
  assert.equal(world.sealLoot(p,{key:'mission:legacy-41',destination:'copper_exchange-port',title:'Into the Fire',rewardFamily:'mixed',namedGear:{vorlon:'crystalReactor'},immediate:true}),undefined,'sealed once');
});

test('namedGear is validated: a compact map naming a catalogue outfit of that compact, with a reward family',()=>{
  const swap=rewards=>missionDefinitions.map(d=>d.id==='ch4-into-the-fire'?{...d,rewards:{...d.rewards,...rewards}}:d);
  assert.doesNotThrow(()=>validateMissionDefinitions(missionDefinitions));
  assert.throws(()=>validateMissionDefinitions(swap({namedGear:{vorlon:'phaseDrive'}})),/namedGear/);
  assert.throws(()=>validateMissionDefinitions(swap({namedGear:{haven:'crystalReactor'}})),/namedGear/);
  assert.throws(()=>validateMissionDefinitions(swap({namedGear:{vorlon:'noSuchOutfit'}})),/namedGear/);
});

// ---- 2. the homeworld roads close ------------------------------------------------------------------------------------
function tryJump(c,pilot,destination){
  const world=locate(c.region,pilot.id);placeAtSlot(world,pilot,0);requestJump(world,pilot.id,{destination});
  const staged=pilot.gateStage?.destination===destination;
  pilot.gateStage=null;pilot.course=null;
  return staged;
}
test('after the ancients leave, jumps and route plans to Z’ha’dum and the Vorlon worlds are refused; the haven road stays open',()=>{
  const c=region();
  const s=pilotAt(c,'sigma_957',0,{compact:'shadow'}),v=pilotAt(c,'valens_passage',1,{compact:'vorlon'}),h=pilotAt(c,'farpoint_relay',2,{haven:true});
  assert.ok(tryJump(c,s,'zhadum'));assert.ok(tryJump(c,v,'vorlon_approach'));assert.ok(tryJump(c,h,'outer_veil'));
  assert.ok(regionalState(c.region,s.id).routes.some(route=>route.destination==='zhadum'));
  assert.ok(approachLinks(c.region,c.region.get('zhadum'),s.account).length);
  c.state.flags[DEPARTED]=true;
  assert.equal(patronRoadOpen(c.state,'shadow'),false);assert.equal(patronRoadOpen(c.state,'haven'),true);
  assert.equal(tryJump(c,s,'zhadum'),false);assert.equal(tryJump(c,v,'vorlon_approach'),false);
  assert.ok(tryJump(c,h,'outer_veil'),'the haven road is unaffected');
  assert.ok(!regionalState(c.region,s.id).routes.some(route=>route.destination==='zhadum'));
  assert.equal(plotCourse(locate(c.region,v.id),v.id,{destination:'vorlon_homeworld'}),false);
  assert.equal(plotCourse(locate(c.region,s.id),s.id,{destination:'zhadum'}),false);
  assert.ok(plotCourse(locate(c.region,h.id),h.id,{destination:'silent_archive'}));
  assert.deepEqual(approachLinks(c.region,c.region.get('zhadum'),s.account),[],'the chart no longer draws the road');
  s.account.portIntel={'zhadum-port':{systemId:'zhadum',portId:'zhadum-port'}};
  assert.deepEqual(visiblePortIntel(c.region,s.account),[]);
});

test('a pilot docked or flying in a closed system is berthed at the road’s origin port with ship, cargo and compact intact',()=>{
  const c=region();
  const docked=pilotAt(c,'zhadum',0,{portId:'zhadum-port',compact:'shadow',fit:'shadow-fighter-envoy'});
  const flying=pilotAt(c,'vorlon_homeworld',1,{compact:'vorlon'}),approach=pilotAt(c,'vorlon_approach',2,{compact:'vorlon'});
  docked.account.commodityCargo={water:3};docked.account.items=[{id:'kept',name:'Kept',template:'hardware',permit:'shadow'}];
  for(const p of [flying,approach])Object.assign(p,{x:200,y:0,z:300,vx:5,speed:5});
  tickRegion(c.region,1/30);
  assert.equal(locate(c.region,docked.id).systemId,'zhadum','nothing moves before the departure');
  c.state.flags[DEPARTED]=true;
  const before=serviceOrder(docked,{id:1,action:'repair'},c.region.get('zhadum'));
  assert.equal(before,undefined);assert.match(docked.account.receipt,/closed/);
  tickRegion(c.region,1/30);
  for(const [p,origin] of [[docked,'sigma_957'],[flying,'valens_passage'],[approach,'valens_passage']]){
    const world=locate(c.region,p.id);
    assert.equal(world.systemId,origin);assert.equal(p.docked,true);
    assert.ok(world.sites.some(site=>site.id===p.portId&&site.kind==='port'),p.portId);
    assert.equal(p.speed,0);assert.match(p.jumpMessage,/beyond the Rim/);
  }
  assert.equal(docked.loadoutId,'shadow-fighter-envoy');assert.deepEqual(docked.account.commodityCargo,{water:3});
  assert.equal(docked.account.patrons.compact,'shadow');assert.equal(docked.account.items[0].id,'kept');
  assert.ok(resolvePilotLoadout(docked),'the patron fighter still resolves (flies and fires) outside the closed system');
  tickRegion(c.region,1/30);
  assert.equal(locate(c.region,docked.id).systemId,'sigma_957','moved once; stays put');
});

test('the compact panel warns before the departure and says the road is closed after it',()=>{
  const before=factRows(permitFacts('vorlon')).find(row=>row.id==='road').text;
  const after=factRows(permitFacts('shadow',{departed:true})).find(row=>row.id==='road').text;
  const haven=factRows(permitFacts('haven',{departed:true})).find(row=>row.id==='road').text;
  assert.match(before,/may not stay open for good/);assert.doesNotMatch(before,/patrons leave|Into the Fire|\d\.\d/,'no episode, no date');
  assert.match(after,/Closed/);assert.doesNotMatch(after,/Open only to you/);
  assert.match(haven,/Open only to you/);assert.doesNotMatch(haven,/Closed|closes/);
  const c=region(),p=pilotAt(c,'epsilon',0,{portId:'station',compact:'shadow'});
  assert.equal(missionSystemView(c.region,p,missionDefinitions).compact.compact.road.closed,false);
  c.state.flags[DEPARTED]=true;
  assert.equal(missionSystemView(c.region,p,missionDefinitions).compact.compact.road.closed,true);
});

// ---- 3. the Ranger who signs with Morden -----------------------------------------------------------------------------
const rangerReceipt={runId:'ranger-run',missionId:'ch5-fall',title:'The Fall',outcome:'success',credits:0,sharedCredits:0,choices:['who'],qualificationOnly:true,policyVersion:2,worker:true};
function broker({ranger=false,claimed=false,flying=false,parked=false}={}){
  const c=region({year:2260,resolved:['ch2-geometry','ch2-coming-of-shadows','ch2-twilight']});c.state.flags['canon.vorlonsRevealed']=true;
  const p=pilotAt(c,'epsilon',0,{portId:'station',fit:flying?rangerFitId:undefined});
  p.account.pull={order:12,ambition:12};p.account.activeShipId=flying?'ranger-commission':'ship-seat-0';
  if(ranger)p.account.missionReceipts=[structuredClone(rangerReceipt)];
  p.account.parkedShips=[];
  if(claimed&&!flying){p.account.rangerCommissionClaimed=true;p.account.parkedShips.push({id:'ranger-commission',portId:'minbar-port',loadoutId:rangerFitId});}
  if(flying)p.account.rangerCommissionClaimed=true;
  if(parked)p.account.parkedShips.push({id:'yard-7',portId:'station',loadoutId:'kestrel-interceptor'});
  p.account.commodityCargo={water:2};
  return {c,p};
}
const signCard=(c,p)=>missionSystemView(c.region,p,missionDefinitions).active?.actions?.find(action=>action.choiceId==='sign');

test('a Ranger who signs the Shadow compact is told first, then loses the claim, licence 4 and the parked White Star',()=>{
  const {c,p}=broker({ranger:true,claimed:true});
  assert.equal(rangerQualified(p.account),true);assert.equal(licenseLevel(p.account,'minbar'),4);
  assert.ok(accept(c,p,'compact-shadow'),c.state.notice);
  assert.match(signCard(c,p).consequence,/Rangers withdraw your commission/);
  assert.ok(choose(c,p,'sign'),c.state.notice);
  assert.equal(p.account.patrons.compact,'shadow');assert.equal(p.account.rangerCommissionWithdrawn,true);
  assert.equal(rangerQualified(p.account),false);assert.ok(licenseLevel(p.account,'minbar')<4);
  assert.ok(!p.account.parkedShips.some(ship=>ship.id==='ranger-commission'));
  assert.ok(p.account.missionResult.compact.rows.some(row=>/White Star returns/.test(row.text)),'the signing card says so');
  assert.deepEqual(p.account.commodityCargo,{water:2});assert.equal(p.account.credits,1000);
});

test('a pilot flying the White Star when they sign boards a ship parked at this berth, or a starter courier, with cargo kept',()=>{
  for(const parked of [true,false]){
    const {c,p}=broker({ranger:true,flying:true,parked});
    assert.equal(p.hullId,'white-star');
    assert.ok(accept(c,p,'compact-shadow'),c.state.notice);assert.ok(choose(c,p,'sign'),c.state.notice);
    assert.notEqual(p.hullId,'white-star');assert.notEqual(p.account.activeShipId,'ranger-commission');
    assert.equal(p.loadoutId,parked?'kestrel-interceptor':'meridian-courier');
    assert.ok(resolvePilotLoadout(p),'the new ship resolves');assert.ok(p.hull>0);
    assert.ok(!p.account.parkedShips.some(ship=>ship.id==='ranger-commission'||ship.loadoutId===rangerFitId),'the White Star is not parked again');
    assert.deepEqual(p.account.commodityCargo,{water:2});assert.equal(p.docked,true);
  }
});

test('a non-Ranger signing with Morden and a Ranger signing with Kosh keep everything',()=>{
  const plain=broker();
  assert.ok(accept(plain.c,plain.p,'compact-shadow'));assert.doesNotMatch(signCard(plain.c,plain.p).consequence,/withdraw your commission/);
  assert.match(signCard(plain.c,plain.p).consequence,/never trust you with a White Star/,'the card says what the signature closes');
  assert.ok(choose(plain.c,plain.p,'sign'));
  assert.equal(plain.p.account.patrons.compact,'shadow');assert.equal(plain.p.account.rangerCommissionWithdrawn,undefined);
  const kosh=broker({ranger:true,claimed:true});
  assert.ok(accept(kosh.c,kosh.p,'compact-vorlon'),kosh.c.state.notice);assert.doesNotMatch(signCard(kosh.c,kosh.p).consequence,/Ranger/);
  assert.ok(choose(kosh.c,kosh.p,'sign'));
  assert.equal(kosh.p.account.patrons.compact,'vorlon');assert.equal(rangerQualified(kosh.p.account),true);
  assert.ok(kosh.p.account.parkedShips.some(ship=>ship.id==='ranger-commission'));
});

// ---- 3b. owner decisions 2026-12-11: a Shadow holder is never a Ranger; an undocked pilot keeps the White Star until the next dock -------
test('a Shadow-compact holder with a 5.4 "who" receipt is not a Ranger: no licence 4, and the Shipyard claim is refused',()=>{
  const world=createWorld('minbar');addPilot(world,'pilot','Ranger');const p=world.pilots.get('pilot');Object.assign(p,{docked:true,portId:'minbar-port'});p.account.credits=5000;p.account.patrons={compact:'shadow'};
  p.account.missionReceipts=[structuredClone(rangerReceipt)];
  assert.equal(rangerEarned(p.account),true);assert.equal(rangerQualified(p.account),false);
  assert.ok(licenseLevel(p.account,'minbar')<4);
  serviceOrder(p,{id:1,action:'claimRangerCommission'},world);
  assert.match(p.account.receipt,/do not commission pilots bound to the Shadows/);assert.ok(!p.account.parkedShips?.some(s=>s.id==='ranger-commission'));
});

test('signing the Shadow compact while flying the White Star keeps it until the next dock, then swaps with cargo kept',()=>{
  for(const parked of [true,false]){
    const {c,p}=broker({ranger:true,flying:true,parked});
    assert.ok(accept(c,p,'compact-shadow'),c.state.notice);
    p.docked=false;p.portId=null;
    assert.ok(choose(c,p,'sign'),c.state.notice);
    assert.equal(p.account.patrons.compact,'shadow');assert.equal(p.account.rangerCommissionWithdrawn,true);
    assert.equal(p.hullId,'white-star');assert.equal(p.account.activeShipId,'ranger-commission');assert.equal(p.account.rangerShipReturnPending,true);
    const world=c.region.get('epsilon');
    const at=world.sites.find(s=>s.kind==='port'&&!s.surface);
    Object.assign(p,{x:at.x,y:at.y,z:at.z,speed:0,interactPending:true});
    tickRegion(c.region,1/30);
    assert.equal(p.docked,true,'docked through the real path');
    assert.notEqual(p.hullId,'white-star');assert.notEqual(p.account.activeShipId,'ranger-commission');
    assert.equal(p.account.rangerShipReturnPending,undefined);assert.match(p.account.lawNotice,/take back the White Star/);
    assert.equal(p.loadoutId,parked?'kestrel-interceptor':'meridian-courier');
    assert.ok(resolvePilotLoadout(p));assert.deepEqual(p.account.commodityCargo,{water:2});
  }
});

test('a pending White Star return clears when the pilot is no longer in it',()=>{
  const {c,p}=broker({ranger:true});p.account.rangerShipReturnPending=true;p.account.rangerCommissionWithdrawn=true;
  assert.equal(returnRangerShip(p),false);assert.equal(p.account.rangerShipReturnPending,undefined);
});
