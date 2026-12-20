import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {settleFleetEncounter,recordRescue,absentParticipants} from '../../packages/sim/encounter-outcomes.mjs';
import {seasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {rescueOffers} from '../../packages/sim/rescue-choices.mjs';
import {landingNews} from '../../packages/sim/landing-news.mjs';
import {localPriceMultiplier} from '../../packages/sim/local-effects.mjs';
import {systemStanceFor} from './chart-reports.mjs';
import {openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';
import {stampWorldWar} from '../../packages/sim/faction-war.mjs';
import {advanceClashes} from '../../packages/sim/fleet-ops.mjs';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';

test('a v7 checkpoint keeps the fleet and resolves support once while the pilot is offline',()=>{
  const key=saveSeatKey('c1'.repeat(32)),system='selari_crossing';
  const open=saved=>{
    const region=createRegion(),world=region.get(system);
    const save=openMemoryPilotCampaign('encounter-review',saved,()=>{});
    save.restore(region);
    initializeMissionSystem(region,[]);
    region.missionGraph.year=2259;
    stampWorldWar(world,2259,{},false);
    return {save,region,world};
  };
  const a=open();
  assert.ok(a.save.join(a.region,'pilot',key,'Kestrel','meridian-courier'));
  const pilot=a.region.get('epsilon').pilots.get('pilot');
  a.world.fleetWaves=[];
  seedSimRandom(a.world,17);
  advanceClashes(a.world,.1,{});
  a.world.clash.timer=0;
  advanceClashes(a.world,.1,{});
  a.region.get('epsilon').pilots.delete(pilot.id);
  a.world.pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:a.world.gate.x,y:a.world.gate.y,z:a.world.gate.z,docked:false});
  advanceClashes(a.world,.1,{});
  // Enter the reported engagement's contact band before checkpointing the live fleet.
  const center=a.world.clash.center;
  assert.ok(center);
  const dx=pilot.x-center.x,dy=pilot.y-center.y,dz=pilot.z-center.z;
  const scale=3500/Math.hypot(dx,dy,dz);
  Object.assign(pilot,{x:center.x+dx*scale,y:center.y+dy*scale,z:center.z+dz*scale});
  advanceClashes(a.world,.1,{});
  assert.equal(a.world.clash.phase,'live');
  a.world.clash.crew=[{pilotKey:key,share:.44,rival:'centauri',first:0,last:3}];
  const b=open(JSON.parse(JSON.stringify(a.save.snapshot(a.region))));
  assert.equal(b.world.clash.phase,'live');
  assert.equal(b.world.fleetWaves.filter(w=>w.clashId!==undefined).length,2);
  advanceClashes(b.world,b.world.clash.duration+1,{});
  const after=JSON.parse(JSON.stringify(b.save.snapshot(b.region)));
  assert.equal(after.seats[key].account.missionStanding.narn,2);
  const c=open(after);
  advanceClashes(c.world,.1,{});
  assert.equal(c.save.snapshot(c.region).seats[key].account.encounterHistory.length,1);
  for(const game of [a,b,c])game.save.close();
});

function stage(){
  const region=createRegion();
  initializeMissionSystem(region,[]);
  const world=region.get('narn'),graph=region.missionGraph;
  const pilot={name:'Kestrel',id:'session',legalId:'seat',account:{missionStanding:{narn:39}}};
  world.pilots.set(pilot.id,pilot);
  return {region,world,pilot,graph};
}
const battle={id:'border-4',credits:[{pilotKey:'seat',beneficiary:'narn',rival:'centauri'}]};

test('personal combat receipt, shared security, attributed news, private chart and expiry',()=>{
  const {region,world,pilot,graph}=stage();
  const other={account:{}};
  settleFleetEncounter(world,battle);
  settleFleetEncounter(world,battle);
  assert.deepEqual(pilot.account.missionStanding,{narn:41,centauri:-1});
  assert.equal(pilot.account.encounterHistory.length,1);
  assert.equal(world.security,1);
  assert.match(pilot.encounterHail.text,/Narn/);
  assert.ok(landingNews(region,world,{routes:[]}).some(r=>r.body.includes('Kestrel')));
  assert.ok(systemStanceFor(region,pilot,'narn').narn.changes.contribution);
  assert.equal(systemStanceFor(region,other,'narn').narn.changes.contribution,undefined);
  graph.contractEpoch=graph.localEffects[0].untilEpoch;
  assert.equal(world.security,0);
  assert.equal(landingNews(region,world,{routes:[]}).some(r=>r.body.includes('Kestrel')),false);
});

test('medical relief is shared once, bounded, and rolled back with the claim',()=>{
  const {world,pilot,graph}=stage();
  const theme=seasonIncidents.find(item=>item.id==='border-medical');
  const event={id:'narn-frontier-3',theme,rescue:{shipName:'Swift'}};
  const offers=rescueOffers(event,pilot,70,world);
  const row={...offers.find(item=>item.action==='rescue-faction'),firstClaim:true};
  const price=()=>localPriceMultiplier(graph,'narn','medical-supplies');
  const rollback=recordRescue(world,pilot,event,row);
  assert.ok(price()<1);
  rollback();
  assert.equal(price(),1);
  assert.equal(pilot.account.encounterHistory,undefined);
  for(let i=0;i<8;i++)recordRescue(world,pilot,{...event,id:'narn-frontier-'+i},row);
  const prior=price();
  const [claim]=rescueOffers({...event,rescue:{...event.rescue,resolution:row.resolution}},pilot,70,world);
  recordRescue(world,{account:{}},event,{...claim,firstClaim:false});
  assert.equal(price(),prior);
  assert.equal(graph.localEffects.length,1);
  assert.equal(pilot.account.encounterHistory.length,5);
  graph.clock=3601;
  assert.equal(price(),1);
});

test('no personal rewards from unseen events or replay, stable absent seat is credited on resolution',()=>{
  const {world,pilot,region}=stage();
  world.pilots.clear();
  absentParticipants.set(region,key=>key==='seat'?pilot:null);
  settleFleetEncounter(world,{...battle,abstract:true});
  region.trainingReplay=true;
  settleFleetEncounter(world,battle);
  assert.equal(pilot.account.encounterHistory,undefined);
  region.trainingReplay=false;
  settleFleetEncounter(world,battle);
  assert.equal(pilot.account.missionStanding.narn,41);
  assert.equal(pilot.encounterHail,undefined);
});
