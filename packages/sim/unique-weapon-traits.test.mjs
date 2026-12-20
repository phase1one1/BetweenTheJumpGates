import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {createDrone,launchLaneMissile} from './flight-combat.mjs';
import {describeLoadout,replacementFit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {affixContract,signatureLine,signatureOf} from './item-affixes.mjs';
import {signatureFxTable} from './signature-fx.mjs';
import {beforeHit,deflect,traitNames,traitTuning,weaponTraitIds} from './unique-weapon-traits.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

const DT=1/30;
let seq=0;
// Point-defense ship fire (owner, 2026-11-27): primary held AND a ship selected. The primary guns are put on a long cooldown so only the turret hits.
const shipFire={fire:true,pdTarget:'targets:t'};
const quiet=(pilot,fit)=>{const loadout=resolvePilotLoadout(pilot)??fit;for(const gun of loadout.weaponGroups.primary)mountControl(pilot,loadout,gun).cooldown=999;};
const hulls={primary:['kestrel-interceptor','keel'],rack:['kestrel-interceptor','rack'],secondary:['nial-retrofit','ventral-gun']};

// A pilot at a clear spot of Epsilon facing +z with one weapon Unique fitted, and optional drones ahead of it.
function rig(outfit,{slot='primary',drones=[],secondaryId}={}){
  const [hull,mount]=hulls[slot],fit=replacementFit(describeLoadout(hull),outfit,mount);
  const world=createWorld('epsilon');
  addPilot(world,'one','One',fit.id);
  const pilot=world.pilots.get('one');
  Object.assign(pilot,{x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,capacitor:100,shield:pilot.maxShield});
  world.targets=drones.map(([id,dx,dy,dz,hp=100000,shield=1e6])=>Object.assign(createDrone(id,id,4500+dx,dy,4500+dz,hp,12),{shield,maxShield:shield,armor:0,maxArmor:0}));
  if(secondaryId)pilot.secondaryChoice={[fit.id]:secondaryId};
  return {world,pilot,fit};
}
function step(world,pilot,input={},ticks=1,each){
  for(let i=0;i<ticks;i++){
    pilot.capacitor=Math.max(pilot.capacitor,60);
    setInput(world,pilot.id,{seq:++seq,...input});
    tick(world,DT);
    for(const event of world.traitEvents??[])(world.seenTypes??=new Set()).add(event.type);
    each?.(i);
  }
}
const newShots=(world,seen)=>{const fresh=world.shots.filter(shot=>!seen.has(shot.id));for(const shot of fresh)seen.add(shot.id);return fresh;};
const shieldOf=world=>world.targets.map(t=>t.shield);

test('every weapon Unique has a trait, a fire look and a profile that carries both',()=>{
  const entries=Object.entries(signatureFxTable).filter(([key])=>!['version','note'].includes(key));
  assert.equal(entries.length,17);
  for(const [base,entry] of entries){
    assert.ok(weaponTraitIds.includes(entry.trait),base+' trait');
    assert.ok(traitNames[entry.trait]&&entry.fx.color&&entry.fx.coreColor&&entry.fx.sound?.pitch>0,base+' fx');
    const profile=weapons[base+'_uWeapon'];
    assert.equal(profile.signatureTrait,entry.trait,base);
    assert.equal(profile.color,entry.fx.color);
    assert.equal(profile.signatureFx.coreColor,entry.fx.coreColor);
    assert.equal(weapons[base+'Weapon']?.signatureTrait??weapons[describeLoadout&&base]?.signatureTrait,undefined,'the regular weapon has no trait');
    // The card says what the trait does and no longer says it is coming.
    const signature=signatureOf(base);
    assert.equal(signature.implemented,true,base);
    assert.ok(!signatureLine(signature).includes('arrives soon'),base);
  }
  assert.ok(affixContract.signatures.laserHead.implemented);
});

test('Midnight at Proxima fires deep blue pulses with a white core, Red Mass Driver a crimson contrail',()=>{
  assert.equal(weapons.laserHead_uWeapon.color,'#2f5bff');
  assert.equal(weapons.laserHead_uWeapon.signatureFx.coreColor,'#ffffff');
  assert.notEqual(weapons.laserHeadWeapon?.color??weapons.lumen.color,weapons.laserHead_uWeapon.color);
  assert.ok(weapons.railgun_uWeapon.signatureFx.trail.color[0]>.9&&weapons.railgun_uWeapon.signatureFx.trail.color[2]<.3);
  assert.equal(weapons.railgun_uWeapon.speed,9900);
});

test('Cold lens: each hit on the same target within a second adds 5 % damage, up to 25 %, and a second without a hit resets it',()=>{
  const {world,pilot}=rig('laserHead_u',{drones:[['t',0,0,400],['u',0,0,900]]});
  const target=world.targets[0],losses=[];
  let last=target.shield,hits=0;
  step(world,pilot,{fire:true},60,()=>{if(target.shield<last-1e-6){losses.push(last-target.shield);hits++;}last=target.shield;});
  assert.ok(hits>=7,'hits '+hits);
  for(let i=1;i<=5;i++)assert.ok(Math.abs(losses[i]/losses[0]-(1+.05*i))<1e-6,'hit '+i+' ratio '+(losses[i]/losses[0]));
  assert.ok(Math.abs(losses[6]/losses[0]-1.25)<1e-6,'capped at +25 %');
  assert.equal(snapshot(world).pilots[0].traitStatus[0].pips,5,'five reticle pips');
  step(world,pilot,{},40);
  assert.equal(snapshot(world).pilots[0].traitStatus[0].pips,0,'a second without a hit resets the pips');
  let after;const before=target.shield;
  step(world,pilot,{fire:true},8,()=>{if(after===undefined&&target.shield<before)after=before-target.shield;});
  assert.ok(Math.abs(after/losses[0]-1)<1e-6,'the chain restarts at the base damage');
  assert.ok(world.traitEvents?.some(e=>e.type==='coldLens')||pilot.weaponTraitCue.type==='coldLens');
  // The chain follows one target: a hit on another target starts again.
  const state=pilot.uniqueTraits.coldLens;
  assert.equal(state.target,'t');
});

test('Cold lens damage rule in isolation',()=>{
  const world=createWorld('epsilon');addPilot(world,'one','One');
  const pilot=world.pilots.get('one'),weapon={...weapons.laserHead_uWeapon,damage:10};
  const ship={id:'x',hull:50};
  assert.equal(beforeHit(world,pilot,weapon,ship,100).damage,10);
  pilot.uniqueTraits={coldLens:{target:'x',stacks:3,last:world.tick/30}};
  assert.ok(Math.abs(beforeHit(world,pilot,weapon,ship,100).damage-11.5)<1e-9);
  assert.equal(beforeHit(world,pilot,weapon,{id:'y',hull:50},100).damage,10);
});

test('Second grid: every sixth shot fires both grids for the capacitor of one',()=>{
  const {world,pilot}=rig('pulseHead_u');
  const seen=new Set(),volleys=[],drops=[];
  let capacitor=pilot.capacitor;
  step(world,pilot,{fire:true},150,()=>{
    const fresh=newShots(world,seen).filter(s=>s.weaponId==='pulseHead_uWeapon');
    if(fresh.length){volleys.push(fresh.length);drops.push(capacitor-pilot.capacitor);}
    capacitor=pilot.capacitor;
  });
  assert.ok(volleys.length>=12,'volleys '+volleys.length);
  assert.deepEqual(volleys.slice(0,12),[1,1,1,1,1,2,1,1,1,1,1,2]);
  assert.ok(Math.abs(drops[5]-drops[4])<.2,'no extra capacitor: '+drops[5]+' vs '+drops[4]);
  const pair=world.shots.length&&[...seen].length;
  assert.ok(pair>0);
});

test('Heat sink: after 2 s of firing the bolts turn amber and fire faster for 5 s, then 8 s of cooldown',()=>{
  const {world,pilot}=rig('closeEscort_u');
  const seen=new Set(),times=[];
  const fx=[];
  step(world,pilot,{fire:true},30*20,i=>{
    for(const shot of newShots(world,seen).filter(s=>s.weaponId==='closeEscort_uWeapon')){times.push(i*DT);fx.push(shot.fx??null);}
  });
  const hotAll=times.filter((_,i)=>fx[i]==='hot'),hot=hotAll.filter(t=>t<hotAll[0]+7);
  assert.ok(hot.length>10);
  assert.ok(hot[0]>=2&&hot[0]<2.4,'turns amber after 2 s of fire: '+hot[0]);
  assert.ok(hot.at(-1)-hot[0]<=5.05,'lasts at most 5 s');
  const gaps=array=>array.slice(1).map((t,i)=>t-array[i]);
  const cold=gaps(times.filter((_,i)=>fx[i]===null&&times[i]<2)),warm=gaps(hot);
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  assert.ok(Math.abs(mean(cold)/mean(warm)-1.2)<.08,'+20 % rate: '+mean(cold)+' vs '+mean(warm));
  const second=hotAll.filter(t=>t>hot[0]+7);
  assert.ok(second.length>0&&second[0]>hot[0]+5+8-.2,'8 s cooldown before it can warm again: '+second[0]+' vs '+hot[0]);
});

test('Fan: once every 4 s the next shot fires a three-needle fan',()=>{
  const {world,pilot}=rig('houseEmitter_u');
  const seen=new Set(),volleys=[];
  step(world,pilot,{fire:true},30*10,i=>{
    const fresh=newShots(world,seen).filter(s=>s.weaponId==='houseEmitter_uWeapon');
    if(fresh.length)volleys.push({t:i*DT,n:fresh.length,yaws:fresh.map(s=>s.yaw)});
  });
  const fans=volleys.filter(v=>v.n===3);
  assert.ok(fans.length>=3,'fans '+fans.length);
  assert.ok(fans[1].t-fans[0].t>=4-.05&&fans[1].t-fans[0].t<4.5);
  const spread=Math.max(...fans[0].yaws)-Math.min(...fans[0].yaws);
  assert.ok(Math.abs(spread-2*5*Math.PI/180)<.01,'spread '+spread);
  assert.ok(volleys.filter(v=>v.n===1).length>fans.length*5);
  assert.ok(Math.abs(deflect({x:0,y:0,z:1},.1,0).x-Math.sin(Math.atan(.1)))<.01);
});

test('Breaker: the first hit every 3 s on a rock or a disabled hull does +50 % damage',()=>{
  const world=createWorld('epsilon');addPilot(world,'one','One');
  const pilot=world.pilots.get('one'),weapon={...weapons.heavyParticle_uWeapon,damage:20};
  const rock={id:'rock',oreRock:true},wreck={id:'wreck',hull:10,disabled:true},live={id:'live',hull:10};
  assert.equal(beforeHit(world,pilot,weapon,live,100).damage,20,'a working hull takes the normal hit');
  assert.equal(beforeHit(world,pilot,weapon,rock,100).damage,30);
  assert.equal(beforeHit(world,pilot,weapon,wreck,100).damage,20,'the window is closed for 3 s');
  world.tick+=89;
  assert.equal(beforeHit(world,pilot,weapon,wreck,100).damage,20);
  world.tick+=2;
  assert.equal(beforeHit(world,pilot,weapon,wreck,100).damage,30,'open again after 3 s');
  assert.ok(world.traitEvents.some(e=>e.type==='breaker'),'grit burst cue');
});

test('Survey mark: a hit marks the target for the wing for 8 s, once per target per 15 s',()=>{
  const {world,pilot}=rig('surveyLance_u',{drones:[['t',0,0,500]]});
  step(world,pilot,{fire:true},6);
  let marks=snapshot(world).marks;
  assert.deepEqual(marks.map(m=>m.id),['t']);
  assert.ok(marks[0].remaining>7&&marks[0].remaining<=8);
  step(world,pilot,{fire:true},30*8);
  assert.ok(!(snapshot(world).marks??[]).length,'the mark ends after 8 s');
  assert.ok(world.surveyMarks.has('t'),'the 15 s window is still closed');
  step(world,pilot,{fire:true},30*8);
  assert.deepEqual((snapshot(world).marks??[]).map(m=>m.id),['t'],'marked again after 15 s');
});

test('Stitch: three pulses of one burst on one target pause its shield recharge for 4 s, once per 12 s',()=>{
  const burst=(setup)=>{
    const {world,pilot}=rig('precisionEmitter_u',{drones:[['t',0,0,600]]});
    const target=world.targets[0];
    setup?.(world,pilot,target);
    step(world,pilot,{fire:true},1);
    step(world,pilot,{},20,i=>{if(setup&&i===3)Object.assign(target,{x:target.x+400});});
    return {world,pilot,target};
  };
  const hit=burst();
  assert.equal(weapons.precisionEmitter_uWeapon.burstShots,3);
  assert.ok(hit.target.shieldDelay>=3.9&&hit.target.shieldPausedUntil>0,'Stitch suppression applied');
  assert.ok(hit.world.seenTypes.has('stitch'),'thread cue');
  const miss=burst((world,pilot,target)=>{});
  // A second burst inside 12 s does not pause it again.
  // Ordinary NPC hits also reset shieldDelay. The trait owns the pause deadline.
  const deadline=hit.target.shieldPausedUntil;
  step(hit.world,hit.pilot,{fire:true},40);
  assert.equal(hit.target.shieldPausedUntil,deadline,'once per 12 s');
  assert.ok(!(miss.target.shieldPausedUntil>0),'one pulse that misses breaks the thread');
});

test('Overpenetration: a slug that destroys a fighter flies on to the full range at half damage',()=>{
  const slugDamage=world=>1e6-world.targets.find(t=>t.id==='far').shield;
  const shoot=blocker=>{
    const drones=[['far',0,0,3000]];
    if(blocker)drones.unshift(['fighter',0,0,500,1,1]);
    const {world,pilot}=rig('railgun_u',{slot:'secondary',drones,secondaryId:'railgun_uWeapon'});
    if(blocker)Object.assign(world.targets[0],{shield:0,maxShield:0,armor:0,maxArmor:0});
    step(world,pilot,{kinetic:true},60);
    step(world,pilot,{kinetic:false},1);
    step(world,pilot,{},120);
    return {world,pilot};
  };
  const plain=shoot(false),through=shoot(true);
  assert.ok(slugDamage(plain.world)>0,'the slug reaches the far hull');
  assert.ok(through.world.targets.find(t=>t.id==='fighter').hull<=0,'the fighter dies');
  assert.ok(Math.abs(slugDamage(through.world)/slugDamage(plain.world)-.5)<.02,slugDamage(through.world)+' vs '+slugDamage(plain.world));
  assert.ok(through.world.seenTypes.has('overpenetration'),'red shock ring cue');
});

test('Quick follow-up: after a hit the next charge is instant, once per 6 s',()=>{
  const {world,pilot}=rig('coilgun_u',{slot:'secondary',drones:[['t',0,0,800]],secondaryId:'coilgun_uWeapon'});
  const ticksToCharge=()=>{
    let n=0;
    for(;n<200;n++){step(world,pilot,{kinetic:true});if((pilot.weaponControls?.['ventral-gun']?.chargeProgress??pilot.chargeProgress)>=1||pilot.chargeProgress>=1)break;}
    return n;
  };
  const first=ticksToCharge();
  step(world,pilot,{kinetic:false},1);
  step(world,pilot,{},60);
  assert.ok(pilot.uniqueTraits.quickFollowUp.primed,'the hit primed the next charge');
  const second=ticksToCharge();
  assert.ok(first>=10&&second<=2,'first '+first+' ticks, next '+second);
  step(world,pilot,{kinetic:false},1);
  step(world,pilot,{},30*2);
  assert.equal(pilot.uniqueTraits.quickFollowUp.primed,false,'no second prime inside 6 s');
});

test('Pair: one round fires two missiles at 60 % damage each',()=>{
  const {world,pilot}=rig('lightLauncher_u',{slot:'rack',drones:[['t',0,0,1500]]});
  const ammo=pilot.ammo,seen=new Set();
  let launched,left;
  step(world,pilot,{kinetic:true},120,()=>{const fresh=newShots(world,seen).filter(s=>s.kind==='missile');if(fresh.length&&!launched){launched=fresh.map(s=>({...s}));left=pilot.ammo;}});
  assert.equal(launched.length,2);
  assert.equal(left,ammo-1,'one round of the magazine');
  const base=weapons.lightLauncher_uWeapon.damage;
  assert.ok(launched.every(m=>Math.abs(m.damage-base*traitTuning.pair.damage)<1e-9));
  assert.ok(Math.hypot(launched[0].x-launched[1].x,launched[0].y-launched[1].y,launched[0].z-launched[1].z)>1.5,JSON.stringify(launched.map(m=>[m.x,m.y,m.z])));
});

test('Chorus: two racked rounds launch together on one lock',()=>{
  const {world,pilot}=rig('missileRack_u',{slot:'rack',drones:[['t',0,0,1500]]});
  const ammo=pilot.ammo,seen=new Set();
  let launched,left;
  step(world,pilot,{kinetic:true},150,()=>{const fresh=newShots(world,seen).filter(s=>s.kind==='missile');if(fresh.length&&!launched){launched=fresh;left=pilot.ammo;}});
  assert.equal(launched.length,2);
  assert.equal(left,ammo-2,'both rounds leave the rack');
  assert.equal(new Set(launched.map(m=>m.lockId)).size,1);
  assert.equal(launched[0].damage,launched[1].damage);
});

test('Second blast: the hit is followed 0.6 s later by a secondary explosion at 30 % damage',()=>{
  const {world,pilot}=rig('mediumLauncher_u',{slot:'rack',drones:[['t',0,0,1200]]});
  const target=world.targets[0];
  let firstHit,secondHit,lost=target.shield;
  const log=[];
  step(world,pilot,{kinetic:true},300,()=>{
    if(target.shield<lost-1e-6){log.push({tick:world.tick,loss:lost-target.shield});lost=target.shield;}
  });
  assert.ok(log.length>=2,'two damage events: '+JSON.stringify(log));
  [firstHit,secondHit]=log;
  const delay=(secondHit.tick-firstHit.tick)/30;
  assert.ok(delay>=.55&&delay<=.75,'delay '+delay);
  assert.ok(Math.abs(secondHit.loss/firstHit.loss-.3)<.02,'ratio '+secondHit.loss/firstHit.loss);
  assert.ok(world.traitEvents?.some(e=>e.type==='secondBlast'||e.type==='secondBlastPrime'));
});

test('Hardened: a missile shrugs off the first point-defence hit and the flare shows',()=>{
  const intercept=hardened=>{
    const fit=replacementFit(describeLoadout('nial-retrofit'),'defenseLaser','ventral-gun');
    const world=createWorld('epsilon');addPilot(world,'one','One',fit.id);
    const pilot=world.pilots.get('one');Object.assign(pilot,{x:4500,y:0,z:4500,yaw:Math.PI});
    assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:5500},pilot));
    const missile=world.shots.at(-1);
    if(hardened)missile.hardened=true;
    for(let frame=1;frame<=120;frame++){
      pilot.capacitor=100;setInput(world,'one',{seq:++seq});tick(world,DT);
      if(!world.shots.includes(missile))return {frame,world};
    }
    return {frame:Infinity,world};
  };
  const plain=intercept(false),hard=intercept(true);
  assert.ok(Number.isFinite(plain.frame)&&hard.frame>plain.frame,plain.frame+' vs '+hard.frame);
  assert.ok(hard.world.traitEvents.some(e=>e.type==='hardened'));
  assert.ok(!plain.world.traitEvents?.some(e=>e.type==='hardened'));
});

test('Hardened Unique missiles carry the flag when launched',()=>{
  const {world,pilot}=rig('heavyLauncher_u',{slot:'rack',drones:[['t',0,0,1500]]});
  const seen=new Set();let shot;
  step(world,pilot,{kinetic:true},180,()=>{const fresh=newShots(world,seen).filter(s=>s.kind==='missile');if(fresh.length&&!shot)shot=fresh[0];});
  assert.ok(shot&&shot.hardened);
});

test('Umbrella: intercepts can protect a wingmate within 600 m',()=>{
  const run=outfit=>{
    const fit=replacementFit(describeLoadout('nial-retrofit'),outfit,'ventral-gun');
    const world=createWorld('epsilon');
    addPilot(world,'one','One',fit.id);addPilot(world,'two','Two');
    const guard=world.pilots.get('one'),wing=world.pilots.get('two');
    Object.assign(guard,{x:4650,y:0,z:4400,yaw:0});Object.assign(wing,{x:4500,y:0,z:4500,yaw:0});
    assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:5500},wing));
    const missile=world.shots.at(-1);
    let gone;
    for(let frame=1;frame<=100&&!gone;frame++){
      guard.capacitor=100;setInput(world,'one',{seq:++seq});setInput(world,'two',{seq:seq});tick(world,DT);
      if(!world.shots.includes(missile))gone=frame;
    }
    return {world,wing,gone,missile};
  };
  const covered=run('defenseLaser_u'),bare=run('defenseLaser');
  assert.equal(covered.wing.shield,covered.wing.maxShield,'the wingmate takes no hit');
  assert.ok(covered.world.impacts.some(e=>e.layer==='destruction')||covered.world.traitEvents.some(e=>e.type==='umbrella'));
  assert.ok(covered.world.traitEvents.some(e=>e.type==='umbrella'),'lavender cue');
  assert.ok(bare.wing.shield<bare.wing.maxShield,'a plain Guardian does not cover a wingmate');
});

test('Close guard: ship damage doubles inside 200 m',()=>{
  const loss=(outfit,distance)=>{
    const {world,pilot,fit}=rig(outfit,{slot:'secondary',drones:[['t',0,0,distance]]});
    const target=world.targets[0];
    quiet(pilot,fit);
    step(world,pilot,shipFire,8);
    return 1e6-target.shield;
  };
  assert.ok(loss('defenseMinigun_u',150)>0);
  assert.ok(Math.abs(loss('defenseMinigun_u',150)/loss('defenseMinigun',150)-2)<.05,'inside 200 m');
  assert.ok(Math.abs(loss('defenseMinigun_u',350)/loss('defenseMinigun',350)-1)<.05,'beyond 200 m');
  const {world,pilot,fit}=rig('defenseMinigun_u',{slot:'secondary',drones:[['t',0,0,150]]});
  quiet(pilot,fit);
  step(world,pilot,shipFire,8);
  assert.ok(world.traitEvents.some(e=>e.type==='closeGuard'),'gold cue');
});

test('traits are limited: a pilot without a Unique weapon has no trait state or status',()=>{
  const world=createWorld('epsilon');addPilot(world,'one','One');
  const pilot=world.pilots.get('one');
  tick(world,DT);
  assert.equal(pilot.traitStatus.length,0);
  assert.equal(snapshot(world).pilots[0].traitStatus,undefined);
  assert.equal(snapshot(world).traitEvents,undefined);
});
