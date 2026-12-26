// Test-only setup for the case `quiet-road` and its mission Under the Keel: the real catalogue and orders, then the flight from the real berth
// with the real controls. quiet-road.test.mjs uses it.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import quietRoad from '../../content/systems/word/cases/quiet-road.mjs';
import {createRegion} from './regional.mjs';
import {confirmRecovery} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {whereIs} from './venue-word-where.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {createBot} from './combat-bot.mjs';
import {flyUnderCover,shelterShip} from './cover-pilot.mjs';

export const ID='side-quiet-road',CASE='quiet-road',DT=1/30,home={systemId:'farpoint_relay',portId:'farpoint_relay-port'};
const RIGHT='split_crest',near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function quietRoadWorld({year=2260,resolved=['ch3-severed-dreams'],fit}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const first=region.get('epsilon');addFittedPilot(first,'p0','Pilot 0',fit);const pilot=first.pilots.get('p0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:'station',speed:0});region.missionOnline.add(pilot.legalId);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];
  const c={region,state,pilot,world:region.get(home.systemId)};
  c.move=(systemId,portId)=>{for(const w of region.values())w.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);
    const site=region.get(systemId).sites.find(row=>row.id===portId);Object.assign(pilot,{docked:true,portId,x:site.x,y:site.y,z:site.z,speed:0,vx:0,vy:0,vz:0});return c;};
  c.goTo=name=>{const at=whereIs(name);return c.move(at.systemId,at.portId);};
  c.order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  c.view=()=>missionSystemView(region,pilot,missionDefinitions);
  c.book=()=>c.view().word?.cases?.find(row=>row.id===CASE);
  c.hear=(...ids)=>{for(const id of ids.length?ids:quietRoad.clues.map(clue=>clue.id)){c.goTo(quietRoad.clues.find(row=>row.id===id).from);assert.equal(c.order({action:'wordHear',piece:id}),true,id+': '+state.notice);}return c;};
  c.tell=(system,to='Mova Kur')=>{c.goTo(to);return c.order({action:'wordAnswer',case:CASE,picks:[system],to});};
  c.leave=()=>{pilot.docked=false;wordTick(region,.1);pilot.docked=true;return c;};
  // The case solved the first time, or after `wrong` answers [system, to].
  c.solve=(...wrong)=>{c.hear();for(const [system,to] of wrong){assert.equal(c.tell(system,to),true,system);c.leave();}assert.equal(c.tell(RIGHT),true,state.notice);return c;};
  c.offer=()=>c.view().offers.find(row=>row.id===ID);
  c.accept=()=>{c.move(home.systemId,home.portId);return c.order({action:'accept',missionId:ID,offerRevision:state.worldRevision});};
  c.run=()=>state.runs.findLast(run=>run.definitionId===ID)??c.last;
  c.choose=choiceId=>{const run=c.run();assert.ok(c.order({action:'choose',runId:run.id,runRevision:run.revision,choiceId}),choiceId+': '+state.notice);};
  c.ships=group=>findMissionEntities(region,c.run(),group);
  c.said=new Map();
  const driver=createFlightDriver(region,missionDefinitions,[pilot]);
  c.step=(command={})=>{driver.step([[pilot,command]]);c.last=c.run();for(const hail of missionHailsFor(region,pilot))c.said.set(hail.id.split(':').at(-1),hail);};
  // Takes the job and lifts off with the nine aboard.
  c.sail=()=>{seedSimRandom(c.world,7);assert.ok(c.accept(),state.notice);c.choose('carry');assert.equal(c.run().node,'under');
    for(const interact of [true,false])c.step({interact});assert.equal(pilot.docked,false,'lifts off');
    for(const id of [...region.keys()])if(!['epsilon','meridian_spur',home.systemId].includes(id))region.delete(id);// it all happens at Procyon; the other 33 systems cost ten times the flight
    return c;};
  const bot=createBot(),nav=goal=>bot.step(pilot,{hostiles:[],goal,hold:0,dt:DT});
  const alongside=ship=>ship&&near(pilot,ship)<900?flyUnderCover(pilot,{...ship,y:ship.y+60},{within:0},DT):nav(ship);// slows down as he comes in
  const point=([x,y,z])=>({x,y,z});
  // What a pilot does at each moment. `hide` keeps station under her; `beside` flies level with her in the open; `dash` goes straight for the place.
  c.pilots={
    hide:()=>{const item=c.run().definitionSnapshot.nodes.under.objective,ship=shelterShip(region,c.run(),item,pilot,c.world);return ship?flyUnderCover(pilot,ship,item.cover,DT):nav(point(item.position));},
    beside:()=>{const [boat]=c.ships('evening-round');return flyUnderCover(pilot,{...boat,y:boat.y+240},{within:0},DT);},
    dash:()=>nav(point(c.run().definitionSnapshot.nodes.under.objective.position)),
    fight:group=>()=>{const foes=c.ships(group).filter(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0),item=c.run().definitionSnapshot.nodes[c.run().node].objective,place=(item.objectives??[item]).find(row=>row.position)?.position;
      return foes.length?bot.step(pilot,{hostiles:foes,dt:DT}):place?nav(point(place)):{brake:true};},
    meet:()=>{const [ship]=c.ships('minbari');return ship?alongside(ship):{brake:true};},
    idle:()=>({brake:true}),
    nav
  };
  // Flies one way until the step changes. `each(seconds)` sees every tick. Returns the seconds flown.
  c.fly=(how,{seconds=200,until,each}={})=>{const start=c.run().node;let t=0;
    for(;t<seconds&&c.run().stage==='active'&&c.run().node===start&&!until?.();t+=DT){c.step(how());each?.(t);}return t;};
  c.gap=ship=>near(pilot,ship);
  // A lost captain waits out the countdown and is picked up.
  // Alongside the Minbari ship, the crossing, and home to tell Colm. Returns the finished run.
  c.deliver=()=>{if(c.run().node==='door')c.fly(c.pilots.meet,{seconds:60});assert.equal(c.run().node,'aboard');c.choose('home');assert.equal(c.run().node,'back');
    c.move(home.systemId,home.portId);for(let i=0;i<30&&c.run().node==='back';i++)c.step();assert.equal(c.run().node,'told');
    const run=c.run();c.choose('done');assert.equal(run.stage,'success');collectSharedRewards(region,run,pilot);return run;};
  c.wakeUp=()=>{for(let i=0;i<300&&!confirmRecovery(c.world,pilot.id,pilot.account.shipGeneration??0);i++)c.step();return pilot.portId;};
  return c;
}
