import test from 'node:test';
import assert from 'node:assert/strict';
import {guardSets,hostileTraffic,inFight,markLabel,offersBoarding,trainingDrone,OFFER_LEAVE,OFFER_RANGE,markTag} from './flight-labels.mjs';
import {hostileSearchStatus,NO_HOSTILES} from './champion-contact.mjs';
import {crewTierLabel,crewTierShort} from './crew-tier.mjs';

const pilot={id:'p',x:0,y:0,z:0},raider=(id,x,extra)=>({id,x,y:0,z:0,kind:'raider',armed:true,hull:100,maxHull:100,name:'Raider',missionRole:'target',...extra});
const guard=lists=>guardSets({active:{joined:true,guard:{ids:[],...lists}}});

test('guardSets reads every joined run, and nothing where a run guards nobody',()=>{
  const sets=guardSets({active:{joined:true,guard:{ids:['a'],hit:['a'],by:['r']}},activeRuns:[{joined:true,guard:{ids:['b']}},{joined:false,guard:{ids:['c']}},{joined:true}]});
  assert.deepEqual([...sets.wards].sort(),['a','b']);assert.deepEqual([...sets.hit],['a']);assert.deepEqual([...sets.by],['r']);
  assert.equal(guardSets(undefined).wards.size,0);
});
test('a fight: an armed enemy near, not a practice drone, a far raider, a stopped or a surrendered one',()=>{
  const none=guardSets(),fight=state=>inFight({traffic:[],targets:[],...state},pilot,none);
  assert.equal(fight({traffic:[raider('r',2000)]}),true);
  assert.equal(fight({traffic:[raider('r',9000)]}),false);
  assert.equal(fight({traffic:[raider('r',2000,{disabled:true}),raider('s',2000,{stoodDown:true})]}),false);
  assert.equal(fight({targets:[{id:'d',hullId:'drone',x:500,y:0,z:0,hull:10}]}),false);
  assert.equal(fight({targets:[{id:'d',escortRaider:true,x:500,y:0,z:0,hull:10}]}),true);
  assert.equal(inFight({traffic:[raider('r',9000)],targets:[]},pilot,guard({ids:['w'],hit:['w']})),true,'a ward is under attack somewhere');
  assert.equal(inFight({traffic:[raider('r',200)]},{...pilot,docked:true},none),false);
});
test('in a fight only the named, the attackers, the attacked and a lone ward carry a number; out of it all do',()=>{
  const label=(ship,options)=>markLabel({maxHull:200,hull:124,...ship},ship.missionRole,{guard:guard({ids:['w','v'],hit:['w'],by:['r']}),quiet:true,distance:'1.2 km',...options});
  assert.deepEqual(label({id:'w',name:'Long Tare',missionRole:'protect'}),{text:'Under attack · Long Tare · 62% hull · 1.2 km',attack:'ward'});
  assert.match(label({id:'w',name:'White Star',missionRole:'protect',hull:4000,maxHull:4000,crippled:true,shownHull:.15}).text,/ 15% hull/,'the figure of the target card');
  assert.equal(label(raider('r',0)).text,'Attacker · Raider · 1.2 km');
  assert.deepEqual(label(raider('s',0)),{text:'Target · Raider',short:null});
  assert.deepEqual(label(raider('s',0),{secondary:true}),{text:null,short:null},'a repeated ship keeps its mark alone');
  assert.equal(label(raider('s',0),{named:true}).text,'Target · Raider · 1.2 km');
  assert.equal(label(raider('s',0),{quiet:false}).text,'Target · Raider · 1.2 km');
  assert.equal(label({id:'v',name:'Second Shift',missionRole:'protect'}).text,'Protect · Second Shift');
  assert.equal(label({id:'x',name:'Narn wing',missionRole:'protect'}).text,'Ally · Narn wing');
  assert.equal(label({id:'w',name:'Kettle',missionRole:'protect'},{guard:guard({ids:['w']})}).text,'Protect · Kettle · 1.2 km','the only ship to guard');
});
test('the boarding panel opens by itself only close by and out of a fight, and does not flap at the edge',()=>{
  const wreck=raider('w',OFFER_RANGE-10,{disabled:true}),offer=(state,target=wreck,open)=>offersBoarding({traffic:[target],targets:[],...state},pilot,target,open);
  assert.equal(offer({}),true);
  assert.equal(offer({},{...wreck,x:OFFER_RANGE+50}),false);assert.equal(offer({},{...wreck,x:OFFER_RANGE+50},true),true);assert.equal(offer({},{...wreck,x:OFFER_LEAVE+50},true),false);
  assert.equal(offer({traffic:[wreck,raider('r',3000)]}),false);assert.equal(offer({traffic:[wreck,raider('r',8000)]}),true);
  assert.equal(offer({traffic:[wreck,raider('r',8000,{aggressor:'p'})]}),false,'it is after the pilot');
  assert.equal(offer({missionSystem:{active:{joined:true,guard:{ids:['z'],hit:['z']}}}}),false,'a ward is under attack');
  assert.equal(offer({targets:[{id:'d',hullId:'drone',x:300,y:0,z:0,hull:10}]}),true,'a practice drone is no enemy');
});
test('practice drones are no hostile contact, and a protected ship never is',()=>{
  assert.equal(trainingDrone({hullId:'drone'}),true);assert.equal(trainingDrone({escortRaider:true}),false);assert.equal(trainingDrone({hullId:'salt-jackal'}),false);
  assert.equal(hostileSearchStatus(NO_HOSTILES,[{hostile:true,practice:true,entity:{}}]),NO_HOSTILES);
  assert.equal(hostileSearchStatus(NO_HOSTILES,[{hostile:true,entity:{}}]),'');
  assert.equal(hostileTraffic(raider('r',0),'protect',pilot),false);assert.equal(hostileTraffic(raider('r',0),'target',pilot),true);
});
test('no crew rank on Shadow ships or an unresolved contact; a named champion keeps its own',()=>{
  for(const extra of [{faction:'shadow'},{shrouded:1}]){assert.equal(crewTierShort({captainTier:'green',...extra}),'');assert.equal(crewTierLabel({captainTier:'green',...extra}),'');}
  assert.equal(crewTierShort({captainTier:'green',faction:'raider'}),'Green');assert.equal(crewTierShort({championKey:'x',faction:'shadow'}),'Champion');
});

test('the mission marker and the selected ship say it too when the guarded ship is under attack',()=>{
  const guard=guardSets({active:{guard:{ids:['ward','other'],hit:['ward'],by:['raider']}}});
  assert.equal(markTag({id:'ward'},'protect',guard),'Under attack');
  assert.equal(markTag({id:'other'},'protect',guard),'Protect');
  assert.equal(markTag({id:'raider'},'target',guard),'Attacker');
  assert.equal(markTag({id:'helper'},'protect',guard),'Ally');
  assert.equal(markTag({id:'helper',disabled:true},'protect',guard),'Adrift','a ship without power helps nobody');
  assert.equal(markTag({id:'crippled',disabled:true,missionAction:'Recover'},'protect',guard),'Recover shipment','a ship to take something off says so, guarded or not');
});
