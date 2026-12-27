import {bareMission} from './bare-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {real,raidDefinition,rig5} from './chapter5-fixture.mjs';
import {ships} from './fleet-battle-fixture.mjs';
import {advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {failureRecord,previousFailure} from './mission-objective-failure.mjs';
import {defenseResult,noteDefenseDamage,noteDefenseFire} from './mission-defense.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {weapons} from './flight-content.mjs';
import {buildMissionResult} from './mission-result.mjs';

const view=c=>missionSystemView(c.region,c.p,[c.def]).active;
const step=c=>advanceMissionSystem(c.region,.1,[c.def]);
function proxima(){
  const def=structuredClone(real('side-proxima'));
  def.requirements={};def.start='blockade';bareMission(def);delete def.nodes.call;
  const c=rig5(354,def,{systemId:'proxima',at:def.nodes.blockade.objective.position});
  for(let i=0;i<285;i++)step(c);
  const item=c.run.definitionSnapshot.nodes.blockade.objective;
  return {...c,item};
}
test('4.2 rear screen credits incoming shots, but never a lock, held fire, another pilot, or a shot outside the screen',()=>{
  const {region,run,world,p,item}=proxima();
  const [craft]=ships(region,run,'loyal-reinforcements');
  Object.assign(craft,{aggressor:p.id,missionHoldFire:false,missionHold:false});
  const shots=()=>run.defenseDamage?.loyal?.[p.legalId]??0;
  const fire=()=>noteDefenseFire(world,craft,p,weapons.furyPulse);
  assert.equal(shots(),0);
  for(const key of ['missionHold','missionCeased','missionHoldFire','missionRetiring','disabled']){
    craft[key]=true;fire();craft[key]=false;
  }
  noteDefenseFire(world,craft,p,{pointDefense:true});
  craft.aggressor=null;fire();craft.aggressor=p.id;
  region.missionOnline.delete(p.legalId);fire();region.missionOnline.add(p.legalId);
  p.x+=item.radius+1;fire();p.x-=item.radius+1;
  assert.equal(shots(),0);
  fireTrafficWeapon(world,craft,p,{...weapons.furyPulse,id:'furyPulse',battery:[{id:'m',offset:[0,0,0]}]});
  assert.equal(shots(),item.drawFireCredit);
  const credited=shots();
  delete item.drawFireCredit;fire();
  assert.equal(shots(),credited);
});

test('4.2 supplemental groups and actual ward protection count once without changing the required group',()=>{
  const {region,run,world,p,item}=proxima();
  const loyal=ships(region,run,'loyal'),[craft]=ships(region,run,'loyal-reinforcements');
  const [alpha]=ships(region,run,'alpha');
  const hit=()=>noteDefenseDamage(world,craft,p.id,item.minDamage/2);
  Object.assign(craft,{npcTarget:alpha.id,aggressor:null,missionHoldFire:false});
  hit();
  assert.equal(run.defenseDamage.loyal[p.legalId],item.minDamage/2);
  delete item.creditGroups;
  craft.npcTarget=null;hit();
  assert.equal(run.defenseDamage.loyal[p.legalId],item.minDamage/2);
  craft.npcTarget=alpha.id;hit();
  assert.equal(run.defenseDamage.loyal[p.legalId],item.minDamage);
  run.elapsed=item.seconds;
  assert.equal(defenseResult(run,item,[p],loyal).done,false);
  for(const ship of loyal)ship.disabled=true;
  run.elapsed=item.seconds-10;
  assert.match(view({region,run,p,def:run.definitionSnapshot}).objectives[0].progress,/Defend the area for 10 s/);
  run.elapsed=item.seconds;
  assert.match(defenseResult(run,item,[p],loyal).progress,/fleet action/);
  assert.match(defenseResult(run,item,[],loyal).progress,/Return/);
  assert.ok(defenseResult(run,item,[p],loyal).done);
  assert.ok(craft.hull>0);
});

test('4.3 cover names the actual failed condition and clears the reason on retry',()=>{
  const def=real('ch4-darkness-light'),node=def.nodes.cover;
  const run={definitionSnapshot:def,node:'cover',groups:{flagship:{ids:['live'],config:def.nodes.line.enter.find(effect=>effect.group==='flagship')}},
    wardStrain:{flagship:node.ward.strain},stage:'active'};
  const completed=failureRecord(node,{},run,'condition');
  assert.match(completed.reason,/White Star.*strain/);
  run.history=[{node:'cover',completed},{node:'broken'}];
  assert.equal(previousFailure(run),completed.reason);
  run.history.push({node:'cover'});
  assert.equal(previousFailure(run),undefined);
});

test('5.2 convoy loss, fleet loss and timeout report different causes, including the compound target and result',()=>{
  for(const cause of ['freighter','fleet','timeout']){
    const def=raidDefinition(),c=rig5(937,def,{systemId:'zagros',at:def.nodes.raid.enter.find(e=>e.group==='freighter').position});
    const {region,run}=c;
    if(cause==='fleet')for(const s of ships(region,run,'freighter'))Object.assign(s,{hull:10,shield:0});
    step(c);
    assert.match(view(c).wardHull.name,/Green Ninth/);
    if(cause==='timeout')run.elapsed=def.nodes.raid.timeout+1;
    else for(const s of ships(region,run,cause==='fleet'?'rangers':'freighter'))Object.assign(s,{hull:0,destroyed:true,armor:0,shield:0});
    step(c);
    const completed=run.history.find(e=>e.node==='raid').completed;
    assert.equal(completed?.cause,cause==='timeout'?'timeout':'condition',cause+' '+run.node+' '+c.state.notice);
    assert.match(completed.reason,cause==='freighter'?/Green Ninth.*destroyed/:cause==='fleet'?/fleet strength.*30%/:/Time expired.*stop/);
    assert.equal(view(c).failureReason,completed.reason);
    const result=buildMissionResult({run:{...run,stage:'failure'},definition:def,credits:0});
    assert.ok(result.effects.includes(completed.reason));
  }
});

test('a hold that carries people is not reported as a lost shipment',()=>{
  const reason=objective=>failureRecord({objective},{},{groups:{}},'objective',()=>({failed:true}));
  const objective={type:'smuggle',cargo:'nine',systemId:'farpoint_relay'};
  assert.match(JSON.stringify(reason(objective)),/The shipment was lost\./);
  assert.match(JSON.stringify(reason({...objective,carries:'the nine people aboard'})),/You lost the nine people aboard\./);
});
