import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {pilotModel,SKILLS} from './pilot-model.mjs';
import {createTargeting} from './pilot-tactics.mjs';
import {recordImpact} from './combat-strike.mjs';
import {pilotOrders,standingDown} from './pilot-orders.mjs';
import {createAttention} from './pilot-attention.mjs';
import {at,definition,rig,ships,spawn} from './fleet-battle-fixture.mjs';
import {measurePressure} from './mission-pressure.mjs';

test('the model selects and resolves a real shrouded contact through flight inputs',()=>{
  const raid=missionDefinitions.find(entry=>entry.id==='ch5-ragged-edge').nodes.raid;
  const contact=raid.enter.find(effect=>effect.group==='dark');
  // Isolate the contact in the seeded flight rig. Use the actual mission's
  // ship, shroud factor and lock duration, with a clear approach.
  const node={title:'Contact',text:'Identify the contact.',timeout:40,
    enter:[spawn('dark',at(0,0,1200),contact.ships,{hostile:true,anchored:true})],
    designation:{...raid.designation,groups:['dark']},objective:{type:'destroy',group:'dark'},onSuccess:'success',onFailure:'failure'};
  const {run,region,driver,sol,p}=rig(7,definition(node)),model=pilotModel({skill:'skilled',seed:7});
  const orders=pilotOrders(run,node,[node.objective]),target=ships(region,run,'dark')[0];
  let selected=0;
  const {pressure}=measurePressure(p,run,observer=>{
    for(let tick=0;tick<450&&!(target.designatedSeconds>0);tick++){
      const {cmd}=model.fight({pilot:p,world:sol,orders,hostiles:[target],t:driver.seconds});
      if(cmd.pdTarget==='traffic:'+target.id)selected++;
      assert.ok(!cmd.fire&&!cmd.kinetic);
      driver.step([[p,cmd]]);
      observer.tick(sol,1/30);
    }
    return {};
  });
  assert.ok(selected/30>=raid.designation.lockSeconds*raid.designation.shroudLock);
  assert.equal(target.designatedBy,p.legalId);
  assert.equal(pressure.unmasked,1);
  assert.equal(pressure.marked,1);
});

test('the model reads actual impacts, ward strain and the allied failure margin on glances',()=>{
  const node=missionDefinitions.find(entry=>entry.id==='ch4-darkness-light').nodes.cover;
  const ally={missionGroup:'fleet',missionRun:'r',id:'a',hull:10};
  const ward={...ally,id:'w',missionGroup:node.ward.group};
  const run={id:'r',node:'cover',definitionSnapshot:{nodes:{cover:node}},groups:{fleet:{ids:['a']}},wardStrain:{}};
  const orders=pilotOrders(run,node,[{protectGroup:'escorted'}]),attention=createAttention({attention:false});
  const pilot={id:'p',x:0,y:0,z:0,hull:100},a={...pilot,id:'first'},b={...pilot,id:'second'};
  const world={traffic:[ally,ward,{...ally,missionGroup:'escorted',id:'third'}],
    impacts:[{id:1,ownerId:a.id,targetId:ward.id},{id:2,ownerId:b.id,targetId:ally.id}]};
  const observe=t=>attention.observe({world,pilot,orders,hostiles:[a,b],t});
  const score=(ship,t)=>orders.priority(ship,attention.record(ship.id),t,world);
  observe(0);
  assert.ok(orders.guarded.has('third'));
  const base=score(a,0),other=score(b,0);
  assert.ok(base>other&&other>0);
  run.wardStrain[ward.missionGroup]=node.ward.strain*.8;
  run.groups.fleet.outcomes={a:{maxHull:100,hull:40}};
  observe(1);
  assert.ok(score(a,1)>base&&score(b,1)>other);
  observe(5);
  assert.ok(score(a,5)>0&&score(b,5)>0,'the pilot remembers both attacks between salvos');
  observe(9);
  assert.equal(score(a,9),0,'the old shot has expired');
  assert.equal(score(b,9),0,'the fleet hit expires as well');
});

test('a pilot returns fire from formation when a trailing escort is hit at range, then releases the contact',()=>{
  const {region,run,p,sol}=rig(11);
  const wards=ships(region,run,'fleet').slice(0,2),[gunner]=ships(region,run,'wing');
  Object.assign(wards[0],{x:p.x+150,y:p.y,z:p.z+120});
  Object.assign(wards[1],{x:p.x-100,y:p.y,z:p.z-220});
  Object.assign(gunner,{x:p.x,y:p.y,z:p.z+2000});
  const model=pilotModel({skill:'skilled',seed:11});
  model.begin(0);
  const pick=(t,escorts=wards)=>model.fight({pilot:p,world:sol,wards:escorts,hostiles:[gunner],t});
  pick(0);
  assert.equal(pick(1).target,null,'a distant bystander does not draw the pilot off station');
  const hit=ship=>recordImpact(sol,ship,gunner.id,'omegaLaser',{x:ship.x,y:ship.y,z:ship.z},'structure');
  hit(wards[1]);
  const cover=pick(2);
  assert.equal(cover.target,gunner);
  assert.ok(cover.cmd.brake&&!cover.cmd.thrust&&!cover.cmd.overdrive);
  assert.equal(pick(7).target,gunner,'the threat remains between salvos');
  assert.equal(pick(8,[wards[0]]).target,null,'the attacked escort is no longer present');
  assert.equal(pick(9).target,gunner);
  assert.equal(pick(11).target,null,'an expired threat does not trigger a chase');
  hit(wards[0]);
  gunner.z=p.z+15000;
  assert.equal(pick(12).target,null,'cannot reach the gunner with this loadout');
  gunner.z=p.z+2000;
  wards[0].x+=1000;
  assert.equal(pick(13).target,null,'rejoin a distant convoy first');
});

test('the pilot switches from an interceptor to a spotted station attacker only while the grid is at risk',()=>{
  const node=missionDefinitions.find(entry=>entry.id==='ch3-severed-dreams').nodes.secede;
  const {grid,systemId,groups}=node.objective;
  const run={id:'r',node:'secede',definitionSnapshot:{nodes:{secede:node}},eventTimes:{}};
  const pilot={id:'p',x:0,y:0,z:0,hull:100,yaw:0};
  const interceptor={...pilot,id:'escort',z:400,missionRun:run.id,missionGroup:groups[0],yaw:Math.PI};
  const siege={...interceptor,id:'siege',z:-2000,missionGroup:'ef-pair'};
  const world={systemId,traffic:[interceptor,siege],impacts:[],tick:0,serial:0};
  const orders=pilotOrders(run,node,[node.objective]),attention=createAttention(SKILLS.skilled),targeting=createTargeting(SKILLS.skilled);
  const pick=(t,hostiles=world.traffic)=>{
    const {known}=attention.observe({world,pilot,orders,hostiles,t});
    return targeting.pick({world,pilot,t,known,records:attention.record,orders,objective:ship=>groups.includes(ship.missionGroup)});
  };
  const hit=id=>recordImpact(world,{id,boxes:[]},siege.id,'omegaLaser',{x:0,y:0,z:0},'structure');
  pick(0,[interceptor]);
  assert.equal(pick(1,[interceptor]),interceptor);
  hit(grid.portId);
  assert.equal(pick(6),interceptor,'an off-screen ship still takes time to notice');
  assert.equal(pick(8),siege);
  assert.equal(pick(12),siege,'the pilot stays on the gunner between salvos');
  hit('another-port');
  assert.equal(pick(16),interceptor,'a hit on an unrelated port does not refresh the threat');
  hit('station:'+grid.portId);
  assert.equal(pick(21),siege,'the bombardment aim point also counts');
  run.eventTimes['secede:'+grid.until]=22;
  assert.equal(pick(25),interceptor,'relief closes the grid objective');
});

test('staged, withdrawing and ceased groups are passed over, released attackers can be picked',()=>{
  for(const key of ['missionHold','missionCeased','missionDepart','missionRetiring','missionWithdrawing','inTransit','missionGateIncoming']){
    const ship={missionHostile:true,[key]:true};
    assert.ok(standingDown(ship));
    delete ship[key];
    assert.ok(!standingDown(ship));
  }
});
