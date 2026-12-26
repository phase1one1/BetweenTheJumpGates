// Fleets, formations and faction wars (docs/plans/fleets-formations-plan.md): every check in the plan's Checks section.
import {gateLocal} from './gate-frame.mjs';
import assert from 'node:assert/strict';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';
import {placeAtClashContact} from './fixtures/route-clash-contact.mjs';
import {test} from 'node:test';
import belligerents from '../../content/systems/belligerents.json' with {type:'json'};
import rules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {reactToAttack} from './flight-traffic.mjs';
import {activeFleetContacts,fleetFits,npcShipCount,rollFleetContract,slotFor,shipBudgetFor} from './faction-fleet.mjs';
import {systemNames,systemProfiles} from './galaxy-sortie.mjs';
import {activeBelligerents,clashPairs,opposingFactions,stampWorldWar,warLevelOf} from './faction-war.mjs';
import {chooseShape,classSpacing,formationShapes,formationSlots,hullClass,hullHalfWidth,hullRadius,clearanceFactor,cruiseWanderCap,cruiseMotionProfile,cruiseMotion,slotClearance} from './formations.mjs';
import {reformDelaySeconds,stepStance} from './fleet-stance.mjs';
import {isCapitalHull,resolveAbstractClash,retreat,retreatAim,retreatClearance} from './fleet-ops.mjs';
import {campaignYear} from './campaign-era.mjs';
import {routeFleetHeadroom} from './route-battle-fleet.mjs';
import {seedSimRandom} from './sim-random.mjs';

const alive=craft=>!craft.destroyed && !craft.disabled && craft.hull>0;
const standing=world=>world.fleetWaves.filter(wave=>wave.standing && wave.clashId===undefined);
const flyingPilot=(world,id='watcher',at={x:0,y:0,z:0})=>{
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,at,{docked:false,portId:undefined});
  return pilot;
};
const warWorld=(systemId,year,flags={})=>{
  const world=createWorld(systemId);
  stampWorldWar(world,year,flags,false);
  return world;
};

test('occupation replaces Narn station patrols and preserves civilian fleet traffic across phase changes',()=>{
  const world=warWorld('narn',2259);
  tick(world,.1);
  assert.ok(standing(world).some(w=>w.faction==='narn'));
  const civilian=world.fleetWaves.find(w=>!w.standing && w.members.some(c=>c.kind==='freighter'));
  stampWorldWar(world,2259,{'canon.narnSurrender':true},false);tick(world,.1);
  assert.ok(standing(world).some(w=>w.occupation && w.faction==='centauri'));
  assert.ok(standing(world).filter(w=>w.faction==='narn').every(w=>w.retired && w.members.every(c=>c.withdrawal)));
  if(civilian)assert.ok(world.fleetWaves.includes(civilian),'civilian wave remains');
  stampWorldWar(world,2261,{'canon.narnSurrender':true},false);tick(world,.1);
  assert.ok(standing(world).some(w=>w.occupation&&!w.retired),'still occupied when 2261 opens');
  stampWorldWar(world,2261,{'canon.narnSurrender':true,'canon.narnFreed':true},false);tick(world,.1);
  assert.ok(standing(world).filter(w=>w.occupation).every(w=>w.retired));
});

test('a watched occupation raid fires real nuclear missiles and withdraws through the gate',()=>{
  const world=warWorld('narn',2260);flyingPilot(world,'watcher',{x:0,y:0,z:0});
  tick(world,.1);world.clash.timer=0;world.watchSeconds=100;
  for(let i=0;i<100 && world.clash.phase!=='live';i++)tick(world,.5);
  assert.equal(world.clash.phase,'live');
  const waves=world.fleetWaves.filter(w=>w.clashId!==undefined);
  const narn=waves.find(w=>w.faction==='narn'),centauri=waves.find(w=>w.faction==='centauri');
  assert.equal(narn.members.length,1);assert.equal(centauri.members.length,3);
  const ship=narn.members[0];let missile=false,transit=false;
  for(let i=0;i<1200 && !ship.departed;i++){
    tick(world,.5);missile ||= world.shots.some(s=>s.ownerId===ship.id && s.weaponId==='heavyGuided');
    transit ||= ship.withdrawal==='transit';
  }
  assert.ok(missile,'raider launched Anvil ammunition');
  assert.ok(transit && ship.departed,'raider flew through gate transit');
});

test('occasional reinforced occupation raids respect capacity and withdraw together',()=>{
  const start=(count,fill=false)=>{
    const world=warWorld('narn',2260);flyingPilot(world,'watcher',{x:0,y:0,z:0});
    tick(world,.1);world.clash.count=count;world.clash.timer=0;world.watchSeconds=100;
    const patrol=world.fleetWaves.find(w=>w.standing);
    for(let i=0;fill && shipBudgetFor(world.systemId,world.warLevel)-npcShipCount(world)>6;i++){
      const craft=structuredClone(patrol.members[0]);craft.id='budget-'+i;craft.x+=5000+i*500;patrol.members.push(craft);
    }
    for(let i=0;i<100 && world.clash.phase!=='live';i++)tick(world,.5);
    return world;
  };
  const world=start(1),wave=world.fleetWaves.find(w=>w.clashId!==undefined && w.faction==='narn');
  assert.ok(wave,'reinforced raid starts in the occupied home system');
  assert.deepEqual(wave.members.map(c=>c.hullId),['dagkar','gquan','frazi','frazi']);
  assert.ok(ratio(wave)>=1,'reinforcements have safe initial hull spacing');
  assert.ok(wave.members[1].fighterComplementLaunched,'deployed escorts consume the capital complement');
  const initial=wave.members.map(c=>({x:c.x,y:c.y,z:c.z}));
  let missile=false,coverFire=false,escortsMoved=false,allBreakingOff=false,anvilBlast=false;
  const firingEscorts=new Set(),withdrawing=new Set();
  for(let i=0;i<1200 && wave.members.some(c=>alive(c));i++){
    tick(world,i<160?.05:.5);
    missile ||= world.shots.some(s=>s.ownerId===wave.members[0].id && s.weaponId==='heavyGuided');
    coverFire ||= world.shots.some(s=>wave.members.slice(1).some(c=>c.id===s.ownerId && !c.withdrawal));
    for(const shot of world.shots)if(wave.members.slice(1).some(c=>c.id===shot.ownerId && !c.withdrawal))firingEscorts.add(shot.ownerId);
    for(const impact of world.impacts.filter(p=>p.layer==='blast' && p.weaponId==='heavyGuided')){
      anvilBlast=true;
      for(const craft of wave.members.filter(alive))assert.ok(Math.hypot(craft.x-impact.x,craft.y-impact.y,craft.z-impact.z)>impact.blastRadius,'Narn ships clear the Anvil blast');
    }
    escortsMoved ||= wave.members.slice(1).every((c,j)=>!c.withdrawal && Math.hypot(c.x-initial[j+1].x,c.y-initial[j+1].y,c.z-initial[j+1].z)>50);
    const survivors=wave.members.filter(alive);
    allBreakingOff ||= survivors.length>1 && survivors.every(c=>c.withdrawal);
    if(survivors.length && survivors.every(c=>c.withdrawal))for(const craft of survivors)withdrawing.add(craft.id);
    for(const craft of wave.members.filter(c=>c.withdrawal==='transit'))assert.ok(Math.abs(gateLocal(world.gate,craft).x)<=260,'transit stays inside the gate throat: '+Math.abs(gateLocal(world.gate,craft).x));
  }
  assert.ok(missile,'Dag’Kar launches its Anvil');
  assert.ok(escortsMoved && coverFire,'reinforcements fly and return fire during the attack run');
  assert.equal(firingEscorts.size,3,'capital and both fighters fire before breaking off');
  assert.ok(anvilBlast,'the Anvil detonated in the fixed-step flight');
  assert.ok(allBreakingOff,'the surviving ships break off together');
  // The occupiers may still fire on it as it goes, so not every ship has to make it.
  assert.ok(wave.members.every(c=>c.destroyed),'nobody is left behind');
  assert.ok(wave.members.filter(c=>withdrawing.has(c.id)).some(c=>c.departed),'the wing got away');
  const ordinary=start(2).fleetWaves.find(w=>w.clashId!==undefined && w.faction==='narn');
  assert.deepEqual(ordinary.members.map(c=>c.hullId),['dagkar']);
  const crowded=start(1,true).fleetWaves.find(w=>w.clashId!==undefined && w.faction==='narn');
  assert.ok(crowded);assert.deepEqual(crowded.members.map(c=>c.hullId),['dagkar']);
});
const ratio=(wave)=>{
  let worst=Infinity;
  const live=wave.members.filter(alive);
  for(const [i,a] of live.entries())for(const b of live.slice(i+1)){
    worst=Math.min(worst,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/(1.5*(hullHalfWidth(a.hullId)+hullHalfWidth(b.hullId))));
  }
  return worst;
};

// ---------- 1. formations ----------
test('cruise spacing reserves worst-case movement for every hull pair',()=>{
  for(const navy of Object.values(rules.navies))for(const shape of formationShapes)for(let seed=0;seed<6;seed++){
    const hulls=['capital','cruiser','frigate','fighter','fighter','fighter'].map(role=>{
      const hull=navy[role];return typeof hull==='string'?hull:Object.keys(hull)[0];
    });
    const slots=formationSlots(hulls,shape,seed,null,true);
    for(let i=0;i<hulls.length;i++)for(let j=i+1;j<hulls.length;j++){
      const a=slots[i],b=slots[j],distance=Math.hypot(a.x-b.x,a.y-b.y,a.t-b.t);
      assert.ok(distance+1e-8>=clearanceFactor*(hullRadius(hulls[i])+hullRadius(hulls[j]))+2*cruiseWanderCap);
    }
  }
  for(let seed=0;seed<100;seed++){
    const profile=cruiseMotionProfile(seed);
    assert.deepEqual(profile,cruiseMotionProfile(seed));
    for(let time=0;time<200;time++){
      const p=cruiseMotion(profile,time);
      assert.ok(Math.hypot(p.x,p.y,p.t)<=cruiseWanderCap+1e-8);
      for(const side of [-1,1])assert.ok(side*cruiseMotion(profile,time,0,side).x>=0,'axial screen stays on its gate side');
    }
    assert.notDeepEqual(cruiseMotion(profile,0),cruiseMotion(profile,10));
  }
  const old=formationSlots(['starfury','starfury'],'wedge',7)[1];
  const wider=formationSlots(['starfury','starfury'],'wedge',7,null,true)[1];
  assert.ok(Math.hypot(wider.x,wider.y,wider.t)>=1.4*Math.hypot(old.x,old.y,old.t)-1e-8);
});

test('every shape keeps every pair at least 1.5 x combined half-widths apart, and fighters 150-250 m',()=>{
  const navies=Object.entries(rules.navies);
  const roles=['capital','cruiser','frigate','fighter'];
  let checked=0;
  for(const [faction,navy] of navies)for(const shape of formationShapes)for(let seed=0;seed<6;seed++){
    for(const lead of roles)for(const count of [2,3,4,6]){
      const first=typeof navy[lead]==='string'?navy[lead]:Object.keys(navy[lead])[0];
      const guards=Array.from({length:count-1},(_,i)=>{
        const role=roles[(i+seed)%roles.length],hull=navy[role];
        return typeof hull==='string'?hull:Object.keys(hull)[0];
      });
      const hulls=[first,...guards],slots=formationSlots(hulls,shape,seed);
      assert.equal(slots.length,hulls.length);
      assert.ok(slotClearance(hulls,slots)>=1,[faction,shape,seed,hulls].join(' '));
      checked++;
    }
  }
  assert.ok(checked>800);
  for(let seed=0;seed<400;seed++){
    const spacing=classSpacing('starfury',seed);
    assert.ok(spacing>=150 && spacing<=250,'fighter spacing '+spacing);
  }
  // Two starfuries sit 150-250 m apart: they read as two ships.
  const pair=formationSlots(['starfury','starfury'],'wedge',7)[1];
  assert.ok(Math.hypot(pair.x,pair.t)>=150);
  assert.deepEqual(['starfury','artemis','hyperion','omega','cargo'].map(hullClass),['fighter','frigate','cruiser','capital','freighter']);
  assert.equal(chooseShape(['bulk-freighter','starfury','starfury'],3),'screen');
});

test('wedge, line, echelon and screen are visibly different shapes',()=>{
  const hulls=['hyperion','artemis','artemis','starfury','starfury'];
  const by=Object.fromEntries(formationShapes.map(shape=>[shape,formationSlots(hulls,shape,0)]));
  assert.ok(by.line.every(slot=>Math.abs(slot.t)<1e-6),'line abreast is level');
  assert.ok(by.wedge.slice(1).every(slot=>slot.t<0),'a wedge sweeps back');
  const echelonSide=by.echelon.slice(1).map(slot=>Math.sign(slot.x));
  assert.ok(echelonSide.includes(1) && echelonSide.includes(-1));
  assert.ok(by.screen.slice(1).some(slot=>slot.t>0) && by.screen.slice(1).some(slot=>slot.t<0),'a screen rings its leader');
  assert.notDeepEqual(by.wedge,by.line);
});

test('real waves keep their spacing in cruise and on station patrol, drift included',()=>{
  const region=createRegion();
  let samples=0,worst=Infinity;
  for(let step=0;step<600;step++){
    tickRegion(region,.5);
    if(step%10)continue;
    for(const world of region.values())for(const wave of world.fleetWaves){
      if(wave.members.filter(alive).length<2)continue;
      if(wave.standing){
        if(wave.stance!=='cruise')continue;
      }else{
        // Mid-cruise only: the gate slots are tight on purpose.
        const t=(wave.seconds-12)/(112-12-8);
        if(wave.gatePhase || t<.2 || t>.8 || wave.members.some(c=>c.returningToRoute || c.alertSeconds))continue;
      }
      worst=Math.min(worst,ratio(wave));samples++;
    }
  }
  assert.ok(samples>50,'sampled '+samples);
  assert.ok(worst>=1,'closest pair at '+worst.toFixed(2)+' x the required spacing');
});

// ---------- 2. state machine ----------
test('stance machine: cruise, engaged, reforming, cruise, with the 20 s calm delay',()=>{
  const group={};
  assert.equal(stepStance(group,1,{contact:false}),'cruise');
  assert.equal(stepStance(group,1,{contact:true}),'engaged');
  for(let i=0;i<reformDelaySeconds-1;i++)assert.equal(stepStance(group,1,{contact:false}),'engaged');
  assert.equal(stepStance(group,1,{contact:false}),'reforming');
  assert.equal(stepStance(group,1,{contact:true}),'engaged','a new hostile interrupts the reform');
  for(let i=0;i<reformDelaySeconds;i++)stepStance(group,1,{contact:false});
  assert.equal(group.stance,'reforming');
  assert.equal(stepStance(group,1,{contact:false,formed:false}),'reforming');
  assert.equal(stepStance(group,1,{contact:false,formed:true}),'cruise');
  assert.equal(stepStance({stance:'cruise'},5,{contact:true,suspended:true}),'cruise','no stance change in the gate mouth');
});

test('a patrol under fire fights independently, then re-forms and resumes its loop',()=>{
  const world=warWorld('sol',2258);
  for(let i=0;i<20;i++)tick(world,.5);
  const wave=standing(world)[0],lead=wave.members[0];
  assert.ok(wave.members.length>=2);
  const pilot=flyingPilot(world,'raider',{x:lead.x+300,y:lead.y,z:lead.z+300});
  reactToAttack(world,lead,pilot,1e6);
  const seen=[];
  let fought=false,scattered=false;
  const note=()=>{
    if(seen.at(-1)!==wave.stance)seen.push(wave.stance);
    if(wave.stance==='engaged'){
      fought ||= wave.members.filter(alive).some(craft=>craft.aggressor===pilot.id);
      scattered ||= wave.members.filter(alive).length>0 && wave.members.filter(alive).every(craft=>craft.returningToRoute);
    }
  };
  note();
  for(let i=0;i<40;i++){tick(world,.25);note();}
  assert.ok(fought,'ships fly their own combat AI against the attacker');
  assert.ok(scattered,'every ship has left its slot');
  // The attacker docks: no hostile remains.
  Object.assign(pilot,{docked:true,portId:world.sites.find(site=>site.kind==='port').id});
  for(let i=0;i<4*(reformDelaySeconds+60);i++){tick(world,.25);note();}
  assert.deepEqual(seen,['cruise','engaged','reforming','cruise'],seen.join());
  assert.equal(wave.stance,'cruise');
  assert.ok(wave.members.filter(alive).every(craft=>!craft.returningToRoute),'everyone is back in its slot');
  assert.ok(ratio(wave)>=1);
});

// ---------- 3. belligerents by year ----------
test('the belligerents list: years, flags, citations and neutral Babylon 5',()=>{
  const pairs=(year,flags={},shadow=false)=>activeBelligerents(year,flags,shadow).map(row=>row.id).sort();
  assert.deepEqual(pairs(2258),['centauri-narn-skirmish']);
  assert.deepEqual(pairs(2259),['centauri-narn-war']);
  assert.deepEqual(pairs(2259,{'canon.narnSurrender':true}),['centauri-narn-occupation']);
  assert.deepEqual(pairs(2260),['centauri-narn-occupation']);
  assert.deepEqual(pairs(2261),['centauri-narn-occupation','earth-loyalist-alliance'],'2261 opens with Narn still occupied');
  for(const flag of ['canon.narnFreed','canon.ancientsDeparted'])assert.deepEqual(pairs(2261,{[flag]:true}),['earth-loyalist-alliance'],flag+' ends the occupation');
  assert.deepEqual(pairs(2262),[]);
  assert.deepEqual(pairs(2260,{},true),['centauri-narn-occupation','shadow-hostile']);
  for(const row of belligerents.rows){
    assert.ok(row.cite.length>20 && !row.cite.includes('\n'),row.id+' needs a one-line citation');
    for(const window of row.windows)assert.ok(window.from>=2258 && window.to<=2262 && window.from<=window.to);
  }
});

test('Babylon 5 stays neutral: no clash there, ships hold fire, unless a story mission scripts it',()=>{
  for(const [year,flags] of [[2258,{}],[2259,{}],[2259,{'canon.narnSurrender':true}],[2260,{}],[2261,{}]]){
    const world=warWorld('epsilon',year,flags);
    assert.equal(world.warLevel,0,'the neutral station has no war level');
    assert.deepEqual(clashPairs(world),[]);
    assert.equal(opposingFactions(world,'centauri','narn'),false);
    assert.equal(opposingFactions(world,'earth','rangers'),false);
  }
  const story=warWorld('epsilon',2259);
  story.storyClash=true;
  assert.equal(opposingFactions(story,'centauri','narn'),true);
});

test('hostility follows the year: Centauri and Narn fight from 2259, Earth and the alliance in 2261',()=>{
  const at=(system,year,flags)=>warWorld(system,year,flags);
  assert.equal(opposingFactions(at('narn',2258),'centauri','narn'),false);
  assert.equal(opposingFactions(at('narn',2259),'centauri','narn'),true);
  assert.equal(opposingFactions(at('narn',2260),'narn','centauri'),true);
  assert.equal(opposingFactions(at('narn',2262),'centauri','narn'),false);
  assert.equal(opposingFactions(at('proxima',2260),'earth','rangers'),false);
  assert.equal(opposingFactions(at('proxima',2261),'earth','rangers'),true);
  assert.equal(opposingFactions(at('proxima',2261),'earth','minbari'),false);
});

test('clash theaters need a war level and a home culture of one side',()=>{
  const ids=(system,year,flags)=>clashPairs(warWorld(system,year,flags)).map(pair=>pair.id);
  assert.deepEqual(ids('narn',2259),[],'the Narn homeworld stages no clash in the open war');
  assert.deepEqual(ids('centauri_prime',2259),[],'neither does Centauri Prime');
  assert.deepEqual(ids('gorash',2259),['centauri-narn-war']);
  assert.deepEqual(ids('ragesh',2259),['centauri-narn-war']);
  assert.deepEqual(ids('kar_desh_belt',2259),['centauri-narn-war'],'a border system fights even with no envelope war level');
  assert.deepEqual(ids('narn',2260),['centauri-narn-occupation']);
  assert.deepEqual(ids('proxima',2261),['earth-loyalist-alliance']);
  assert.deepEqual(ids('sol',2259),[],'a quiet system (war level 0) has no clashes');
  assert.deepEqual(ids('proxima',2259),[],'Earth space is not a Centauri-Narn theater');
  for(const system of Object.keys(systemNames))if(system==='epsilon')assert.deepEqual(ids(system,2260),[]);
  assert.equal(warLevelOf('narn',2259),2);
  assert.equal(warLevelOf('markab',2259),0);
});

// ---------- 4. station patrols ----------
test('the patrol census: every faction station keeps a standing patrol with a capital and an escort',()=>{
  const region=createRegion();
  for(let i=0;i<20;i++)tickRegion(region,.5);
  const rows=[];
  for(const [id,world] of region){
    const culture=systemProfiles[id].culture,waves=standing(world).filter(wave=>!wave.occupation);
    const ships=waves.flatMap(wave=>wave.members.filter(alive));
    rows.push([id,culture,ships.length]);
    if(rules.patrols.factionCultures.includes(culture)){
      assert.ok(waves.length>=1,id+' has no patrol');
      for(const wave of waves){
        assert.equal(wave.faction,culture);
        assert.ok(wave.members.some(craft=>isCapitalHull(culture,craft.hullId)),id+' patrol has no capital');
        assert.ok(wave.members.length>=2,id+' patrol has no escort');
      }
    }
    if(rules.patrols.security[id])assert.ok(waves.length===1 && waves[0].members.length>=1,id+' has no security patrol');
    assert.ok(ships.length<=shipBudgetFor(id,0),id+' patrol exceeds the system ship budget');
  }
  assert.ok(rows.filter(row=>row[2]>0).length>=26);
  // Babylon 5: a Starfury security patrol (an Earthforce capital only visits).
  const epsilon=standing(region.get('epsilon'))[0];
  assert.equal(epsilon.faction,'earth');
  assert.ok(epsilon.members.every(craft=>craft.hullId==='starfury'));
  assert.ok(epsilon.visitor.hullId==='omega' && epsilon.visitor.chance>0 && epsilon.visitor.chance<1);
});

test('a destroyed patrol member is replaced from the gate on a timer, within the ship budget',()=>{
  const world=warWorld('narn',2258);
  for(let i=0;i<10;i++)tick(world,.5);
  const wave=standing(world)[0],victim=wave.members[1];
  Object.assign(victim,{destroyed:true,hull:0,armor:0,shield:0});
  tick(world,.5);
  assert.equal(wave.respawn.length,1);
  for(let t=0;t<rules.patrols.respawnSeconds.escort-10;t++)tick(world,1);
  assert.ok(wave.members[1].destroyed,'not before the timer');
  for(let t=0;t<40;t++)tick(world,1);
  const fresh=wave.members[1];
  assert.ok(!fresh.destroyed && fresh.hull===fresh.maxHull && fresh.id!==victim.id,'replaced by a new hull');
  assert.equal(wave.respawn.length,0);
  assert.ok(activeFleetContacts(world).length<=shipBudgetFor('narn',0));
});

test('a lawful ship under attack calls the friendly patrol, but never the other side of a war',()=>{
  const world=warWorld('sol',2258);
  for(let i=0;i<30;i++)tick(world,.5);
  const convoy=world.fleetWaves.find(wave=>!wave.standing && wave.members.some(craft=>fleetFits[craft.hullId].weapon));
  const victim=convoy.members[0],patrol=standing(world)[0];
  const pilot=flyingPilot(world,'brawler',{x:victim.x+400,y:victim.y,z:victim.z});
  convoy.seconds=Math.max(convoy.seconds,30);
  reactToAttack(world,victim,pilot,1e6);
  assert.ok(patrol.members.filter(alive).every(craft=>craft.aggressor===pilot.id),'the patrol answers the call');
  // A pirate wave gets no such help.
  const pirates={id:'pirate-wave',faction:'outlaw',members:[{...victim,id:'pirate-1',kind:'escort'}],seconds:30};
  const other=warWorld('sol',2258);
  for(let i=0;i<5;i++)tick(other,.5);
  other.fleetWaves.push(pirates);
  const hunter=flyingPilot(other,'hunter',{x:0,y:0,z:0});
  reactToAttack(other,pirates.members[0],hunter,1e6);
  assert.ok(standing(other)[0].members.every(craft=>craft.aggressor!==hunter.id),'no patrol for outlaws');
});

// ---------- 5. wave variety ----------
test('every armed wave has at least one escort, and unarmed freighters may still sail alone',()=>{
  let armedWaves=0,lone=0,sizes=new Set(),medium=new Set();
  for(const system of Object.keys(systemNames))for(const faction of ['earth','narn','centauri','minbari']){
    for(let i=0;i<120;i++){
      const {contractId,hulls}=rollFleetContract(system,'variety-'+system+'-'+faction+'-'+i,faction);
      sizes.add(hulls.length);
      if(fleetFits[hulls[0]].weapon){
        armedWaves++;
        assert.ok(hulls.length>=2,[system,faction,contractId,hulls].join(' '));
      }else if(hulls.length===1)lone++;
      for(const hull of hulls.slice(1))if(!['starfury','frazi','sentri','nial'].includes(hull))medium.add(hull);
    }
  }
  assert.ok(armedWaves>1000 && lone>200);
  assert.ok(Math.max(...sizes)>=5,'larger fleets exist');
  assert.ok(['artemis','hyperion','thentus','tloth','maximus','vorchan','torotha','tinashi'].filter(h=>medium.has(h)).length>=6,'medium hulls escort too');
});

test('war fronts field heavier and larger patrols, each from its own navy',()=>{
  const sample=war=>{
    let capitals=0,total=0,size=0;
    for(let i=0;i<600;i++){
      const {contractId,hulls}=rollFleetContract('narn','front-'+i,'narn',undefined,war);
      if(contractId!=='patrol')continue;
      total++;size+=hulls.length;
      if(isCapitalHull('narn',hulls[0]))capitals++;
      assert.ok(hulls.every(hull=>['gquan','tloth','thentus','dagkar','frazi'].includes(hull)),hulls.join());
    }
    return {capitals:capitals/total,size:size/total};
  };
  const quiet=sample(0),front=sample(2);
  assert.ok(front.capitals>quiet.capitals && front.size>quiet.size,JSON.stringify({quiet,front}));
  for(const [faction,navy] of Object.entries(rules.navies)){
    const hulls=Array.from({length:50},(_,i)=>rollFleetContract('sol','navy-'+i,faction).hulls).flat();
    const allowed=new Set(Object.values(navy).flatMap(role=>typeof role==='string'?[role]:Object.keys(role)).concat(['cargo','bulk-freighter','salt-jackal']));
    assert.ok(hulls.every(hull=>allowed.has(hull)),faction);
  }
});

// ---------- 6. clashes ----------
test('an unwatched clash is settled off-screen: a seeded outcome costs ships, no flight sim runs',()=>{
  const world=warWorld('gorash',2259);
  for(let i=0;i<10;i++)tick(world,.5);
  const wave=standing(world).find(w=>w.faction==='narn');
  const before=wave.members.filter(alive).length;
  let abstractLog;
  for(let t=0;t<900 && !abstractLog;t++){
    tick(world,1);
    assert.ok(!world.fleetWaves.some(w=>w.clashId!==undefined),'no clash waves are simulated without a watcher');
    abstractLog=world.clash.log.at(0);
  }
  assert.ok(abstractLog,'a clash was resolved');
  assert.equal(abstractLog.abstract,true);
  assert.deepEqual([abstractLog.a,abstractLog.b].sort(),['centauri','narn']);
  assert.equal(abstractLog.row,'centauri-narn-war');
  assert.ok(wave.members.filter(alive).length<before || standing(world).some(w=>w.faction!==wave.faction && w.members.some(c=>!alive(c) || c.hull<c.maxHull)) || wave.members.some(c=>c.hull<c.maxHull),
    'the outcome adjusted the standing patrols');
  // The same seed gives the same outcome.
  const again=warWorld('narn',2259);
  const clash={count:0,level:2,sides:['centauri','narn'],row:'centauri-narn-war',log:[]};
  again.clash=clash;
  const first=resolveAbstractClash(again,clash);
  const twin=warWorld('narn',2259);twin.clash={...clash,log:[]};
  assert.deepEqual(resolveAbstractClash(twin,twin.clash),first);
});

test('with a pilot in the system the clash is a real fight, visible and away from port and gate',()=>{
  const world=warWorld('gorash',2259);
  const pilot=flyingPilot(world,'watcher',{x:0,y:0,z:1500});
  const docked=flyingPilot(world,'sleeper',{x:0,y:0,z:0});
  const port=world.sites.find(site=>site.kind==='port');
  Object.assign(docked,{docked:true,portId:port.id,x:port.x,y:port.y,z:port.z});
  for(let i=0;i<10;i++)tick(world,.5);
  world.clash.timer=0;
  let live,started=0;
  const proximity=[];
  for(let t=0;t<2400;t++){
    placeAtClashContact(world,pilot);
    tick(world,.25);
    const waves=world.fleetWaves.filter(w=>w.clashId!==undefined);
    if(waves.length && !live){
      live=waves;started=t;
      const center=world.clash.center;
      assert.ok(Math.hypot(center.x-port.x,center.y-port.y,center.z-port.z)>rules.clashes.minSiteDistance+port.radius,'not on top of the docked pilot');
      assert.ok(Math.hypot(center.x-world.gate.x,center.y-world.gate.y,center.z-world.gate.z)>rules.clashes.minSiteDistance);
      assert.deepEqual(waves.map(w=>w.faction).sort(),['centauri','narn']);
      assert.ok(waves.every(w=>w.stance==='engaged' && w.members.length>=2));
    }
    for(const wave of waves)for(const craft of wave.members.filter(alive)){
      if(craft.retreating||craft.withdrawal||craft.kind==='freighter')continue;
      for(const site of world.sites.filter(s=>s.kind==='port'||s.kind==='gate'))
        if(Math.hypot(craft.x-site.x,craft.y-site.y,craft.z-site.z)<=site.radius+70)proximity.push([craft.id,site.id]);
    }
    if(live && !waves.length)break;
  }
  assert.ok(live,'a clash started');
  assert.deepEqual(proximity,[],'no ship fought inside port or gate protection');
  assert.ok(world.clash.log.length>=1 && world.clash.log[0].abstract===false,'it was fought, not resolved off-screen: '+JSON.stringify(world.clash.log));
  assert.ok(world.clash.log[0].winner==='centauri' || world.clash.log[0].winner==='narn');
  assert.ok(docked.docked && docked.hull===docked.maxHull,'the docked pilot never saw it');
  assert.ok(started>0);
});

test('a staged battle never starts while a story mission has ships in the system',()=>{
  const world=warWorld('gorash',2259);
  const pilot=flyingPilot(world,'w',{x:0,y:0,z:1800});
  const fit=fleetFits.frazi;
  const ship={id:'mission-ship',name:'Mission',kind:'raider',hullId:'frazi',x:200,y:0,z:900,yaw:0,pitch:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,missionEntity:true};
  addLocalMissionTraffic(world,world.pilots.get('w'),ship);
  for(let i=0;i<30;i++)tick(world,.5);
  world.clash.timer=0;
  for(let i=0;i<200;i++){tick(world,.5);assert.ok(!world.fleetWaves.some(w=>w.clashId!==undefined),'no clash beside a mission fight');}
  world.traffic=world.traffic.filter(s=>s!==ship);
  world.clash.timer=0;
  for(let i=0;i<200 && !world.fleetWaves.some(w=>w.clashId!==undefined);i++){
    placeAtClashContact(world,pilot);
    tick(world,.5);
  }
  assert.ok(world.fleetWaves.some(w=>w.clashId!==undefined),'it starts once the mission ships are gone');
});

test('a clash fits the system ship budget and war level scales its size',()=>{
  // A major operation brings its own extra capacity (routeFleetHeadroom); everything else stays inside the system's budget.
  for(const [system,year,flags] of [['kar_desh_belt',2259,{}],['ragesh',2259,{}],['gorash',2259,{}],['proxima',2261,{}]])for(const seed of [1,2,3]){
    const world=seedSimRandom(warWorld(system,year,flags),seed);
    flyingPilot(world,'w',{x:0,y:0,z:1800});
    for(let i=0;i<30;i++)tick(world,.5);
    world.clash.timer=0;
    let peak=0,headroom=0;
    for(let t=0;t<800;t++){
      tick(world,.5);
      headroom=Math.max(headroom,routeFleetHeadroom(world));
      peak=Math.max(peak,activeFleetContacts(world).length+world.traffic.length+(world.ambientTraffic?.length ?? 0));
    }
    assert.ok(peak<=shipBudgetFor(system,world.warLevel)+4+headroom,system+' seed '+seed+' peak '+peak+' vs budget '+shipBudgetFor(system,world.warLevel)+' and headroom '+headroom);
    assert.ok(world.clash.log.length>=1 || world.fleetWaves.some(w=>w.clashId!==undefined),system+' staged a clash');
  }
  assert.ok(shipBudgetFor('narn',2)>shipBudgetFor('narn',0));
});

test('a crowded 2259 front admits a clash when capacity opens without evicting any patrol',()=>{
  const world=warWorld('gorash',2259);
  const pilot=flyingPilot(world,'w',{x:0,y:0,z:1800});
  for(let i=0;i<30;i++)tick(world,.5);
  const budget=shipBudgetFor('gorash',world.warLevel),src=standing(world)[0];
  const clones=new Set();
  for(let k=0;npcShipCount(world)<budget+2 && k<12;k++){
    const copy=structuredClone(src);copy.id='extra-'+k;copy.members.forEach((m,i)=>{m.id='extra-'+k+'-'+i;});world.fleetWaves.push(copy);
    clones.add(copy);
  }
  assert.ok(npcShipCount(world)>=budget,'the system starts full ('+npcShipCount(world)+' of '+budget+')');
  const capitals=()=>standing(world).flatMap(w=>w.members).filter(c=>alive(c) && isCapitalHull(c.fleetFaction??'narn',c.hullId)).length;
  world.clash.timer=0;
  for(let i=0;i<30;i++)tick(world,.5);
  assert.ok(!world.fleetWaves.some(w=>w.clashId!==undefined));
  for(const wave of clones)assert.ok(world.fleetWaves.includes(wave),'existing patrols keep their slots');
  world.fleetWaves=world.fleetWaves.filter(wave=>!clones.has(wave));
  const before=capitals();
  world.clash.timer=0;
  for(let i=0;i<200&&world.clash.phase!=='live';i++){
    placeAtClashContact(world,pilot);
    tick(world,.5);
  }
  assert.equal(world.clash.phase,'live','a clash starts when enough slots open');
  assert.ok(npcShipCount(world,{includeIncoming:true})<=budget);
  assert.ok(capitals()>=before,'patrol capitals are not displaced');
  // Babylon 5 stays neutral even then.
  const b5=warWorld('epsilon',2259);
  flyingPilot(b5,'w',{x:0,y:0,z:1800});
  for(let i=0;i<400;i++){tick(b5,.5);b5.clash&&(b5.clash.timer=0);}
  assert.ok(!b5.fleetWaves.some(w=>w.clashId!==undefined),'no clash at Babylon 5');
});

test('a region run in 2259 keeps patrols, clashes and travelling fleets inside every budget',()=>{
  const region=createRegion();
  region.missionGraph={year:2259,flags:{},resolved:[],completed:[]};
  assert.equal(campaignYear(region),2259);
  let worst=0;
  for(let i=0;i<500;i++){
    tickRegion(region,1);
    if(i%5)continue;
    for(const [id,world] of region){
      const live=activeFleetContacts(world).length;
      // Initial seeding overlaps visit windows slightly; two ships of slack, as before the change.
      assert.ok(live<=shipBudgetFor(id,world.warLevel)+2,id+' holds '+live+' fleet ships, budget '+shipBudgetFor(id,world.warLevel));
      worst=Math.max(worst,live/shipBudgetFor(id,world.warLevel));
    }
  }
  assert.ok(worst>0);
  // After the surrender the occupation patrol appears on the Narn homeworld.
  region.missionGraph={year:2260,flags:{'canon.narnSurrender':true},resolved:[],completed:[]};
  for(let i=0;i<5;i++)tickRegion(region,1);
  const occupation=region.get('narn').fleetWaves.find(wave=>wave.occupation);
  assert.ok(occupation && occupation.faction==='centauri' && occupation.members.some(craft=>isCapitalHull('centauri',craft.hullId)));
});

test('mission spawns use the general formation spacing',()=>{
  const slots=formationSlots(['frazi','frazi','frazi'],'wedge',0);
  assert.ok(Math.hypot(slots[1].x,slots[1].t)>=150);
  assert.ok(Math.hypot(slots[1].x-slots[2].x,slots[1].t-slots[2].t)>=150);
});

test('a retreating ship detours round a port in its way and still reaches the gate',()=>{
  const world=warWorld('gorash',2259);
  const port=world.sites.find(site=>site.kind==='port');
  const gate={x:world.gate.x,y:world.gate.y,z:world.gate.z-340};
  // Start on the far side of the port from the gate, so the straight line to the gate runs through it.
  const dx=port.x-gate.x,dy=port.y-gate.y,dz=port.z-gate.z,len=Math.hypot(dx,dy,dz);
  const craft={id:'t',hullId:'frazi',faction:'narn',x:port.x+dx/len*1500,y:port.y+dy/len*1500,z:port.z+dz/len*1500,vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0,hull:100,maxHull:100,retreating:true};
  const followRoute=(c,pose,dt,speed)=>{
    const ex=pose.x-c.x,ey=pose.y-c.y,ez=pose.z-c.z,d=Math.hypot(ex,ey,ez),step=Math.min(speed*dt,d);
    if(d<=Math.max(speed*dt,4)){c.returningToRoute=false;Object.assign(c,pose);return;}
    c.x+=ex/d*step;c.y+=ey/d*step;c.z+=ez/d*step;
  };
  assert.ok(retreatAim(world,craft,gate)!==gate,'the straight leg crosses the port, so it is re-aimed');
  let closest=Infinity,left=false;
  for(let t=0;t<4000 && !left;t++){
    left=retreat(world,craft,.25,followRoute);
    closest=Math.min(closest,Math.hypot(craft.x-port.x,craft.y-port.y,craft.z-port.z));
  }
  assert.ok(left,'it reached the gate');
  assert.ok(closest>port.radius+retreatClearance*.8,'it kept clear of the port: '+closest);
});
