// Faction consequences P4, E10 (2026-11-27): the traffic hail wiring reads the canon envelope lean by year, since missions no longer move
// lean. A system with Shadow lean may swap a routine reply for a variant line; in 2261 a system that was strong-Shadow in 2260 may relay
// a Vorlon warning. Nothing becomes hostile or is destroyed.
import assert from 'node:assert/strict';
import {test,mock} from 'node:test';
import {attachFlightComms} from './flight-comms.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';

function setup(systemId='epsilon'){
 mock.timers.enable({apis:['Date'],now:1000000});
 const region=createRegion(),world=region.get(systemId);initializeMissionSystem(region,[]);
 addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.docked=false;
 const handlers={},sent=[],client={sessionId:'p',send:(type,message)=>sent.push(message)};
 attachFlightComms({region,onMessage:(type,fn)=>{handlers[type]=fn;},clients:[client],exchange:{}},()=>{});
 const hail=id=>{mock.timers.tick(1000);sent.length=0;handlers.hail(client,{action:'hail',kind:'traffic',id});return sent.at(-1)?.line;};
 const ships=()=>trafficSnapshot(world).filter(s=>!s.disabled&&s.faction!=='shadow'&&s.status!=='Escaping to the jumpgate'&&!String(s.status).startsWith('Engaging '));
 return {region,world,hail,ships};
}
// Thirty extra patrols so the per-ship chances have a sample to act on.
const crowd=world=>{const template=createRegion().get('epsilon').ambientTraffic[0];world.ambientTraffic=Array.from({length:30},(_,i)=>({...structuredClone(template),id:'amb-'+i}));};
const variant=/Nobody speaks|Nothing else comes back|isn’t talking|worth talking about|Ask at the dock|Not today, friend|proper office|referred onward|Everything is in hand/;
const warning=/Vorlon relay|Vorlon patrol|Vorlon advisory/;
const sample=(region,hail,ships,years)=>years.flatMap(year=>{region.missionGraph.year=year;return ships().map(s=>hail(s.id));});

test('a system with no lean in the envelope never changes a traffic reply',()=>{
 const {region,world,hail,ships}=setup('narn');crowd(world);
 region.missionGraph.year=2262;
 const lines=ships().map(s=>hail(s.id));
 assert.ok(lines.length>=30,'enough traffic was hailed');
 assert.ok(lines.filter(line=>variant.test(line)).length<=lines.length/10,'at most a stray variant where the envelope lean has faded');
 for(const line of lines)assert.doesNotMatch(line,warning);
 mock.timers.reset();
});

test('envelope lean turns some routine replies into variant lines, deterministically, and never into hostility',()=>{
 const {region,world,hail,ships}=setup('gorash');crowd(world);region.missionGraph.year=2260;
 const first=sample(region,hail,ships,[2260]),second=sample(region,hail,ships,[2260]);
 assert.deepEqual(first,second,'the same ship answers the same way in the same year');
 const hits=first.filter(line=>variant.test(line));
 assert.ok(hits.length>0&&hits.length<first.length,'some, not all: '+hits.length+' of '+first.length);
 for(const line of first)assert.doesNotMatch(line,/attack|destroy|fire on|hostile|weapons/i);
 mock.timers.reset();
});

test('2261 may relay a Vorlon warning where the 2260 envelope was strong Shadow; a disabled ship keeps its ordinary reply; nothing is touched',()=>{
 const {region,world,hail,ships}=setup('gorash');region.missionGraph.year=2261;
 const state=()=>JSON.stringify([world.traffic.map(s=>[s.id,s.hull,s.destroyed,s.disabled,s.hostile]),world.sites,world.dockingClosed,world.tradeRestricted]);
 // Thirty extra patrols so the half-per-ship warning chance has a sample to act on.
 const template=createRegion().get('epsilon').ambientTraffic[0];
 world.ambientTraffic=Array.from({length:30},(_,i)=>({...structuredClone(template),id:'amb-'+i}));
 const before=state();
 const lines=ships().map(s=>hail(s.id)),warned=lines.filter(l=>warning.test(l));
 assert.ok(warned.length>5&&warned.length<lines.length,'about half warn: '+warned.length+' of '+lines.length);
 for(const line of warned)assert.doesNotMatch(line,/destroy|attack|fire/i);
 assert.equal(state(),before);
 // Not outside 2261: the same ships answer normally in 2260.
 region.missionGraph.year=2260;
 assert.equal(ships().map(s=>hail(s.id)).filter(l=>warning.test(l)).length,0);
 // A disabled ship keeps its ordinary reply.
 region.missionGraph.year=2261;
 world.ambientTraffic[0].disabled=true;
 assert.match(hail('amb-0'),/Drives are down/);
 mock.timers.reset();
});
