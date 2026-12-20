// Chapter 5 engine item C2 (withdraw threshold) and C4 (a covered ward with no cripple), built from real content: the real dark-ship hull, real Sol,
// the real spawn/tick/run machinery, seeded worlds. Relations, not tuning numbers. The real 5.4 cases are in chapter5-battle-mechanics.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {applyHit} from './combat-strike.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {withdrawClamp} from './mission-withdraw.mjs';
import {MAX_STRAIN,wardStrained} from './mission-cripple.mjs';
import {at,spawn,definition,rig,ships,healthOf} from './fleet-battle-fixture.mjs';

const AT_FRACTION=.3;
const darkSpawn=(extra={},ship={})=>spawn('dark',at(0,0,3300),[{hullId:'dark-ship',name:'Dark ship',count:1,withdrawAt:AT_FRACTION,...ship}],{hostile:true,awake:true,...extra});
const decoy=()=>spawn('decoy',at(2000,0,4000),[{hullId:'starfury',name:'Decoy',count:1}],{hostile:true,awake:true});
const node=(extra={})=>({title:'Withdraw',text:'It leaves.',enter:[darkSpawn(),decoy()],objective:{type:'destroy',group:'decoy'},timeout:600,onSuccess:'success',onFailure:'failure',...extra});
const beam=damage=>({name:'t',primitive:'projectile',damageType:'particle',damage,range:1000,fullRange:1000,endDamage:1});
const pool=ship=>ship.hull+ship.armor+ship.shield,maxPool=ship=>ship.maxHull+ship.maxArmor+ship.maxShield;
const seconds=(driver,count,commands)=>{for(let i=0;i<Math.round(count*30);i++)driver.step(commands);};

test('validation: withdrawAt is a fraction above 0 and below 1, on a hostile mortal ship only',()=>{
  assert.ok(validateMissionDefinitions([definition(node())]));
  for(const bad of [0,1,1.5,-.2,'x',NaN])assert.throws(()=>validateMissionDefinitions([definition(node({enter:[darkSpawn({},{withdrawAt:bad}),decoy()]}))]),/withdrawAt/,String(bad));
  assert.throws(()=>validateMissionDefinitions([definition(node({enter:[darkSpawn({hostile:false},{}),decoy()]}))]),/withdrawAt|hostile/);
  assert.throws(()=>validateMissionDefinitions([definition(node({enter:[darkSpawn({},{invulnerable:true}),decoy()]}))]),/withdrawAt/);
});

test('one overkill hit from full leaves the ship at the threshold; later hits do nothing; it is never destroyed',()=>{
  const {region,run,driver,p}=rig(31,definition(node()));
  seconds(driver,1,[[p,{}]]);
  const ship=ships(region,run,'dark')[0],full=maxPool(ship);
  assert.equal(ship.withdrawAt,AT_FRACTION);
  applyHit(ship,beam(1e9),10,null,{attackerId:p.id});
  assert.ok(ship.missionWithdrawing,'it is withdrawing');
  assert.ok(Math.abs(pool(ship)-AT_FRACTION*full)<1,'left at the threshold: '+pool(ship)/full);
  assert.ok(ship.hull>0&&!ship.destroyed);
  const left=healthOf(ship);
  assert.equal(applyHit(ship,beam(1e9),10,null,{attackerId:p.id}),'shield');
  assert.equal(healthOf(ship),left,'no further damage');
  assert.equal(ship.missionHoldFire,true);
  const copy=structuredClone(ship);assert.ok(withdrawClamp(copy)&&Math.abs(pool(copy)-left)<1e-6,'the clamp is idempotent');
});

test('heavy focused fire ends in a departure on several seeds, never a kill, with no credit',()=>{
  for(const seed of [1,2,3,4]){
    const {region,run,driver,p,state}=rig(seed,definition(node()));
    seconds(driver,1,[[p,{}]]);
    const ship=ships(region,run,'dark')[0],id=ship.id;
    let gone=false;
    for(let i=0;i<30*40&&!gone;i++){
      if(!ship.missionWithdrawing)for(let k=0;k<3;k++)applyHit(ship,beam(seed*40+90),10,null,{attackerId:p.id});
      driver.step([[p,{}]]);
      gone=!!ship.missionDeparted;
      assert.ok(!ship.destroyed||ship.missionDeparted,'seed '+seed+': never killed (tick '+i+')');
    }
    assert.ok(gone,'seed '+seed+': it departed');
    assert.ok(ship.despawned&&ship.hull>0,'recorded as despawned with its hull, not destroyed');
    assert.equal(ship.missionHoldFire,true);
    assert.ok(!ship.missionVortex||ship.missionVortex.kind==='depart');
    assert.equal(testMissionPredicate({groupDeparted:'dark'},state,run),true,'groupDeparted reads true');
    assert.equal(testMissionPredicate({groupDestroyed:'dark'},state,run),false,'and it is not a kill');
    assert.equal(run.groups.dark.outcomes[id].departed,true);
    assert.ok(!(p.kills>0),'no kill credit');
  }
});

test('a withdrawing ship does not fire, and a mid-withdrawal save resumes it',()=>{
  const {region,run,driver,p,sol}=rig(5,definition(node()));
  seconds(driver,1,[[p,{}]]);
  const ship=ships(region,run,'dark')[0];
  applyHit(ship,beam(1e9),10,null,{attackerId:p.id});
  seconds(driver,1,[[p,{}]]);
  assert.ok(ship.missionVortex?.kind==='depart','the jump point opens at once');
  assert.ok(ship.aggressor==null&&ship.npcTarget==null);
  const saved=JSON.parse(JSON.stringify(sol.traffic));sol.traffic=saved;
  const again=saved.find(item=>item.id===ship.id);
  assert.ok(again.missionWithdrawing&&Number.isFinite(again.withdrawAt)&&Number.isFinite(again.missionVortex.age));
  seconds(driver,5,[[p,{}]]);
  assert.ok(again.missionDeparted,'the reloaded ship still leaves');
});

// C4 ---------------------------------------------------------------------------------------------------------------------------------------------
const flagSpawn=()=>spawn('flag',at(0,0,0),[{hullId:'white-star',name:'Flagship',count:1,invulnerable:true}],{hostile:false,attackGroup:'raiders'});
const raiderSpawn=()=>spawn('raiders',at(0,0,1800),[{hullId:'omega-hybrid',name:'Attacker',count:2}],{hostile:true,attackGroup:'flag',awake:true});
const wardNode=(extra={})=>({title:'Cover',text:'Hold.',enter:[flagSpawn(),raiderSpawn()],ward:{group:'flag',strain:3000},failWhen:{wardStrained:'flag'},
  objective:{type:'destroy',group:'raiders'},timeout:600,onSuccess:'success',onFailure:'failure',...extra});

test('C4: a ward needs no cripple: hostile hits on the covered invulnerable ship strain it, hull never falls, and the idle pilot fails',()=>{
  let failed=0;
  for(const seed of [1,2,3]){
    const r=rig(seed,definition(wardNode())),[flag]=ships(r.region,r.run,'flag');
    r.driver.step([[r.p,{}]]);const hull=flag.hull;
    assert.ok(!flag.crippled);
    // Observe the actual failure before the 600 s deadline, including turn and reacquisition time.
    for(let i=0;i<30*400&&r.run.stage==='active';i++)r.driver.step([[r.p,{}]]);
    assert.equal(flag.hull,hull,'the flagship loses no hull');
    assert.ok(r.run.wardStrain?.flag>0&&r.run.wardStrain.flag<=MAX_STRAIN&&Number.isFinite(r.run.wardStrain.flag));
    if(r.run.stage==='failure'&&wardStrained(r.run,'flag'))failed++;
  }
  assert.ok(failed>=2,'idle pilot fails the ward on '+failed+' of 3 seeds');
});

test('C4: only hostile mission hits strain a covered ship, and strain outside the ward node does not count',()=>{
  const r=rig(7,definition(wardNode())),[flag]=ships(r.region,r.run,'flag'),[raider]=ships(r.region,r.run,'raiders');
  r.driver.step([[r.p,{}]]);
  const source=attackerId=>({world:r.sol,attackerId}),gun=beam(500);
  applyHit(flag,gun,10,null,source(r.p.id));applyHit(flag,gun,10,null,source('station:x:y'));
  assert.ok(!(flag.wardStrain>0),'the pilot and strangers never strain it');
  applyHit(flag,gun,10,null,source(raider.id));
  assert.ok(flag.wardStrain>0,'a hostile mission hit does');
  // The same ship in a node with no ward (the 4.3 `line` shape) is not tallied.
  const line=rig(7,definition(wardNode({ward:undefined,failWhen:undefined,objective:{type:'destroy',group:'raiders'}})));
  const [lineFlag]=ships(line.region,line.run,'flag'),[lineRaider]=ships(line.region,line.run,'raiders');
  line.driver.step([[line.p,{}]]);
  applyHit(lineFlag,gun,10,null,{world:line.sol,attackerId:lineRaider.id});
  assert.ok(!(lineFlag.wardStrain>0),'no ward on the node, no strain');
  assert.equal(line.run.wardStrain,undefined);
});
