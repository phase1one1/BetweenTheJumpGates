// What a pilot meets on a lane besides wrecks and raiders: the signals to choose from, calls for help, traps, a lost survey ship, passing traffic,
// the guide of a lost pilot and the talk on the radio. Real content, real region, real entry points.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,signalsOf,siteRules,sitesOf,siteStateOf} from './hyperspace-sites.mjs';
import {callRules,explorerRules,voiceOfCall} from './hyperspace-calls.mjs';
import {guideRules,passingRules} from './hyperspace-company.mjs';
import {laneVoices,missionSpeaks} from './hyperspace-talk.mjs';
import {laneWorldOf} from './hyperspace-lane-world.mjs';
import {laneMetres,metresPerMilli} from './hyperspace-lane.mjs';
import {readSeconds} from './hail-turns.mjs';
import {boardingRewardPool,rewardOdds} from './loot-sources.mjs';
import {standingOf} from './faction-standing.mjs';
import {foundPiece} from './venue-word.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {readWreckLog} from './hyperspace-logs.mjs';
import {validateShip} from './ship-invariants.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
after(()=>{forceAmbush(null);forceSites(null);});
function rig({sites=null,year=2259,destination='gorash'}={}) {
  forceAmbush('none');forceSites(sites);
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=year;joinRegion(region,'p','p');tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];instance.siteYear=year;
  return {region,pilot,instance,member:pilot.hyper,world:()=>laneWorldOf(instance)};
}
function put(r,{x,y,z}) {
  const m=r.member,milli=z/metresPerMilli;
  m.s=Math.floor(milli);m.carry=milli-m.s;m.longitudinalOffsetM=0;m.u=m.ship.x=x;m.v=m.ship.y=y;m.ship.z=z;
  m.node=Math.max(0,r.instance.nodes.findLastIndex(n=>n<=m.s));
  Object.assign(m.ship,{vx:0,vy:0,vz:0,speed:0});
}
const heard=r=>missionHailsFor(r.region,r.pilot).map(line=>line.text);
const routeOf=legs=>({legs:Array.from({length:legs},()=>({lengthMilli:1100})),nodes:Array.from({length:legs+1},(_,i)=>i*1100)});

test('a trip of three legs or more always holds a capital wreck, usually guarded; its salvage is Rare or better',()=>{
  forceSites(null);let guarded=0;const n=400;
  for(let seed=0;seed<n;seed++) {
    const capitals=sitesOf({seed,siteYear:2258,...routeOf(3+seed%3)}).filter(site=>site.tier==='capital');
    assert.ok(capitals.length,'seed '+seed);
    assert.ok(capitals.every(site=>['veteran','elite','champion'].includes(site.captain)));
    guarded+=Number(capitals.some(site=>site.guarded));
  }
  assert.ok(guarded/n>.6,'guarded '+guarded/n);
  assert.equal(rewardOdds({family:'boarding',odds:siteRules.capitalOdds}).Regular,0);
  assert.ok(boardingRewardPool('heavy',{faction:'earth'}).length>boardingRewardPool('heavy').length,'the navy adds its own gear');
});

test('the pilot has every signal in reach to choose from, with its size; a large ship is heard from further off',()=>{
  const r=rig({destination:'sol',year:2258});tickN(r.region,.2);
  const seen=new Map(),view=regionalState(r.region,'p').hyper;
  assert.deepEqual(view.transmission,view.signals[0] ?? null,'the nearest one is the default');
  for(let milli=200;milli<r.instance.totalMilli-300;milli+=300){put(r,{x:0,y:0,z:milli*metresPerMilli});r.member.zone='clear';for(const signal of signalsOf(r.instance,r.member))seen.set(signal.id,signal);}
  for(const site of sitesOf(r.instance).filter(site=>site.tier==='capital'))assert.ok(seen.has(site.id),'the capital wreck '+site.id+' shows from the beam');
  assert.ok([...seen.values()].some(signal=>/Large ship|Automated/.test(signal.label)));
  assert.ok(siteRules.sensorLargeM>siteRules.sensorM);
});

function callRig(kind,opts) {
  const r=rig({sites:kind,...opts});tickN(r.region,.2);
  const site=sitesOf(r.instance).find(s=>s.kind===kind);assert.ok(site,kind+' site');
  put(r,{x:0,y:0,z:r.instance.nodes[site.leg]*metresPerMilli+100});tickN(r.region,.2);
  assert.equal(siteStateOf(r.instance,site.id),'live');
  const ship=()=>r.world().traffic.find(s=>s.siteId===site.id);
  assert.ok(ship());assert.deepEqual(validateShip(ship(),r.world()) ?? [],[]);
  return {...r,site,ship,voice:voiceOfCall(r.instance,site)};
}
test('a stranded crew: the call, the rescue by staying close, the pay and the thanks, once',()=>{
  const c=callRig('stranded');put(c,{x:c.site.x,y:c.site.y,z:c.site.z-2000});tickN(c.region,.2);
  assert.ok(heard(c).includes(c.voice.call));
  const credits=c.pilot.account.credits,standing=standingOf(c.pilot.account,'civilian');
  put(c,{x:c.site.x,y:c.site.y,z:c.site.z-200});tickN(c.region,callRules.rescueSeconds-1);
  assert.equal(c.pilot.account.credits,credits,'not yet');
  tickN(c.region,1.5);
  const paid=c.pilot.account.credits-credits;
  assert.ok(paid>=callRules.rescueCredits[0] && paid<=callRules.rescueCredits[1],'paid '+paid);
  assert.equal(standingOf(c.pilot.account,'civilian'),standing+callRules.rescueStanding);
  assert.ok(heard(c).includes(c.voice.thanks));
  assert.equal(siteStateOf(c.instance,c.site.id),'done');
  tickN(c.region,callRules.rescueSeconds+2);
  assert.equal(c.pilot.account.credits-credits,paid,'paid once');
});
test('robbing them instead costs standing, and they say so',()=>{
  const c=callRig('stranded');put(c,{x:c.site.x,y:c.site.y,z:c.site.z-600});tickN(c.region,.1);
  const before=standingOf(c.pilot.account,'civilian');
  Object.assign(c.ship(),{boardingState:'plundered',boardingPilotId:'p'});tickN(c.region,.2);
  assert.ok(heard(c).includes(c.voice.robbed));
  assert.ok(standingOf(c.pilot.account,'civilian')<before);
});
test('a trap sounds like any call; its raiders come through once the pilot is close',()=>{
  const c=callRig('trap'),signal=signalsOf(c.instance,{...c.member,u:c.site.x,v:c.site.y}).find(s=>s.id===c.site.id);
  assert.match(signal?.label ?? 'Distress call',/^Distress call$/);
  put(c,{x:c.site.x,y:c.site.y,z:c.site.z-3000});tickN(c.region,.5);
  assert.ok(heard(c).includes(c.voice.call));
  assert.equal(c.world().raiders.filter(s=>s.siteId===c.site.id).length,0,'nobody there');
  put(c,{x:c.site.x,y:c.site.y,z:c.site.z-1000});tickN(c.region,.3);
  const raiders=c.world().raiders.filter(s=>s.siteId===c.site.id);
  assert.ok(raiders.length>=callRules.trapGuards[0] && raiders.every(s=>!s.guardAsleep));
  assert.ok(heard(c).includes(c.voice.reveal));
});
test('a lost survey ship follows a beacon, or the pilot, to the beam',()=>{
  const c=callRig('explorer',{destination:'sol'}),credits=c.pilot.account.credits;
  put(c,{x:c.site.x,y:c.site.y+300,z:c.site.z-1500});tickN(c.region,.2);
  assert.ok(heard(c).includes(c.voice.call) && heard(c).includes(c.voice.follow));
  const off=()=>Math.hypot(c.ship().x,c.ship().y),start=off(),lead=k=>({x:c.site.x*k,y:c.site.y*k,z:c.site.z});
  put(c,lead(.8));tickN(c.region,3);
  assert.ok(off()<start-300,'she follows');
  c.instance.beacons=[{id:'nb1',slot:c.member.slot,owner:'p',...lead(.2)}];
  for(let i=0;i<60 && siteStateOf(c.instance,c.site.id)!=='done';i++)tickN(c.region,1);
  assert.equal(siteStateOf(c.instance,c.site.id),'done');
  assert.equal(c.pilot.account.credits-credits,explorerRules.credits);
  assert.ok(heard(c).includes(c.voice.home));
});

test('traffic passes beside the beam, one ship at a time, never close to it, and cannot be hurt',()=>{
  for(const year of [2258,2260,2262]) {
    const r=rig({year,destination:'sol'}),names=new Set();
    for(let i=0;i<30*30 && inHyper(r.pilot) && r.member.state==='lane';i++) {
      tickRegion(r.region,step);
      const passing=r.world()?.traffic.filter(s=>s.lanePass) ?? [];
      assert.ok(passing.length<=1);
      for(const ship of passing){names.add(ship.id);assert.ok(Math.hypot(ship.x,ship.y)>60 && ship.invulnerable);if(names.size===1)assert.deepEqual(validateShip(ship,r.world()) ?? [],[]);}
    }
    assert.ok(names.size>=2,'met '+names.size+' in '+year);
  }
});

test('a pilot who stays lost can follow the guide to the beam',()=>{
  let met=0;
  for(let n=0;n<6;n++) {
    const r=rig({year:2260,destination:'sol'});tickN(r.region,.2);
    r.instance.seed+=n*7919;
    const z=laneMetres(r.member)+3000;let guide;
    for(let i=0;i<guideRules.lostSeconds+2;i++){put(r,{x:12000,y:0,z});tickN(r.region,1);guide??=r.world().traffic.find(s=>s.laneGuide);}
    if(!guide)continue;
    met++;
    for(let i=0;i<70 && r.world().traffic.includes(guide);i++){put(r,{x:12000,y:0,z});tickN(r.region,1);}
    assert.ok(Math.hypot(guide.x,guide.y)<guideRules.goneM+50,'it ends at the beam');
    break;
  }
  assert.ok(met>0);
});

test('the radio on a ride: one line after the other, with time to read each, and silence while a chase is on',()=>{
  const r=rig({year:2258,destination:'sol'});let last=null;const said=[];
  for(let i=0;i<30*34 && r.member.state==='lane';i++) {
    tickRegion(r.region,step);
    const lines=(r.member.radio ?? []).filter(line=>/radio-/.test(line.id));
    for(const line of lines)if(!said.some(row=>row.id===line.id)){said.push({id:line.id,text:line.text,at:i*step});if(last&&line.id.split(':')[2]===last.id.split(':')[2])assert.ok(i*step-last.at>=readSeconds(last.text),'time to read');last=said.at(-1);}
  }
  assert.ok(said.length>=2,'heard '+said.length);
});

test('a boarded wreck gives up its last log entry, once, and some logs are news for the Journal',()=>{
  let read=0;
  for(const year of [2259,2261])for(let n=0;n<4;n++) {
    const r=rig({sites:'loot',year,destination:'sol'});tickN(r.region,.2);
    const wreck=r.world().traffic.filter(s=>s.siteWreck && laneVoices.logs.some(log=>log.hulls.includes(s.hullId) && log.years.includes(year) && !log.word))[n];
    if(!wreck)continue;
    put(r,{x:wreck.x,y:wreck.y,z:wreck.z-300});Object.assign(wreck,{boardingState:'plundered',boardingPilotId:'p'});tickN(r.region,.2);wordTick(r.region,step);
    const lines=missionHailsFor(r.region,r.pilot).filter(line=>/^Ship’s log/.test(line.speaker));
    assert.ok(lines.length>=1 && lines.every(line=>line.text.length<=300),wreck.hullId);
    const id=lines[0].id;tickN(r.region,2);wordTick(r.region,step);assert.equal(r.member.radio.filter(line=>line.id===id).length,1);read++;
  }
  assert.ok(read>0);
  // After the Shadow War a log of 2261 is news: it teaches the pilot once.
  const r=rig({year:2259});r.region.missionGraph.flags={...r.region.missionGraph.flags,'canon.ancientsDeparted':true};let taught=0;
  for(const log of laneVoices.logs.filter(log=>log.word))for(const hullId of log.hulls)for(const year of log.years){
    r.region.missionGraph.year=year;r.pilot.account.word=undefined;r.member.wreckToRead={hullId,key:log.id};
    if(readWreckLog(r.region,r.pilot,r.region.missionGraph)){taught++;assert.ok(Object.keys(r.pilot.account.word.held).length===1);}
  }
  assert.ok(taught>0,'a log can be news');
});

test('a step with lines of its own for the systems on the way is not talked over',()=>{
  const run=hails=>({stage:'active',node:'a',members:[{id:'p'}],definitionSnapshot:{nodes:{a:{hails}}}}),instance={route:['epsilon','new_harbor','wayfarer']};
  const speaks=(...hails)=>missionSpeaks({missionGraph:{runs:[run(hails)]}},instance,{id:'p'}),at=(systemId,kind='presence')=>({systemId,trigger:{kind}});
  assert.equal(speaks(at('new_harbor')),true);
  assert.equal(speaks(at('epsilon'),at('wayfarer'),at('new_harbor','proximity')),false,'the ends of the trip do not count');
});

test('the voices: every ride names a real step, every year has traffic, radio, hunters and calls, and every line fits the box',()=>{
  const byId=new Map(missionDefinitions.map(mission=>[mission.id,mission])),rides=laneVoices.rides.map(ride=>[ride.mission,ride.node].flat());
  for(const [mission,...nodes] of rides){assert.ok(byId.has(mission),mission);for(const node of nodes)assert.ok(byId.get(mission).nodes[node],mission+' '+node);}
  for(const year of [2258,2259,2260,2261,2262])for(const list of ['radio','passing','hunters','stranded','traps'])assert.ok(laneVoices[list].some(row=>row.years.includes(year)),list+' '+year);
  for(const row of [...laneVoices.rides,...laneVoices.radio])for(const line of row.lines)assert.ok(line.speaker && line.text.length<=180,row.id);
  for(const kind of Object.keys(passingRules.kinds))assert.ok(laneVoices.passing.some(row=>row.kind===kind),kind);
  const r=rig();
  for(const log of laneVoices.logs)if(log.word)assert.ok(log.years.some(year=>typeof foundPiece(r.region,{},{year,flags:{},history:[]},log.word,true)==='boolean'),log.word);
});
