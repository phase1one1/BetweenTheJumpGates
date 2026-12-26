// Test support: a pilot in 2261 who can hear, answer and fly the case `word-for-mars` through the real orders. Not a test file.
import assert from 'node:assert/strict';
import wordForMars from '../../content/systems/word/cases/word-for-mars.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {peekWord} from './word-state.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {whereIs} from './venue-word-where.mjs';

export const MISSION='side-mars-air',CASE='word-for-mars',{right,to}=wordForMars.answer,clue=id=>wordForMars.clues.find(row=>row.id===id);
export const everyClue=wordForMars.clues.map(row=>row.id),mapOrder=['mars-crane','mars-packer','mars-sleeper','mars-breaker'];
export const before=['ch4-into-the-fire','side-proxima'];
export function world({resolved=before}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,5));region.missionOnline=new Set(['seat-0']);
  addFittedPilot(region.get('epsilon'),'p0','Pilot 0');const pilot=region.get('epsilon').pilots.get('p0');Object.assign(pilot,{legalId:'seat-0',docked:true,portId:'station',speed:0});
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2261;state.resolved=[...resolved];state.completed=[...resolved];
  const c={region,state,pilot,run:()=>state.runs.at(-1)};
  c.move=(systemId,portId,position)=>{for(const each of region.values())each.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);
    const site=portId&&region.get(systemId).sites.find(row=>row.id===portId),[x,y,z]=site?[site.x,site.y,site.z]:position;
    Object.assign(pilot,{docked:!!site,portId:site?portId:null,x,y,z,vx:0,vy:0,vz:0,speed:0});return c;};
  c.visit=name=>{const at=whereIs(name);return c.move(at.systemId,at.portId);};
  c.order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  c.view=()=>missionSystemView(region,pilot,missionDefinitions);
  c.book=()=>c.view().word?.cases?.find(row=>row.id===CASE);
  c.record=()=>peekWord(pilot.account).cases[CASE];
  c.hear=(...ids)=>{for(const id of ids){c.visit(clue(id).from);assert.equal(c.order({action:'wordHear',piece:id}),true,id+': '+state.notice);}return c;};
  c.answer=(said,name=to)=>c.visit(name).order({action:'wordAnswer',case:CASE,picks:said,to:name});
  c.leave=()=>{pilot.docked=false;wordTick(region,.1);pilot.docked=true;return c;};
  c.choose=choiceId=>assert.ok(c.order({action:'choose',runId:c.run().id,runRevision:c.run().revision,choiceId}),choiceId+': '+state.notice);
  c.offer=()=>c.visit('Ruth Paredes').view().offers.find(row=>row.id===MISSION);
  c.solve=({missed=false}={})=>{c.hear(...everyClue);if(missed){assert.ok(c.answer(mapOrder));c.leave();}assert.ok(c.answer(right),state.notice);return c;};
  c.accept=()=>{assert.equal(c.offer()?.eligible,true,c.offer()?.blockedReason);assert.ok(c.order({action:'accept',missionId:MISSION,offerRevision:state.worldRevision}),state.notice);return c;};
  return c;
}
