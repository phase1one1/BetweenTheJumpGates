import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {openSortieSave,saveSeatKey} from '../../apps/server/sortie-save.mjs';
import {createRegion,locate,tickRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

test('saved pinned convoy attack resumes with a remote enrolled pilot and real weapon damage',()=>{
 const name='pursuit-pinned-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 const config={id:'saved-pursuit',version:1,brief:testBrief,kind:'campaign',title:'Saved convoy',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Protect the convoy.',stakes:'A carrier can be lost.',requirements:{},start:'work',rewards:{credits:0},nodes:{work:{title:'Defend',text:'Defend the carrier.',objective:{type:'wait',seconds:100},onSuccess:'success',onFailure:'failure',enter:[
  {type:'spawn',group:'ward',systemId:'epsilon',position:[0,6000,1000],ships:[{hullId:'cargo',name:'Ward'}]},
  {type:'spawn',group:'foes',systemId:'epsilon',position:[0,6000,1500],ships:[{hullId:'starfury',name:'Raider'}],hostile:true,attackGroup:'ward',escortGraceSeconds:8}
 ]}}};
 let save=openSortieSave(name),region=createRegion();
 try{
  assert.ok(save.join(region,'first',key,'Pilot','meridian-courier'));let pilot=locate(region,'first').pilots.get('first');Object.assign(pilot,{docked:true,portId:'station'});
  initializeMissionSystem(region,[config]);assert.ok(missionOrder(region,pilot,{action:'accept',missionId:config.id},[config],()=>save.commit(region)));
  const pinned=structuredClone(region.missionGraph.runs[0].definitionSnapshot);save.leave(region,'first');save.close();save=openSortieSave(name);region=createRegion();save.restore(region);
  assert.ok(save.join(region,'second',key,'Pilot','meridian-courier'));pilot=locate(region,'second').pilots.get('second');
  const old=locate(region,'second');old.pilots.delete('second');region.get('new_harbor').pilots.set('second',pilot);
  const replacement=structuredClone(config);replacement.version=2;const run=region.missionGraph.runs[0];assert.deepEqual(run.definitionSnapshot,pinned);
  const world=region.get('epsilon'),ward=world.traffic.find(s=>s.missionRun===run.id&&s.missionGroup==='ward'),before=ward.hull+ward.armor+ward.shield;
  // Fair escorts are opt-in since 5fbeb436 (shared NPC combat for attack orders): the spawn sets escortGraceSeconds. A bound hostile holds fire until a flying mission member is within 2000 m of the ward,
  // then for an 8 s grace. Phase 1: the remote pilot is far away, so the ward stays untouched.
  for(let i=0;i<600;i++){advanceMissionSystem(region,1/30,[replacement]);tickRegion(region,1/30);}
  assert.equal(ward.hull+ward.armor+ward.shield,before);
  // Phase 2: the enrolled pilot arrives (flying, undocked, in range); after the grace the raider fires and damage lands.
  region.get('new_harbor').pilots.delete('second');world.pilots.set('second',pilot);
  Object.assign(pilot,{docked:false,portId:null,x:ward.x+300,y:ward.y,z:ward.z});
  for(let i=0;i<150;i++){advanceMissionSystem(region,1/30,[replacement]);tickRegion(region,1/30);}
  assert.equal(ward.hull+ward.armor+ward.shield,before);// still inside the 8 s grace after 5 s
  for(let i=0;i<600;i++){advanceMissionSystem(region,1/30,[replacement]);tickRegion(region,1/30);}
  assert.ok(ward.hull+ward.armor+ward.shield<before);assert.equal(run.definitionSnapshot.version,1);assert.equal(run.stage,'active');
 }finally{save.close();}
});
