// Overdrive (owner 2026-11-29): real fits through the real tick. See packages/sim/overdrive.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,snapshot,tick} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';
import {getFittingOutfit,resolvePilotLoadout} from './flight-content.mjs';
import {hardwareGrades,hardwareInstalled,hardwareInstance} from './hardware-inventory.mjs';
import {launchLaneMissile} from './flight-combat.mjs';
import {OVERDRIVE_DEFAULT,overdriveDrainRate,overdriveDrainScale,overdriveFloor,overdriveProfile,stepOverdrive} from './overdrive.mjs';

const DT=1/30;
const idle={thrust:0,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,fire:false,kinetic:false,interact:false,power:'',drift:false,overdrive:false};
const grade=id=>hardwareGrades().find(entry=>entry.id===id);

function equip(gradeId){
  const world=createWorld();
  addPilot(world,'pilot','Test Pilot');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=9000;pilot.account.items??=[];
  if(gradeId){
    // The Veil phase drive is a catalog Unique (a compact exclusive), not a rolled grade: it needs the Shadow permit.
    const compact=!grade(gradeId)&&getFittingOutfit(gradeId)?.tier==='Unique';
    if(compact){world.tradeRestricted=false;pilot.account.patrons={compact:'shadow'};}
    const item=hardwareInstance(compact?{...getFittingOutfit(gradeId),id:gradeId}:grade(gradeId),'drop-overdrive-'+gradeId);
    pilot.account.items.push(item);
    serviceOrder(pilot,{id:1,action:'fitItem',itemId:item.id},world);
    assert.ok(hardwareInstalled(pilot.account,item.id),gradeId+': '+pilot.account.receipt);
  }
  Object.assign(pilot,{docked:false,portId:null,x:3000,y:900,z:-6000,vx:0,vy:0,vz:0,speed:0});
  world.traffic.length=0;world.ambientTraffic=[];world.targets=world.targets.filter(target=>!target.trainingDrone);
  world.tradeRestricted=true; // no random raiders or encounters
  return {world,pilot};
}
const step=(world,pilot,input)=>{pilot.input={...idle,...input};pilot.inputAge=0;tick(world,DT);};
const hold=(world,pilot,on=true)=>step(world,pilot,{thrust:1,overdrive:on});
const driveOf=pilot=>resolvePilotLoadout(pilot).drive;

// Seconds the overdrive runs from a full capacitor at stock recharge, holding Shift + thrust.
function burstSeconds(gradeId){
  const {world,pilot}=equip(gradeId);
  pilot.capacitor=100;
  let ticks=0;
  hold(world,pilot);
  assert.equal(pilot.overdrive,true,(gradeId??'stock')+' engages from a full capacitor');
  while(pilot.overdrive&&ticks<30*60){ticks++;hold(world,pilot);}
  return ticks*DT+DT;
}

const PROFILES={
  stock:[undefined,{speed:.45,thrust:.30,drain:40}],
  courier:['courierDrive',{speed:.50,thrust:.35,drain:48}],
  house:['houseDrive',{speed:.40,thrust:.25,drain:35}],
  phase:['phaseDrive',{speed:.60,thrust:.45,drain:56}],
};

test('each drive carries its overdrive profile, and the Rare and Unique grades inherit it',()=>{
  for(const [name,[gradeId,profile]] of Object.entries(PROFILES)){
    const {pilot}=equip(gradeId);
    assert.deepEqual({...driveOf(pilot).overdrive},profile,name);
  }
  assert.deepEqual({...OVERDRIVE_DEFAULT},PROFILES.stock[1]);
  for(const base of ['courierDrive','houseDrive'])for(const suffix of ['_r1','_r2','_r3','_u']){
    if(!grade(base+suffix))continue;
    const {pilot}=equip(base+suffix);
    assert.deepEqual({...driveOf(pilot).overdrive},PROFILES[base==='courierDrive'?'courier':'house'][1],base+suffix);
  }
});

test('engaged overdrive multiplies top speed and acceleration by the profile, on top of the drive and its Unique roll',()=>{
  for(const [name,[gradeId,profile]] of Object.entries(PROFILES)){
    const plain=equip(gradeId),boosted=equip(gradeId);
    plain.pilot.capacitor=boosted.pilot.capacitor=100;
    step(plain.world,plain.pilot,{thrust:1});
    hold(boosted.world,boosted.pilot);
    assert.equal(boosted.pilot.overdrive,true,name);
    assert.ok(Math.abs(boosted.pilot.speedLimit/plain.pilot.speedLimit-(1+profile.speed))<1e-9,name+' speed limit');
    assert.ok(Math.abs(boosted.pilot.ratedAcceleration/plain.pilot.ratedAcceleration-(1+profile.thrust))<1e-9,name+' acceleration');
    // The turn rate is not touched.
    assert.equal(boosted.pilot.yawLimit,plain.pilot.yawLimit,name+' yaw');
    assert.equal(boosted.pilot.pitchLimit,plain.pilot.pitchLimit,name+' pitch');
  }
  const base=equip('courierDrive_u'),plain=equip('courierDrive_u');
  base.pilot.capacitor=100;hold(base.world,base.pilot);step(plain.world,plain.pilot,{thrust:1});
  assert.ok(base.pilot.speedLimit>equip('courierDrive').pilot.speedLimit*1.5,'the Unique speed roll is inside the boost');
  assert.ok(Math.abs(base.pilot.speedLimit/plain.pilot.speedLimit-1.5)<1e-9);
});

test('a real boost shows in flown speed: a boosted ship out-runs an unboosted one',()=>{
  const plain=equip(),boosted=equip();
  for(let i=0;i<150;i++){boosted.pilot.capacitor=100;hold(boosted.world,boosted.pilot);step(plain.world,plain.pilot,{thrust:1});}
  assert.ok(boosted.pilot.speed>plain.pilot.speed*1.25,boosted.pilot.speed+' vs '+plain.pilot.speed);
});

test('releasing Shift holds earned speed 2.5 seconds, then fades at boosted acceleration',()=>{
  const {world,pilot}=equip(),plain=equip();
  for(let i=0;i<300;i++)step(plain.world,plain.pilot,{thrust:1});
  const cruise=plain.pilot.speed;
  for(let i=0;i<300;i++)step(world,pilot,{thrust:1});
  for(let i=0;i<45;i++){pilot.capacitor=100;hold(world,pilot);}
  assert.ok(pilot.speed>cruise*1.15,'boosted '+pilot.speed+' vs '+cruise);
  const speed=pilot.speed,energy=pilot.capacitor;
  for(let i=0;i<75;i++)step(world,pilot,{thrust:1});
  assert.ok(Math.abs(pilot.speed-speed)<.01,'speed retained for 2.5 seconds');assert.equal(pilot.overdrive,false);
  assert.ok(pilot.capacitor>=energy,'no drain while speed is held');
  const fadeRate=pilot.ratedAcceleration*(1+driveOf(pilot).overdrive.thrust);
  step(world,pilot,{thrust:1});
  assert.ok(Math.abs(speed-pilot.speed-fadeRate*DT)<1e-7,'fade matches boosted acceleration');
  for(let i=0;i<120;i++)step(world,pilot,{thrust:1});
  assert.ok(Math.abs(pilot.speed-cruise)<.01,'fade stops at cruise');
});

test('partial hold ticks fade only after expiry, while braking applies no extra fade',()=>{
  for(const braking of [false,true]){
    const {world,pilot}=equip();
    for(let i=0;i<300;i++)step(world,pilot,{thrust:1});
    for(let i=0;i<45;i++){pilot.capacitor=100;hold(world,pilot);}
    step(world,pilot,{thrust:1});
    pilot.overdriveHold=.01;
    const before=pilot.speed;
    step(world,pilot,{thrust:1,brake:braking});
    const expected=pilot.ratedAcceleration*(braking ? DT : (1+driveOf(pilot).overdrive.thrust)*(DT-.01));
    assert.ok(Math.abs(before-pilot.speed-expected)<1e-7,`${braking?'brake':'partial hold'}: ${before-pilot.speed} vs ${expected}`);
  }
});

test('paid taps cannot renew a release hold until speed returns to cruise',()=>{
  const {world,pilot}=equip(),plain=equip();
  for(let i=0;i<300;i++){step(world,pilot,{thrust:1});step(plain.world,plain.pilot,{thrust:1});}
  const cruise=plain.pilot.speed;
  // A real burst with no capacitor refill during the experiment.
  for(let i=0;i<45;i++)hold(world,pilot);
  const boosted=pilot.speed,energy=pilot.capacitor;
  assert.ok(boosted>cruise*1.15);
  let paidTaps=0;
  for(let i=0;i<270;i++){
    const tap=i>0&&i%27===0;
    step(world,pilot,{thrust:1,overdrive:tap});
    if(tap&&pilot.overdrive)paidTaps++;
  }
  assert.ok(paidTaps>0,'the taps actually engaged overdrive');
  assert.ok(pilot.speed<cruise*1.05,`${pilot.speed} vs cruise ${cruise}`);
  assert.ok(pilot.capacitor>energy,'capacitor recovered during the taps');
  // Once actually back in the cruise envelope, another boost earns a new hold.
  for(let i=0;i<150;i++)step(world,pilot,{thrust:1});
  assert.equal(pilot.overdriveHoldUsed,false);
  for(let i=0;i<20;i++)hold(world,pilot);
  step(world,pilot,{thrust:1});
  assert.ok(pilot.overdriveHold>2.4);
});

test('drain is continuous and normal recharge keeps running (net drain)',()=>{
  for(const [name,[gradeId]] of Object.entries(PROFILES)){
    const {world,pilot}=equip(gradeId);
    pilot.capacitor=100;
    hold(world,pilot);
    const start=pilot.capacitor;
    for(let i=0;i<30;i++)hold(world,pilot);
    const rate=overdriveDrainRate(pilot,driveOf(pilot)),recharge=5+15*pilot.weaponPower;
    const expected=(recharge-rate)*1;
    assert.ok(Math.abs((pilot.capacitor-start)-expected)<.8,name+': '+(pilot.capacitor-start)+' vs '+expected);
    assert.ok(rate>recharge,name+' drains faster than it recharges');
  }
});

test('burst length from a full capacitor, per drive (reported)',()=>{
  const lengths={};
  for(const [name,[gradeId]] of Object.entries(PROFILES))lengths[name]=Math.round(burstSeconds(gradeId)*10)/10;
  console.log('overdrive burst seconds from a full capacitor at balanced power:',JSON.stringify(lengths));
  assert.ok(lengths.phase<lengths.courier&&lengths.courier<lengths.stock&&lengths.stock<lengths.house,JSON.stringify(lengths));
  // Drain doubled (owner 2026-11-29): bursts are about half as long as before.
  for(const value of Object.values(lengths))assert.ok(value>1&&value<5,String(value));
});

test('it needs a capacitor of 30 to start, cuts out at 15 and never goes below it',()=>{
  const {world,pilot}=equip();
  pilot.capacitor=29;hold(world,pilot);
  assert.equal(pilot.overdrive,false,'29 is not enough');
  pilot.capacitor=30;hold(world,pilot);
  assert.equal(pilot.overdrive,true,'30 starts it');
  let low=100,cut=false;
  for(let i=0;i<300&&!cut;i++){hold(world,pilot);low=Math.min(low,pilot.capacitor);if(!pilot.overdrive)cut=true;}
  assert.ok(cut,'it cuts out on its own');
  assert.ok(low>=15-1e-9,'the floor is never taken: '+low);
  assert.ok(low<16.5,'it runs down to the floor: '+low);
  // No cooldown: it comes back as soon as the capacitor is at 30 again, while the keys are still held.
  let back=0;
  for(let i=0;i<300&&!pilot.overdrive;i++){hold(world,pilot);back++;}
  assert.equal(pilot.overdrive,true,'re-engaged by itself');
  assert.ok(pilot.capacitor>=27.5,'at about 30 (less one tick of drain): '+pilot.capacitor);
  assert.ok(back>30,'after the capacitor refilled ('+back+' ticks)');
});

test('releasing the key or the thrust ends it at once; braking and reverse never engage it',()=>{
  const {world,pilot}=equip();
  pilot.capacitor=100;hold(world,pilot);assert.equal(pilot.overdrive,true);
  step(world,pilot,{thrust:1,overdrive:false});assert.equal(pilot.overdrive,false);
  hold(world,pilot);assert.equal(pilot.overdrive,true);
  step(world,pilot,{thrust:0,overdrive:true});assert.equal(pilot.overdrive,false,'no thrust');
  step(world,pilot,{thrust:-1,overdrive:true});assert.equal(pilot.overdrive,false,'reverse');
  step(world,pilot,{thrust:1,brake:true,overdrive:true});assert.equal(pilot.overdrive,false,'brake');
});

test('the point-defence intercept reserve raises the cut-out point and is never taken',()=>{
  const world=createWorld();addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=900;
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'defenseLaser'},world);
  Object.assign(pilot,{docked:false,portId:null,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  world.targets=[];world.tradeRestricted=true;
  assert.equal(overdriveFloor(world,pilot),15,'no threat: the plain 15 floor');
  assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:4300},pilot));
  const floor=overdriveFloor(world,pilot);
  assert.ok(floor>15,'an inbound missile raises the floor: '+floor);
  // Engaged just above the reserve: the next drain stops at the reserve, not below it.
  pilot.input={...idle,thrust:1,overdrive:true};pilot.overdrive=true;pilot.capacitor=floor+.3;
  stepOverdrive(world,pilot,DT);
  assert.equal(pilot.overdrive,false);
  assert.ok(Math.abs(pilot.capacitor-floor)<1e-9,pilot.capacitor+' vs '+floor);
  // And it does not start in the reserve band even with 30 or more... only when above both.
  pilot.overdrive=false;pilot.capacitor=Math.max(30,floor)-.01;
  stepOverdrive(world,pilot,DT);
  assert.equal(pilot.overdrive,false);
  assert.equal(snapshot(world).pilots[0].overdriveFloor,Math.round(floor*10)/10,'the snapshot publishes the stop point');
});

test('engine power allocation scales the drain from 1.25x at the lowest to 0.75x at the highest',()=>{
  assert.equal(overdriveDrainScale({engines:.25}),1.25);
  assert.ok(Math.abs(overdriveDrainScale({engines:.72})-.75)<1e-12);
  assert.ok(Math.abs(overdriveDrainScale({engines:.485})-1)<1e-12);
  assert.equal(overdriveDrainScale({engines:.1}),1.25,'below the range holds the ends');
  assert.equal(overdriveDrainScale({engines:.9}),.75);
  const lengths={};
  for(const preset of ['weapons','balanced','engines']){
    const {world,pilot}=equip();
    pilot.power=preset;pilot.allocation={...{weapons:{engines:.25,defenses:.12,weapons:.63},balanced:{engines:.42,defenses:.18,weapons:.4},engines:{engines:.72,defenses:.12,weapons:.16}}[preset]};
    pilot.capacitor=100;hold(world,pilot);let ticks=0;
    while(pilot.overdrive&&ticks<1000){ticks++;hold(world,pilot);}
    lengths[preset]=ticks*DT;
  }
  console.log('overdrive burst seconds by power preset (stock drive):',JSON.stringify(lengths));
  assert.ok(lengths.engines>lengths.balanced,JSON.stringify(lengths));
});

test('no overdrive while docked, jumping, disabled or in training recovery',()=>{
  for(const [name,state] of [['docked',{docked:true}],['jumping',{jump:{remaining:5,phase:'charge',side:'a'}}],['disabled',{disabled:true,disableSeconds:30}],['recovering',{trainingRecoverySeconds:20}]]){
    const {world,pilot}=equip();
    pilot.capacitor=100;hold(world,pilot);assert.equal(pilot.overdrive,true,name+' sanity');
    Object.assign(pilot,state);
    const before=pilot.capacitor;
    hold(world,pilot);
    assert.ok(!pilot.overdrive,name);
    assert.ok(pilot.capacitor>=before,name+' no drain');
  }
  const {world,pilot}=equip();
  pilot.capacitor=100;pilot.gateHelm={thrust:1};hold(world,pilot);
  assert.ok(!pilot.overdrive,'the gate autopilot never overdrives');
});

test('braking, safety states and capacitor cutout never leave a free speed hold',()=>{
  for(const [name,state] of [['braking',{}],['docked',{docked:true}],['jumping',{jump:{remaining:5,phase:'charge',side:'a'}}],['disabled',{disabled:true,disableSeconds:30}],['recovery',{trainingRecoverySeconds:20}],['autopilot',{gateHelm:{thrust:1}}]]){
    const {world,pilot}=equip();pilot.capacitor=100;hold(world,pilot);
    step(world,pilot,{thrust:1,overdrive:false});assert.ok(pilot.overdriveHold>0);
    Object.assign(pilot,state);step(world,pilot,{thrust:1,brake:name==='braking'});
    assert.equal(pilot.overdriveHold,0,name);assert.equal(pilot.overdrive,false,name);
  }
  const {world,pilot}=equip();pilot.capacitor=100;hold(world,pilot);
  pilot.capacitor=15.1;hold(world,pilot);assert.equal(pilot.overdrive,false);assert.ok(!pilot.overdriveHold);
  const coast=equip();hold(coast.world,coast.pilot);
  step(coast.world,coast.pilot,{thrust:0,overdrive:false});
  assert.ok(coast.pilot.overdriveHold>0,'simultaneous release retains the earned coast');
});

test('Dispatch Burn: the Imperial Dispatch Eight runs the first 2 s of every engagement free',()=>{
  const burn=equip('houseDrive_u'),plain=equip('houseDrive'),rare=equip('houseDrive_r3');
  for(const {world,pilot} of [burn,plain,rare]){pilot.capacitor=100;pilot.weaponPower=pilot.weaponPower;}
  // Start below full so recharge does not hide the difference.
  for(const {pilot} of [burn,plain,rare])pilot.capacitor=80;
  for(const {world,pilot} of [burn,plain,rare])hold(world,pilot);
  const fx=pilot=>pilot.traitFx?.find(entry=>entry.id==='dispatchBurn');
  for(let i=0;i<57;i++)for(const {world,pilot} of [burn,plain,rare])hold(world,pilot);
  // After about 1.9 s the Unique has only gained energy; the others have lost it.
  assert.ok(burn.pilot.capacitor>=80,'free seconds: '+burn.pilot.capacitor);
  assert.ok(plain.pilot.capacitor<80&&rare.pilot.capacitor<80,'the others pay from the first tick');
  assert.equal(fx(burn.pilot)?.state,'active','trait status reads active');
  assert.equal(fx(plain.pilot),undefined,'a regular House drive has no Dispatch Burn');
  assert.equal(fx(rare.pilot),undefined,'a Rare House drive has no Dispatch Burn');
  for(let i=0;i<30;i++)hold(burn.world,burn.pilot);
  assert.ok(burn.pilot.capacitor<95,'after the free seconds it pays: '+burn.pilot.capacitor);
  assert.equal(fx(burn.pilot)?.state,'ready');
  // Resets on re-engage: release, then press again.
  step(burn.world,burn.pilot,{thrust:1,overdrive:false});
  burn.pilot.capacitor=80;
  hold(burn.world,burn.pilot);
  assert.equal(burn.pilot.overdrive,true);
  for(let i=0;i<50;i++)hold(burn.world,burn.pilot);
  assert.ok(burn.pilot.capacitor>=80,'free again after re-engaging: '+burn.pilot.capacitor);
  assert.equal(burn.pilot.traitCue?.id,'dispatchBurn');
  assert.match(getFittingOutfit('houseDrive_u').uniqueDescription??'',/Dispatch Burn/);
});

test('NPCs never overdrive: no ship but a player carries the state, the snapshot or the boost',()=>{
  const {world,pilot}=equip();
  pilot.capacitor=100;
  for(let i=0;i<30;i++)hold(world,pilot);
  const snap=snapshot(world);
  for(const ship of [...snap.targets,...snap.traffic])assert.equal(ship.overdrive,undefined);
  assert.equal(snap.pilots[0].overdrive,true);
  assert.deepEqual(overdriveProfile(undefined),OVERDRIVE_DEFAULT);
});
