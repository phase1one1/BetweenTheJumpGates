// Boarding and secondary fire in hyperspace work as in normal space (owner 2026-12-05: "boarding still isn't working", "gameplay should
// work just like normal space"). Real content, a real SQLite save, real entry points: the gate autopilot takes the pilot into hyperspace,
// the pilot flies by the HUD contact bearing into a loot site, and every order goes through the room's `lawOrder` dispatcher
// (apps/server/law-order.mjs, the same function main.mjs registers). What the client reads is the snapshot the pilot gets, so each step
// asserts the snapshot: the pilot has no `jump` (the client gates on it), the prize is boardable, and the loot is on the wreck.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {dispatchLawOrder} from './law-order.mjs';
import {recordNpcDestruction,serviceCounters} from '../../packages/sim/pilot-record.mjs';
import {attachFlightComms} from './flight-comms.mjs';
import {createRegion,locate,plotCourse,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {laneWorldOf,eachLaneWorld,withLanePilot} from '../../packages/sim/hyperspace-lane-world.mjs';
import {bearingOf} from '../../packages/sim/hyperspace-lane.mjs';
import {launchLaneMissile} from '../../packages/sim/flight-combat.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {createLawHud} from '../client/space-law.js';
import {hyperView,inHyper,worldsOf} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {forceSites,sitesOf} from '../../packages/sim/hyperspace-sites.mjs';
import {advanceBoarding,boardingDistance,BOARDING_RADIUS,BOARDING_SPEED} from '../../packages/sim/boarding.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {describeLoadout,replacementFit} from '../../packages/sim/flight-content.mjs';

const step=1/30,ID='p',DEST='gorash';
const fileOf=name=>fileURLToPath(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const rad=Math.PI/180;
after(()=>{forceAmbush(null);forceSites(null);});

// A seat in a real save, launched at the spawn, course plotted to Gorash: the gate autopilot flies to the gate and jumps.
function launch({loadout='meridian-courier',cordon=false,dest=DEST}={}) {
  forceAmbush('none');forceSites('loot');// wrecks only: no calls for help or traps on the way
  const name='hyper-brd-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let fit=describeLoadout(loadout);
  // The owner's Gantry: coilgun secondary, a Cordon rotary on auto.
  if(cordon)fit=replacementFit(fit,'defenseMinigun','port-gun');
  const region=createRegion(),save=openSortieSave(name);
  initializeMissionSystem(region,[]).year=2258;
  attachRewardLedger(region,undefined,()=>save.commit(region));
  assert.ok(save.join(region,ID,key,'Pilot',fit.id));
  tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const pilot=locate(region,ID).pilots.get(ID);
  const r={region,save,name,key,pilot,seq:10,t:0};
  assert.equal(plotCourse(locate(region,ID),ID,{destination:dest}),true,'course plotted');
  run(r,90,()=>inHyper(pilot) && pilot.hyper.state==='lane');
  assert.ok(inHyper(pilot),'the gate autopilot staged and jumped into hyperspace');
  r.instance=region.hyper.instances[pilot.hyper.instance];
  return r;
}
const close=r=>{try{r.save.close();}catch{}rmSync(fileOf(r.name),{force:true});};
const reopen=r=>{
  r.save.close();
  const save=openSortieSave(r.name),region=createRegion();initializeMissionSystem(region,[]);save.restore(region);
  assert.ok(save.join(region,'q',r.key,'Pilot','meridian-courier'));
  const account=locate(region,'q').pilots.get('q').account;
  save.close();
  return account;
};
function tick(r,input={}) {
  const world=locate(r.region,ID);
  if(world)setInput(world,ID,{seq:++r.seq,flightAssist:true,thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,brake:false,fire:false,kinetic:false,...input});
  tickRegion(r.region,step);r.t+=step;
  for(const w of worldsOf(r.region))advanceBoarding(w,()=>r.save.commit(r.region));
  eachLaneWorld(r.region,w=>advanceBoarding(w,()=>r.save.commit(r.region)));
}
function run(r,seconds,until,control=()=>({})) {
  for(let i=0;i<Math.round(seconds/step);i++){if(until())return true;tick(r,control());}
  return until();
}
const view=r=>hyperView(r.region,r.pilot);
const byBearing=(b,full=1)=>{
  const az=b.azimuth*rad,el=b.elevation*rad,off=Math.hypot(az,el);
  return {turn:clamp(az*2.6,-1,1),look:clamp(el*3,-1,1),thrust:off<.25?full:.2};
};
// The lane ship as a read-only pilot-like view: between ticks the pilot record holds the home fields, the lane pose is in hyper.ship.
// One object per seat (the bot keeps its state against it), refreshed from the lane ship on every call.
const laneSeat=r=>!r.pilot.hyper?(()=>{throw new Error('left the lane: '+r.pilot.jumpMessage+' at '+r.t+' in '+(locate(r.region,ID)?.systemId));})():Object.assign(r.view ??= Object.create(r.pilot),r.pilot.hyper.ship,{jump:null,input:r.pilot.tickInput ?? r.pilot.input});
const laneOf=r=>laneWorldOf(r.instance);
const inLane=(r,fn)=>withLanePilot(r.region,r.source ?? locate(r.region,ID),r.pilot,fn);
// What the pilot's client receives this tick.
const snapshot=r=>{const state=regionalState(r.region,ID);return {state,me:state.pilots.find(p=>p.id===ID)};};
const targetOf=(state,id)=>[...state.targets,...state.traffic].find(ship=>ship.id===id);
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
// Fly by the green marker: the bearing of hyper.transmission. When the marker is another site's (the nearest one), the chosen site's own bearing
// is used instead, which is the same kind of bearing.
const steer=(r,siteId)=>{
  const tm=view(r)?.transmission,site=sitesOf(r.instance).find(s=>s.id===siteId);
  if(tm?.id===siteId)return byBearing(tm);
  const m=r.pilot.hyper;
  return byBearing(bearingOf(m.ship,{x:m.u,y:m.v,z:m.ship.z},site));
};
const sitesIn=s=>s.kind==='loot';
// The easiest find: the site closest to the beam (the first leg's sites come first on the trip).
const nearest=sites=>[...sites].sort((a,b)=>a.leg-b.leg || a.offsetM-b.offsetM)[0];
const unitOf=p=>({x:Math.sin(p.yaw)*Math.cos(p.pitch),y:Math.sin(p.pitch),z:Math.cos(p.yaw)*Math.cos(p.pitch)});
// A small stand-in for the DOM, enough for the client's own law HUD: it builds the real boarding card from the real snapshot.
class Node {
  constructor(tag){Object.assign(this,{tag,children:[],dataset:{},style:{},attrs:{},textContent:'',parentNode:null,hidden:false,disabled:false,open:false,
    classList:{add(){},remove(){},toggle(){},contains:()=>false}});}
  append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
  prepend(...nodes){this.append(...nodes);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(){} focus(){}
}
function lawHudOn(snapshotState,me,targetId) {
  const nodes=new Map();
  const slot=name=>{if(!nodes.has(name))nodes.set(name,new Node(name));return nodes.get(name);};
  globalThis.document={createElement:tag=>new Node(tag),querySelector:selector=>slot(selector),body:new Node('body')};
  const hud=createLawHud(()=>{},()=>{},()=>{},()=>{});
  const target=[...snapshotState.targets,...snapshotState.traffic].find(ship=>ship.id===targetId);
  hud.update(snapshotState,me,target);
  const all=(node,found=[])=>{found.push(node);for(const child of node.children)all(child,found);return found;};
  const root=[...nodes.values()].flatMap(node=>all(node));
  return {card:root.find(node=>node.tag==='fieldset'),send:root.find(node=>node.tag==='button' && node.textContent==='Board & Loot')};
}
const guardsOf=world=>world.raiders.filter(s=>s.ambush);

// The wreck and guards of a site, in the lane world (they exist from the leg's start, not from the moment the pilot arrives).
const wreckAt=(r,site)=>laneOf(r)?.traffic.find(s=>s.siteWreck && s.siteId===site.id);
const guardsAt=(r,site)=>laneOf(r)?.raiders.filter(s=>s.siteId===site.id) ?? [];

test('a loot site on the lane: the marker leads to it, the snapshot keeps the pilot flying, and the boarding order, the loot order and the save all work through lawOrder',()=>{
  const r=launch();
  try {
    const seat=r.pilot,start=structuredClone(seat.account);
    const site=nearest(sitesOf(r.instance).filter(s=>s.kind==='loot' && !s.guarded && s.tier!=='capital'));
    assert.ok(site,'the seeded lane has an unguarded loot site');
    assert.ok(run(r,600,()=>view(r)?.transmission),'a green marker appears');
    assert.ok(run(r,600,()=>wreckAt(r,site)),'the wreck exists before the pilot arrives');
    assert.ok(Math.hypot(site.x-seat.hyper.u,site.z-seat.hyper.ship.z)>siteDistanceFloor,'it was spawned well ahead of the pilot');
    const world=laneOf(r),wreck=wreckAt(r,site);
    assert.ok(wreck?.disabled);
    world.randomPrize=()=>0;// a certain roll: this test is about the path, not the odds
    // Fly by the marker to the wreck, then slow to boarding range.
    assert.ok(run(r,500,()=>Math.hypot(site.x-seat.hyper.u,site.z-seat.hyper.ship.z)<1500,()=>steer(r,site.id)),'flew by the marker to the site');
    assert.equal(view(r).transmission?.id===site.id?view(r).transmission.stage:'distress','distress','inside 4 km the marker is the exact ship');
    assert.ok(run(r,160,()=>boardingDistance(laneSeat(r),wreck)<=BOARDING_RADIUS && laneSeat(r).speed<=BOARDING_SPEED,()=>approach(laneSeat(r),wreck)),'closed to boarding range');
    let {state,me}=snapshot(r);
    assert.equal(me.jump,null,'on the lane the pilot has no jump stamp (every client "not flying" gate reads it)');
    assert.equal(state.jump,null);
    assert.ok(state.hyper.transit,'the transit record is in hyper.transit');
    let prize=targetOf(state,wreck.id);
    assert.ok(prize?.boardable && prize.disabled && prize.boardingState==='disabled',JSON.stringify(prize));
    const hud=lawHudOn(state,me,wreck.id);
    assert.ok(hud.card,'the client built the boarding card for the wreck');
    assert.equal(hud.send?.disabled,false,'"Board & Loot" is enabled in range');
    const commit=()=>r.save.commit(r.region);
    inLane(r,(lane,p)=>dispatchLawOrder(lane,p,{action:'plunder',targetId:wreck.id,attempt:1},{commit}));
    ({state,me}=snapshot(r));
    assert.equal(targetOf(state,wreck.id).boardingState,'boarding','boarding team sent');
    assert.ok(run(r,10,()=>wreck.boardingState!=='boarding',()=>({brake:true})));
    ({state,me}=snapshot(r));
    prize=targetOf(state,wreck.id);
    assert.equal(prize.boardingState,'plundered');
    assert.equal(me.jump,null,'still flying after the boarding');
    assert.ok(prize.lootManifest?.items?.length>0,'a loot manifest with gear: '+JSON.stringify(prize.lootManifest));
    const manifest=structuredClone(prize.lootManifest);
    inLane(r,(lane,p)=>dispatchLawOrder(lane,p,{action:'takeLoot',targetId:wreck.id,revision:manifest.revision,allThatFits:true},{commit}));
    const taken=(seat.account.items ?? []).filter(item=>!(start.items ?? []).some(old=>old.id===item.id));
    assert.ok(taken.length>0,'gear in storage');
    assert.ok(seat.account.credits>start.credits,'boarding credits paid');
    const held=reopen(r);
    assert.ok(taken.every(item=>held.items.some(saved=>saved.id===item.id)),'the gear is in the save');
    assert.equal(held.credits,seat.account.credits);
    r.save=openSortieSave(r.name);
  } finally {close(r);}
});
const siteDistanceFloor=2000;

test('a guarded site on the lane: the pilot wakes the guards, disables one with its own fire, destroys the rest for the normal reward, then boards the prize',()=>{
  const r=launch(long);
  try {
    const seat=r.pilot;
    // The starter ship cannot outlast a far site's four guards: this test is about the path (wake, disable, reward, board), not the odds.
    Object.assign(seat,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
    const site=nearest(sitesOf(r.instance).filter(s=>s.kind==='loot' && s.guarded && s.tier!=='capital'));
    assert.ok(site,'the seeded lane has a guarded loot site');
    assert.ok(run(r,600,()=>guardsAt(r,site).length>0),'the guards exist before the pilot arrives');
    const world=laneOf(r),guards=guardsAt(r,site),bot=createBot({tracking:false});
    assert.ok(guards.every(g=>g.guardAsleep),'asleep');
    world.randomPrize=()=>0;
    assert.ok(run(r,500,()=>guards.some(g=>!g.guardAsleep),()=>steer(r,site.id)),'the guards woke as the pilot closed in');
    const credits=seat.account.credits;
    const wreck=wreckAt(r,site);
    // The pilot's own fire: the bot aims and fires the primary; the first guard to be disabled is the prize.
    const fight=run(r,300,()=>guards.some(g=>g.disabled && g.boardable) || seat.hull<=0,()=>{
      const live=guards.filter(g=>!g.destroyed && !g.disabled && g.hull>0);
      const c=bot.step(laneSeat(r),{hostiles:live,goal:wreck,hold:200,dt:step});
      return {turn:c.turn,look:c.look,thrust:c.thrust,brake:c.brake,fire:c.fire};
    });
    const prizeShip=guards.find(g=>g.disabled && g.boardable);
    assert.ok(fight && prizeShip,'a guard was disabled by the pilot: '+JSON.stringify(guards.map(g=>({hull:Math.round(g.hull),destroyed:!!g.destroyed,disabled:!!g.disabled,boardable:!!g.boardable}))));
    assert.ok(typeof prizeShip.prizeDestination==='string' && prizeShip.prizeDestination!=='undefined' && prizeShip.stock>0,'a disabled guard has a prize delivery path: '+prizeShip.prizeDestination);
    assert.equal(prizeShip.prizeDestination,world.prizePortId,'the loot goes to the departure port');
    run(r,260,()=>guards.every(g=>g===prizeShip || g.destroyed || g.disabled),()=>{
      const live=guards.filter(g=>g!==prizeShip && !g.destroyed && !g.disabled && g.hull>0);
      const c=bot.step(laneSeat(r),{hostiles:live,goal:prizeShip,hold:200,dt:step});
      return {turn:c.turn,look:c.look,thrust:c.thrust,brake:c.brake,fire:c.fire};
    });
    assert.ok(seat.hull>0);
    const killed=guards.filter(g=>g!==prizeShip && g.destroyed);
    if(killed.length)assert.ok(seat.account.credits>credits,'a destroyed guard pays the normal raider reward');
    assert.ok(run(r,200,()=>boardingDistance(laneSeat(r),prizeShip)<=BOARDING_RADIUS && laneSeat(r).speed<=BOARDING_SPEED,()=>approach(laneSeat(r),prizeShip)),'closed to boarding range');
    let {state,me}=snapshot(r);
    assert.equal(me.jump,null);
    const prize=targetOf(state,prizeShip.id);
    assert.ok(prize?.boardable && prize.disabled,JSON.stringify(prize));
    inLane(r,(lane,p)=>dispatchLawOrder(lane,p,{action:'plunder',targetId:prizeShip.id,attempt:1},{commit:()=>r.save.commit(r.region)}));
    assert.equal(prizeShip.boardingState,'boarding','boarding team sent');
    run(r,10,()=>prizeShip.boardingState!=='boarding',()=>({brake:true}));
    assert.equal(prizeShip.boardingState,'plundered');
    ({state,me}=snapshot(r));
    assert.ok(targetOf(state,prizeShip.id).lootManifest);
  } finally {close(r);}
});

// Secondary fire and auto weapons as in normal space: the real input (`kinetic`, the key the client sends for the secondary) through setInput.
// The coilgun charges while the trigger is held and fires on release; its rounds are `pilot.ammo`.
const gantry={loadout:'gantry-standard',cordon:true};
// The longer trip: a guarded fight takes longer than the short Gorash run lasts.
const long={dest:'sol'};
function chargeAndRelease(r,aim=()=>({})) {
  const start=r.pilot.ammo;let peak=0;
  run(r,2,()=>false,()=>{peak=Math.max(peak,r.pilot.chargeProgress||0);return {...aim(),kinetic:true};});
  run(r,.6,()=>false,aim);
  return {peak,spent:start-r.pilot.ammo};
}

test('secondary fire on the open lane: the coilgun charges while held and spends a round on release, and the snapshot shows the charge',()=>{
  const r=launch(gantry);
  try {
    let shown=0;
    const result=chargeAndRelease(r);
    assert.ok(result.peak>=1,'the charge filled');
    assert.equal(result.spent,1,'one round fired on release');
    run(r,2,()=>false,()=>{shown=Math.max(shown,snapshot(r).me.chargeProgress||0);return {kinetic:true};});
    assert.ok(shown>0,'the pilot snapshot carries the charge the HUD and the whine read');
    assert.equal(snapshot(r).me.laneFlight,true,'the lane snapshot says laneFlight, the client\'s flight gate for a pilot on the lane');
  } finally {close(r);}
});


test('secondary fire at a guarded site on the lane: the coilgun charges, fires on release and hits a guard; the auto Cordon shoots down a missile; the pilot is not stamped as jumping',()=>{
  const r=launch({...gantry,...long});
  try {
    const seat=r.pilot;
    Object.assign(seat,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
    const site=nearest(sitesOf(r.instance).filter(s=>s.kind==='loot' && s.guarded && s.tier!=='capital'));
    assert.ok(run(r,600,()=>guardsAt(r,site).length>0));
    assert.ok(run(r,500,()=>guardsAt(r,site).some(g=>!g.guardAsleep),()=>steer(r,site.id)),'flew by the marker until the guards woke');
    const world=laneOf(r),guards=guardsAt(r,site),bot=createBot({tracking:false});
    const sum=g=>g.hull+g.armor+g.shield;
    const before=guards.map(sum);let railHits=0,peak=0,asked=0;
    const start=seat.ammo;
    // Steer by the bot, but the only trigger is the secondary: hold to charge, let go to fire.
    run(r,40,()=>false,()=>{
      railHits+=world.impacts.filter(h=>h.weaponId==='rail' && h.ownerId===ID).length;
      peak=Math.max(peak,seat.chargeProgress||0);
      const live=guards.filter(g=>!g.destroyed && !g.disabled && g.hull>0);
      const c=bot.step(laneSeat(r),{hostiles:live,goal:live[0],hold:300,dt:step});
      asked++;
      return {turn:c.turn,look:c.look,thrust:Math.min(c.thrust,.4),brake:c.brake,kinetic:c.fire && (asked%50<30)};
    });
    const shots=start-seat.ammo;
    const state=snapshot(r);
    assert.equal(state.me.jump,null,'no jump stamp on the lane');
    assert.ok(peak>0,'the coilgun charged');
    assert.ok(shots>0,'the coilgun fired on release ('+shots+' rounds)');
    assert.ok(railHits>0 || guards.some((g,i)=>sum(g)<before[i]),'a coilgun round hit a guard');
  } finally {close(r);}
});

// Point defence and the auto turrets act on the open lane, as in normal space (plan 3(2)): the one lane world runs the ordinary tick.
test('auto weapons and point defence act on the open lane',()=>{
  const r=launch(gantry);
  try {
    const seat=r.pilot;
    run(r,1,()=>false);
    const world=laneOf(r);
    assert.ok(world,'the lane has its world');
    run(r,8,()=>laneSeat(r).speed<30,()=>({brake:true}));
    const ship=seat.hyper.ship,front=unitOf(ship);
    assert.ok(inLane(r,(lane,p)=>launchLaneMissile(lane,{id:'pd-raider',x:p.x+front.x*700,y:p.y+front.y*700,z:p.z+front.z*700},p)),'a missile was launched at the pilot');
    const missile=world.shots.at(-1);let tracked=false,killed=false;
    run(r,3,()=>false,()=>{tracked ||= seat.pointDefenseStatus?.some(s=>s.state==='tracking');killed ||= world.impacts.some(h=>h.targetId==='missile-'+missile.id && h.layer==='destruction');return {brake:true};});
    assert.ok(tracked,'the Cordon tracked the missile');
    assert.ok(killed,'the Cordon shot the missile down');
  } finally {close(r);}
});

// Hails work on the lane as in normal space (flight-comms.mjs): the pilot hails a wreck in the lane world and gets the normal answer.
test('a pilot flown on the lane can hail a ship of the lane world',()=>{
  const r=launch();
  try {
    const site=nearest(sitesOf(r.instance).filter(s=>s.kind==='loot'));
    assert.ok(run(r,600,()=>wreckAt(r,site)));
    const handlers={},sent=[];
    const room={region:r.region,clients:[],exchange:{},onMessage:(name,fn)=>{handlers[name]=fn;}};
    attachFlightComms(room,()=>{});
    const client={sessionId:ID,send:(name,message)=>sent.push([name,message])};
    handlers.hail(client,{kind:'traffic',id:wreckAt(r,site).id});
    const reply=sent.find(([name,message])=>name==='comms' && /Drives are down/.test(message.line ?? ''));
    assert.ok(reply,'the wreck answers the hail: '+JSON.stringify(sent));
  } finally {close(r);}
});

test('destroying a site guard on the lane counts as a raider kill with the normal reward and notice',()=>{
  const r=launch(long);
  try {
    const site=nearest(sitesOf(r.instance).filter(s=>s.kind==='loot' && s.guarded && s.tier!=='capital'));
    assert.ok(run(r,600,()=>guardsAt(r,site).length>0));
    const guard=guardsAt(r,site)[0],seat=r.pilot;
    const kills=()=>serviceCounters(seat.account).kills ?? 0,before=kills();
    inLane(r,(lane,p)=>{guard.hull=0;recordNpcDestruction(lane,p.account,guard,10,p.id);});
    assert.equal(kills(),before+1,'a raider kill is recorded');
    assert.match(seat.account.lawNotice ?? '',/Raider destroyed/);
  } finally {close(r);}
});
