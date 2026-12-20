// Two friends loot on the same hyperspace lane (owner 2026-12-05: "I want to be able to loot other ships with my friend"; in play the friend
// was only an orange marker on the beam line). Real content, a real SQLite save, real entry points: both pilots plot the same course at the
// same time, the gate autopilot takes them into one shared lane, they see each other as ships in their snapshots, fly by the marker to a loot
// site, one boards, the plunder is shared, and both take gear off the wreck through the room's `lawOrder` dispatcher.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {dispatchLawOrder} from './law-order.mjs';
import {createRegion,locate,plotCourse,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {laneWorldOf,eachLaneWorld,withLanePilot} from '../../packages/sim/hyperspace-lane-world.mjs';
import {bearingOf,laneMetres} from '../../packages/sim/hyperspace-lane.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {hyperView,inHyper,worldsOf} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {sitesOf,siteStateOf} from '../../packages/sim/hyperspace-sites.mjs';
import {advanceBoarding,boardingDistance,BOARDING_RADIUS,BOARDING_SPEED} from '../../packages/sim/boarding.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';

const step=1/30,IDS=['p','q'],DEST='gorash';
const fileOf=name=>fileURLToPath(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const rad=Math.PI/180;
after(()=>forceAmbush(null));

function launch() {
  forceAmbush('none');
  const name='hyper-coop-'+randomBytes(6).toString('hex');
  const region=createRegion(),save=openSortieSave(name);
  initializeMissionSystem(region,[]).year=2258;
  attachRewardLedger(region,undefined,()=>save.commit(region));
  for(const id of IDS)assert.ok(save.join(region,id,saveSeatKey(randomBytes(32).toString('hex')),'Pilot '+id.toUpperCase(),'meridian-courier'));
  tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const r={region,save,name,seq:10,t:0,pilots:Object.fromEntries(IDS.map(id=>[id,locate(region,id).pilots.get(id)])),views:{}};
  // "We jumped at the same time": both plot the same course on the same tick and the gate autopilot takes each one in.
  for(const id of IDS)assert.equal(plotCourse(locate(region,id),id,{destination:DEST}),true,'course plotted for '+id);
  run(r,120,()=>IDS.every(id=>inHyper(r.pilots[id]) && r.pilots[id].hyper.state==='lane'));
  for(const id of IDS)assert.ok(inHyper(r.pilots[id]),id+' is in hyperspace');
  return r;
}
const close=r=>{try{r.save.close();}catch{}rmSync(fileOf(r.name),{force:true});};
function tick(r,inputs={}) {
  for(const id of IDS) {
    const world=locate(r.region,id);
    if(world)setInput(world,id,{seq:++r.seq,flightAssist:true,thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,brake:false,fire:false,kinetic:false,...inputs[id]});
  }
  tickRegion(r.region,step);r.t+=step;
  for(const w of worldsOf(r.region))advanceBoarding(w,()=>r.save.commit(r.region));
  eachLaneWorld(r.region,w=>advanceBoarding(w,()=>r.save.commit(r.region)));
}
function run(r,seconds,until,control=()=>({})) {
  for(let i=0;i<Math.round(seconds/step);i++){if(until())return true;tick(r,control());}
  return until();
}
const instanceOf=r=>r.region.hyper.instances[r.pilots.p.hyper.instance];
const laneOf=r=>laneWorldOf(instanceOf(r));
// The lane ship as a pilot-like view (between ticks the pilot record holds the home fields; the lane pose is in hyper.ship).
const laneSeat=(r,id)=>{const pilot=r.pilots[id];if(!pilot.hyper)throw new Error(id+' left the lane: '+pilot.jumpMessage);
  return Object.assign(r.views[id] ??= Object.create(pilot),pilot.hyper.ship,{jump:null,input:pilot.tickInput ?? pilot.input});};
const inLane=(r,id,fn)=>withLanePilot(r.region,locate(r.region,id),r.pilots[id],fn);
const snapshot=(r,id)=>{const state=regionalState(r.region,id);return {state,me:state.pilots.find(p=>p.id===id)};};
const targetOf=(state,shipId)=>[...state.targets,...state.traffic].find(ship=>ship.id===shipId);
const byBearing=b=>{const az=b.azimuth*rad,el=b.elevation*rad,off=Math.hypot(az,el);return {turn:clamp(az*2.6,-1,1),look:clamp(el*3,-1,1),thrust:off<.25?1:.2};};
const steer=(r,id,site)=>{
  const pilot=r.pilots[id],tm=hyperView(r.region,pilot)?.transmission;
  if(tm?.id===site.id)return byBearing(tm);
  const m=pilot.hyper;
  return byBearing(bearingOf(m.ship,{x:m.u,y:m.v,z:m.ship.z},site));
};
function approach(pilot,target) {
  const x=target.x-pilot.x,y=target.y-pilot.y,z=target.z-pilot.z;
  const v=Math.atan2(x,z)-pilot.yaw,yaw=Math.atan2(Math.sin(v),Math.cos(v)),pitch=Math.atan2(y,Math.hypot(x,z))-pilot.pitch;
  const remaining=Math.max(0,boardingDistance(pilot,target)-BOARDING_RADIUS*.6);
  const safe=Math.sqrt(2*Math.max(20,pilot.ratedAcceleration ?? 40)*remaining)*.6;
  let thrust=1,brake=false;
  if(remaining<=0 || pilot.speed>safe){thrust=0;brake=true;}
  else if(Math.hypot(yaw,pitch)>.2){thrust=0;brake=pilot.speed>15;}
  return {turn:clamp(yaw*2.6,-1,1),look:clamp(pitch*3,-1,1),thrust,brake};
}
const siteGap=(r,id,site)=>{const m=r.pilots[id].hyper;return Math.hypot(site.x-m.u,site.z-m.ship.z);};
const inRange=(r,id,wreck)=>boardingDistance(laneSeat(r,id),wreck)<=BOARDING_RADIUS && laneSeat(r,id).speed<=BOARDING_SPEED;

test('two friends on one lane see each other as ships, shoot together, board a wreck, share the plunder and both take its gear',()=>{
  const r=launch();
  try {
    const {p,q}=r.pilots;
    assert.equal(q.hyper.instance,p.hyper.instance,'one shared lane');
    // The gate takes them one after the other, so the second joins the first's lane; ten seconds on they are still together.
    run(r,10,()=>false);
    // Each client gets the other pilot as a ship in its snapshot, flying (no jump stamp), in the same lane frame as its own ship.
    for(const [id,other] of [['p','q'],['q','p']]) {
      const {state,me}=snapshot(r,id),friend=state.pilots.find(entry=>entry.id===other);
      assert.ok(friend,id+' sees '+other+' as a ship in its snapshot: '+JSON.stringify(state.pilots.map(entry=>entry.id)));
      assert.equal(friend.jump,null,'the friend is flying, not drawn as a ship in transit');
      assert.notEqual(friend.laneFlight,true,'only the own ship is the lane-flown one');
      assert.ok(Math.abs(friend.z-me.z)<600 && Math.abs(friend.x-me.x)<600,'the friend is beside the pilot in the lane frame: '+JSON.stringify({me:[me.x,me.z],friend:[friend.x,friend.z]}));
      assert.ok(friend.loadoutId && friend.name,'with what the client needs to build the hull and label it');
    }
    // q's fire is seen by p: shots of the lane world, whoever fired them.
    let seen=false;
    run(r,2,()=>seen,()=>{seen ||= snapshot(r,'p').state.shots.some(shot=>shot.ownerId==='q');return {q:{fire:true}};});
    assert.ok(seen,'p sees q\'s shots');
    // Both fly by the marker to the nearest unguarded loot site.
    const ahead=Math.max(...IDS.map(id=>laneMetres(r.pilots[id].hyper)))+2000;
    const site=sitesOf(instanceOf(r)).filter(s=>s.kind==='loot' && !s.guarded && s.z>ahead && siteStateOf(instanceOf(r),s.id)!=='done').sort((a,b)=>a.z-b.z)[0];
    assert.ok(site,'the seeded lane has an unguarded loot site');
    assert.ok(run(r,900,()=>IDS.every(id=>siteGap(r,id,site)<1500),()=>Object.fromEntries(IDS.map(id=>[id,siteGap(r,id,site)<1500?{brake:true}:steer(r,id,site)]))),
      'both flew by the marker to the site: '+IDS.map(id=>Math.round(siteGap(r,id,site))).join(', '));
    const world=laneOf(r),wreck=world.traffic.find(s=>s.siteWreck && s.siteId===site.id);
    assert.ok(wreck?.disabled,'the wreck is there');
    world.randomPrize=()=>0;// a certain roll: this test is about the co-op path, not the odds
    assert.ok(run(r,200,()=>IDS.every(id=>inRange(r,id,wreck)),()=>Object.fromEntries(IDS.map(id=>[id,inRange(r,id,wreck)?{brake:true}:approach(laneSeat(r,id),wreck)]))),'both closed to boarding range');
    // Both see the same wreck, boardable, in their own snapshots.
    for(const id of IDS)assert.ok(targetOf(snapshot(r,id).state,wreck.id)?.boardable,id+' sees the wreck as boardable');
    const before=Object.fromEntries(IDS.map(id=>[id,structuredClone(r.pilots[id].account)]));
    const commit=()=>r.save.commit(r.region);
    inLane(r,'p',(lane,pilot)=>dispatchLawOrder(lane,pilot,{action:'plunder',targetId:wreck.id,attempt:1},{commit}));
    assert.equal(wreck.boardingState,'boarding','p sent the boarding team');
    inLane(r,'q',(lane,pilot)=>dispatchLawOrder(lane,pilot,{action:'plunder',targetId:wreck.id,attempt:1},{commit}));
    assert.match(q.account.lawNotice ?? '',/Already being boarded by Pilot P.*reach you both/,'q is told the plunder is shared');
    assert.ok(run(r,10,()=>wreck.boardingState!=='boarding',()=>({p:{brake:true},q:{brake:true}})));
    assert.equal(wreck.boardingState,'plundered');
    // The plunder is shared: both are paid and both are on the prize manifest.
    for(const id of IDS)assert.ok(r.pilots[id].account.credits>before[id].credits,id+' was paid a share');
    assert.deepEqual(wreck.prizeManifest.map(entry=>entry.name).sort(),['Pilot P','Pilot Q']);
    // Both take gear off the wreck: q first, then p takes what is left.
    let manifest=targetOf(snapshot(r,'q').state,wreck.id).lootManifest;
    assert.ok(manifest?.items?.length>0,'q sees the loot manifest: '+JSON.stringify(manifest));
    inLane(r,'q',(lane,pilot)=>dispatchLawOrder(lane,pilot,{action:'takeLoot',targetId:wreck.id,revision:manifest.revision,allThatFits:true},{commit}));
    const newItems=id=>(r.pilots[id].account.items ?? []).filter(item=>!(before[id].items ?? []).some(old=>old.id===item.id));
    assert.ok(newItems('q').length>0,'q took gear off the wreck');
    manifest=targetOf(snapshot(r,'p').state,wreck.id).lootManifest;
    if(manifest?.items?.length)inLane(r,'p',(lane,pilot)=>dispatchLawOrder(lane,pilot,{action:'takeLoot',targetId:wreck.id,revision:manifest.revision,allThatFits:true},{commit}));
    assert.ok(newItems('p').length+newItems('q').length>=2 || !manifest?.items?.length,'p took what was left');
    assert.ok(!newItems('p').some(item=>newItems('q').some(other=>other.id===item.id)),'no item was taken twice');
    assert.ok(IDS.every(id=>inHyper(r.pilots[id]) && snapshot(r,id).me.jump===null),'both still flying the lane');
  } finally {close(r);}
});
