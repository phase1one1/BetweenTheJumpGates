import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {createExperienceTracker,leaving} from './mission-experience.mjs';

// A hostile that is opening its own jump point (a `jumpOut` effect) or withdrawing has stopped fighting: it is no contact for the tracker
// (storyboard 2026-12-05: 5.4 counted the Drakh dark ship as first contact while it was leaving).
function fixture(){
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Participant');const pilot=world.pilots.get('p');Object.assign(pilot,{x:0,y:6000,z:0,docked:false});
  const run={id:'leave-fixture',definitionId:'fixture',node:'n',stage:'active',title:'Leave',members:[{id:'p'}],groups:{},receipts:[],elapsed:0};
  applyMissionEffect(region,{},run,{type:'spawn',group:'dark',systemId:'epsilon',position:[0,6000,1500],ships:[{hullId:'starfury',name:'Dark ship',role:'attacker'}],hostile:true},'dark');
  region.missionGraph={runs:[run]};
  return {region,run,pilot,ship:findMissionEntities(region,run,'dark')[0]};
}
const firstContact=c=>c.tracker.report()[0].nodes[0].firstContactSeconds;

test('a hostile in range is contact; the same hostile opening its jump point is not',()=>{
  const fighting=fixture();fighting.tracker=createExperienceTracker({definitions:[]});
  for(let i=0;i<5;i++)fighting.tracker.sample(fighting.region,1);
  assert.notEqual(firstContact(fighting),null,'a fighting hostile in range is contact');
  assert.equal(leaving(fighting.ship),false);

  const jumping=fixture();jumping.tracker=createExperienceTracker({definitions:[]});
  applyMissionEffect(jumping.region,{},jumping.run,{type:'jumpOut',group:'dark'},'out');
  assert.equal(leaving(jumping.ship),true);
  for(let i=0;i<5;i++)jumping.tracker.sample(jumping.region,1);
  assert.equal(firstContact(jumping),null,'a ship opening its jump point is not a threat');

  const withdrawing=fixture();withdrawing.tracker=createExperienceTracker({definitions:[]});
  withdrawing.ship.missionWithdrawing=true;
  for(let i=0;i<5;i++)withdrawing.tracker.sample(withdrawing.region,1);
  assert.equal(firstContact(withdrawing),null,'a withdrawing ship is not a threat');

  const shrouded=fixture();shrouded.tracker=createExperienceTracker({definitions:[]});
  shrouded.ship.shrouded=true;
  for(let i=0;i<5;i++)shrouded.tracker.sample(shrouded.region,1);
  assert.equal(firstContact(shrouded),null,'a masked shrouded hull is only a smear, not contact');
  shrouded.ship.designatedSeconds=10;
  for(let i=0;i<5;i++)shrouded.tracker.sample(shrouded.region,1);
  assert.notEqual(firstContact(shrouded),null,'once designated it is contact');
});

// The engine skips a hand-off event whose groups are gone (4.1 Falling Toward Apotheosis: every raider killed, so the departure hand-offs
// of the transports have nothing to retarget). The unfired-beat check reads the engine's own test, so that is not a failure.
test('a retarget event with no living group to retarget is not an unfired beat',async()=>{
  const {eventEffectsApplicable}=await import('./mission-system.mjs');
  const {chapterFourMissions}=await import('../../content/missions/chapter4.mjs');
  const burn=chapterFourMissions.find(definition=>definition.id==='ch4-apotheosis').nodes.shot;
  const handOff=burn.events.find(event=>event.id==='raid-a-long-tare-departed');
  assert.ok(handOff&&handOff.effects.some(effect=>effect.type==='retarget'),'the real hand-off event exists');
  const c=fixture();
  for(const group of ['raid-a','coop-second-shift'])applyMissionEffect(c.region,{},c.run,{type:'spawn',group,systemId:'epsilon',position:[0,6000,1500],ships:[{hullId:'starfury',name:group,role:'attacker'}],hostile:group==='raid-a'},group);
  assert.equal(eventEffectsApplicable(c.region,c.run,handOff),true,'both groups alive');
  for(const ship of findMissionEntities(c.region,c.run,'raid-a')){ship.destroyed=true;ship.hull=0;}
  assert.equal(eventEffectsApplicable(c.region,c.run,handOff),false,'every raider dead: nothing to hand off');
});
