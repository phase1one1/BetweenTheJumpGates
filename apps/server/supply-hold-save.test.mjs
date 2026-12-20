// Regression: a delivered supply mission empties the hold, in memory and after a saved reopen (real content, real save).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';

const held=(pilot,id)=>pilot.account.commodityCargo?.[id]??0;
test('convoy-clinic-stock consumes the four crates and the save reopens with an empty hold',()=>{
  const id='convoy-clinic-stock',target=authored.find(def=>def.id===id),name='supply-hold-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  const join=(pid)=>{assert.ok(save.join(region,pid,key,pid,'meridian-courier'));return locate(region,pid).pilots.get(pid);};
  try{
    attachMissionRewardAdapter(region);
    let pilot=join('captain');const commit=()=>save.commit(region);
    const state=initializeMissionSystem(region,authored);state.year=2258;state.resolved=authored.filter(def=>def.id!==id).map(def=>def.id);
    const home=region.get(target.contact.systemId),port=home.sites.find(site=>site.id===target.contact.portId);
    region.get(locate(region,pilot.id).systemId).pilots.delete(pilot.id);home.pilots.set(pilot.id,pilot);
    Object.assign(pilot,{docked:true,portId:port.id,x:port.x,y:port.y,z:port.z,speed:0});
    pilot.account.commodityCargo={...pilot.account.commodityCargo,'medical-supplies':4};
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},authored,commit),state.notice);
    const run=state.runs.at(-1),narn=region.get('narn'),berth=narn.sites.find(site=>site.id==='narn-port');
    home.pilots.delete(pilot.id);narn.pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId:'narn-port',x:berth.x,y:berth.y,z:berth.z});
    advanceMissionSystem(region,.1,authored,commit);
    assert.equal(run.node,'receipt');assert.equal(held(pilot,'medical-supplies'),0,'the delivered crates leave the hold');
    assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'send'},authored,commit),state.notice);
    advanceMissionSystem(region,.1,authored,commit);
    assert.equal(run.stage,'success');assert.equal(held(pilot,'medical-supplies'),0);
    save.leave(region,pilot.id);save.close();
    save=openSortieSave(name);region=createRegion();save.restore(region);pilot=join('returned');
    assert.equal(held(pilot,'medical-supplies'),0,'the saved hold is empty after reopen');
  }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
