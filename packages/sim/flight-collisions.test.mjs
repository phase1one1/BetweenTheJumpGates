import {startTestDuel} from './pilot-duels.fixture.mjs';
import {gateChargeSweep,gateMouthScale,gateRailStretch,gateTilt} from './jump-timing.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,confirmRecovery,createWorld,removePilot,setInput,snapshot,tick} from './flight.mjs';
import {compoundSweep,projectileSweep} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {resolveShipCollisions,sweptContact} from './flight-collisions.mjs';
import {firstBeltAsteroid,SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {constrainSystemFlight} from './system-boundary.mjs';
import {cappedCollisionStrength,COLLISION_CAP_FRACTION} from './flight.mjs';
import {gateDir,gateLocal,gateLocalDir,gatePoint,gateYaw} from './gate-frame.mjs';

test('one collision never takes more than 15% of the pilot total health, whatever the speed',()=>{
  for(const speed of [60,130,260,600]){
    const {world,pilot}=setup();
    const drone=world.targets[0];
    Object.assign(pilot,{z:drone.z-40,vz:speed});
    const total=pilot.maxShield+pilot.maxArmor+pilot.maxHull,before=pilot.shield+pilot.armor+pilot.hull;
    tick(world,.6);
    const lost=before-(pilot.shield+pilot.armor+pilot.hull);
    assert.ok(lost>0,'the crash hurt at '+speed);
    assert.ok(lost<=total*COLLISION_CAP_FRACTION+1e-6,'lost '+lost+' of '+total+' at '+speed);
  }
});

test('the cap only trims a big hit: small hits and NPC ships are untouched, a worn-down pilot is capped too',()=>{
  const ship={account:'a',shield:50,armor:50,hull:100,maxShield:50,maxArmor:50,maxHull:100};
  assert.equal(cappedCollisionStrength(ship,5),5);
  assert.equal(cappedCollisionStrength({...ship,account:null},500),500);
  const big=cappedCollisionStrength(ship,500);
  assert.ok(big<500&&big>0);
  const worn={...ship,shield:0,armor:0,hull:60};
  assert.ok(cappedCollisionStrength(worn,500)*1.1<=200*COLLISION_CAP_FRACTION+1e-6);
});

// Owner 2026-11-29: a White Star wedged in a Centauri capital hull, 0 m/s, thrusting and unable to leave. The real Octurion hull is
// a compound of boxes; pushing out of one box landed the ship in the next, and thrust held it there taking damage every tick.
test('a White Star thrusting at a real Octurion hull from any starting overlap always ends clear of it',async()=>{
  const {fleetFits}=await import('./faction-fleet.mjs');
  const {hullBound}=await import('./compound-sweep.mjs');
  const fit=fleetFits.octurion;
  const makeCapital=(yaw,pitch,roll)=>({id:'octurion-1',name:'Centauri Octurion battleship',kind:'escort',hullId:'octurion',x:3000,y:0,z:3000,yaw,pitch,roll,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield});
  const R=hullBound(shipBoxes(makeCapital(0,0,0)));
  let seed=12345;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296;};
  const stuck=[];
  for(let n=0;n<130;n++){
    const world=createWorld('vesari_gate');world.fleetWaves=[];world.traffic=[];world.ambientTraffic=[];
    const capital=makeCapital(rnd()*6.28,(rnd()-.5)*.3,(rnd()-.5)*.3);world.darkContacts=[capital];
    addPilot(world,'p','Daddy','white-star-ranger');
    const p=world.pilots.get('p');
    Object.assign(p,{x:3000+(rnd()-.5)*R*1.2,y:(rnd()-.5)*R*.4,z:3000+(rnd()-.5)*R*1.2,vx:(rnd()-.5)*600,vy:0,vz:(rnd()-.5)*300,yaw:rnd()*6.28,pitch:0,roll:0});
    const thrust=[1,-1,0][n%3],strafe=[0,0,1][n%3];
    for(let i=0;i<200;i++){setInput(world,'p',{seq:i+1,thrust,strafe});tick(world,.05);}
    if(compoundSweep(p,p,shipBoxes(p),capital,capital,shipBoxes(capital)))stuck.push({n,speed:Math.round(p.speed),hull:Math.round(p.hull)});
  }
  assert.deepEqual(stuck,[],'every pilot is clear of the hull after 10 s of thrusting');
});

// Found by a test pilot in The Cheap Seats: a White Star pressed against Babylon 5 with the throttle and the stick held could not turn at
// all, for minutes. Every way of holding the stick has to bring it round.
test('a ship pressed against the station still answers the stick',()=>{
  const wedged={x:77.3212,y:-238.7434,z:-1320.9093,yaw:-2.9693,pitch:.1654,roll:-.4016,vx:0,vy:0,vz:0};
  for(const thrust of [0,1])for(const turn of [-1,.2,1])for(const look of [-1,1]){
    const world=createWorld('epsilon');world.fleetWaves=[];world.traffic=[];world.ambientTraffic=[];world.targets=[];
    addPilot(world,'p','P','white-star-ranger');const p=world.pilots.get('p');Object.assign(p,wedged);
    let turned=0,was={yaw:p.yaw,pitch:p.pitch};
    for(let i=0;i<90;i++){setInput(world,'p',{seq:i+1,thrust,turn,look});tick(world,1/30);
      turned+=Math.abs(Math.atan2(Math.sin(p.yaw-was.yaw),Math.cos(p.yaw-was.yaw)))+Math.abs(p.pitch-was.pitch);was={yaw:p.yaw,pitch:p.pitch};}
    assert.ok(turned>1,`thrust ${thrust}, stick ${turn}/${look}: turned ${turned.toFixed(2)} rad in 3 s`);
  }
});

// Owner playtest 2026-12-25: a Meridian held at full thrust against the Sharlin on patrol at Minbar was hit every few tenths of a second
// and drained to nothing in 12 s. Real port, real patrol, the owner's stick (a tenth left) and throttle.
function atSharlin(n,seconds) {
  const world=createWorld('minbar');addPilot(world,'p','Captain','meridian-courier');
  const pilot=world.pilots.get('p');
  for(let i=0;i<seconds*30;i++)tick(world,1/30);
  const cruiser=world.fleetWaves.filter(wave=>wave.standing).flatMap(wave=>wave.members).find(ship=>ship.hullId==='sharlin');
  const bearing=n*.9,x=cruiser.x+Math.cos(bearing)*1100,y=cruiser.y-150+(n%5)*70,z=cruiser.z+Math.sin(bearing)*1100;
  Object.assign(pilot,{x,y,z,vx:0,vy:0,vz:0,roll:0,yaw:Math.atan2(cruiser.x-x,cruiser.z-z),pitch:Math.atan2(cruiser.y-y,1100)});
  const health=ship=>ship.shield+ship.armor+ship.hull,total=pilot.maxShield+pilot.maxArmor+pilot.maxHull;
  return {world,pilot,cruiser,health,cap:total*COLLISION_CAP_FRACTION};
}

test('leaning on a friendly cruiser at full thrust costs one bump, not the ship',()=>{
  let met=0;
  for(let n=0;n<10;n++){
    const {world,pilot,cruiser,cap}=atSharlin(n,5+n*9);
    let first=null,lost=0,seen=-1,worst=0;
    for(let i=0;i<30*18;i++){
      if(first===null)Object.assign(pilot,{yaw:Math.atan2(cruiser.x-pilot.x,cruiser.z-pilot.z), // the nose stays on her until they touch
        pitch:Math.atan2(cruiser.y-pilot.y,Math.hypot(cruiser.x-pilot.x,cruiser.z-pilot.z))});
      setInput(world,'p',{seq:i+1,thrust:1,turn:first===null?0:-.1,look:first===null?0:.02});
      tick(world,1/30);
      const hit=pilot.lastCollision;
      if(hit && hit.tick!==seen){
        seen=hit.tick;lost+=hit.damage;first??=i;
        if(i-first<60)worst=Math.max(worst,lost); // everything taken in the first two seconds is one contact
      }
      assert.ok(!pilot.trainingRecoverySeconds,'approach '+n+' never kills the ship');
    }
    if(first===null)continue;
    met++;
    assert.ok(lost>0,'approach '+n+': hitting her at speed still hurts');
    assert.ok(worst<=cap+1,'approach '+n+': one contact took '+worst+' of at most '+cap);
  }
  assert.ok(met>=6,'the pilot met the cruiser on '+met+' of 10 approaches');
});

test('a second ram after flying clear hurts both ships again',()=>{
  const {world,pilot,cruiser,health}=atSharlin(4,41);
  const ram=()=>{
    const mine=health(pilot),hers=health(cruiser);
    Object.assign(pilot,{x:cruiser.x+260,y:cruiser.y,z:cruiser.z,vx:-250,vy:0,vz:0,yaw:-Math.PI/2,pitch:0,roll:0,flightAssist:false});
    for(let i=0;i<30 && health(pilot)>=mine;i++)tick(world,1/30);
    assert.ok(health(pilot)<mine,'the ram hurts the pilot');assert.ok(health(cruiser)<hers,'and the cruiser');
  };
  ram();
  Object.assign(pilot,{x:cruiser.x+3000,vx:0,vy:0,vz:0});
  for(let i=0;i<30*2.5;i++)tick(world,1/30);
  ram();
});

test('repeated touches are one contact for a pilot and for an NPC, and a harder one adds only the difference',()=>{
  const strengths=npc=>{
    const world=createWorld();world.targets=[];world.fleetWaves=[];world.traffic=[];world.ambientTraffic=[];
    const small={id:'small',name:'Small',hullId:'starfury',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,hull:50,armor:0,shield:0};
    const big={id:'big',name:'Big',hullId:'sharlin',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,hull:5000,armor:0,shield:0};
    if(!npc)world.pilots.set('small',small);
    const traffic=npc?[small,big]:[big],dealt=[];
    const bump=speed=>{
      const from={x:0,y:600,z:0,yaw:0,pitch:0,roll:0};
      const starts=new Map([['small',from],['big',{x:0,y:0,z:0,yaw:0,pitch:0,roll:0}]]);
      Object.assign(small,{x:0,y:600-speed,z:0,vx:0,vy:-speed,vz:0});Object.assign(big,{x:0,y:0,z:0});
      let sum=0;
      resolveShipCollisions(world,traffic,starts,1,(w,ship,strength)=>{if(ship===small)sum+=strength;return strength;});
      dealt.push(Math.round(sum));
    };
    bump(460);bump(460);
    resolveShipCollisions(world,[],new Map(),5,()=>0); // five seconds clear of each other
    bump(460);
    return dealt;
  };
  const pilot=strengths(false),npc=strengths(true);
  assert.deepEqual(pilot,npc,'pilots and NPCs share the rule');
  assert.ok(pilot[0]>0);assert.equal(pilot[1],0,'the same contact');assert.equal(pilot[2],pilot[0],'a new contact');
});

const at=(x,y=0,z=0)=>({x,y,z});
function setup() {
  const world=createWorld();
  // Collision fixtures place their obstacle explicitly, independent of the practice range.
  Object.assign(world.targets[0],{x:0,y:0,z:300});
  addPilot(world,'captain','Captain');
  const pilot=world.pilots.get('captain');
  pilot.flightAssist=false; // Sweep fixtures inject fixed world-space velocities.
  return {world,pilot};
}

test('swept proxies find crossing, grazing and initial overlap, and reject a near miss',()=>{
  assert.equal(sweptContact(at(-20),at(20),at(20),at(-20),8),.4);
  assert.equal(sweptContact(at(-20,8),at(20,8),at(0),at(0),8),.5);
  assert.equal(sweptContact(at(-20,8.01),at(20,8.01),at(0),at(0),8),Infinity);
  assert.equal(sweptContact(at(1),at(2),at(0),at(0),8),0);
});

test('a fast drone crossing rebounds on the entry side and damages both ships once',()=>{
  const {world,pilot}=setup();
  const drone=world.targets[0];
  Object.assign(pilot,{z:drone.z-40,vz:130});
  tick(world,.6);
  assert.ok(pilot.z<drone.z && !compoundSweep(pilot,pilot,shipBoxes(pilot),drone,drone,shipBoxes(drone)));
  assert.ok(pilot.vz<0 && pilot.shield<pilot.maxShield && drone.shield<drone.maxShield);
  assert.equal(snapshot(world).pilots[0].lastCollision.name,drone.name);
  const shield=pilot.shield;
  tick(world,.1);
  assert.equal(pilot.shield,shield);
});

test('a neutral head-on collision separates both pilots without damage',()=>{
  const {world,pilot}=setup();
  addPilot(world,'peer','Peer');
  const peer=world.pilots.get('peer');
  peer.flightAssist=false;
  Object.assign(pilot,at(-20,0,150));pilot.vx=100;
  Object.assign(peer,at(20,0,150));peer.vx=-100;
  tick(world,.5);
  assert.ok(pilot.x<peer.x && !compoundSweep(pilot,pilot,shipBoxes(pilot),peer,peer,shipBoxes(peer)));
  assert.ok(pilot.vx<0 && peer.vx>0);
  assert.equal(pilot.shield,pilot.maxShield);assert.equal(peer.shield,peer.maxShield);
  assert.equal(pilot.lastCollision.damage,0);assert.equal(peer.lastCollision.damage,0);
  assert.equal(pilot.lastCollision.closingSpeed,200);
  assert.equal(pilot.account.relationships?.peer,undefined);
});

test('a courier can skim an Aurora wing and clips it half a metre farther inboard',()=>{
  for (const [offset,shouldTouch] of [[10,false],[9.5,true]]) {
    const {world,pilot}=setup();
    addPilot(world,'peer','Aurora');
    const peer=world.pilots.get('peer');
    Object.assign(peer,{hullId:'aurora',x:0,y:0,z:800});
    Object.assign(pilot,{x:offset,y:0,z:750,vz:140});
    tick(world,.7);
    assert.equal(pilot.lastCollision?.name==='Aurora',shouldTouch);
    if (!shouldTouch) {
      assert.equal(pilot.x,offset);
      assert.ok(pilot.z>peer.z+40);
    }
  }
});

test('ship impact damage depends on closing speed even at a shared 180 m/s cruise',()=>{
  function sideContact(sideSpeed) {
    const {world,pilot}=setup();
    addPilot(world,'peer','Peer');
    const peer=world.pilots.get('peer');
    Object.assign(pilot,at(-4,1000,1000),{vx:sideSpeed,vz:180});
    Object.assign(peer,at(4,1000,1000),{flightAssist:false,vz:180});
    startTestDuel(world,pilot,peer);
    tick(world,.5);
    assert.equal(pilot.lastCollision.closingSpeed,sideSpeed);
    assert.equal(peer.lastCollision.damage,pilot.lastCollision.damage);
    return pilot.lastCollision.damage;
  }
  assert.equal(sideContact(8),0);
  assert.equal(sideContact(12),0);
  assert.equal(sideContact(40),11);
  assert.equal(sideContact(110),32); // was 36 before the 15% collision cap trimmed it
});

test('two NPCs crossing between ticks take damage even with no player in the system',()=>{
  const world=createWorld();
  for(const sign of [-1,1]){
    const from=at(sign*30,1500,1000),to=at(-sign*1290,1500,1000);
    world.traffic.push({id:'courier'+sign,name:'Courier',...from,from,to,yaw:-sign*Math.PI/2,progress:0});
  }
  tick(world,.5);
  const [a,b]=world.traffic;
  assert.ok(a.shield<a.maxShield && b.shield<b.maxShield);
  assert.equal(a.shield,b.shield);
  assert.ok(a.x<b.x);
  assert.equal(a.lastCollision.closingSpeed,240);
  const hull=a.hull;
  tick(world,1/30);
  assert.equal(a.hull,hull);
});

test('a disabled fighter yields to a moving cruiser in either contact order',()=>{
  for(const reverse of [false,true]){
    const world=createWorld('epsilon');
    const pose={x:0,y:1500,z:1000,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,hull:100};
    const cruiser={...pose,id:'ward',hullId:'gquan',vz:80};
    const fighter={...pose,id:'fighter',hullId:'sentri',disabled:true};
    const ships=reverse?[fighter,cruiser]:[cruiser,fighter];
    // Scripted movement precedes pose capture, so the cruiser's velocity
    // cannot be recovered from the difference between these two poses.
    const starts=new Map(ships.map(ship=>[ship.id,{...ship}]));
    const overlap=()=>compoundSweep(cruiser,cruiser,shipBoxes(cruiser),fighter,fighter,shipBoxes(fighter));
    assert.ok(overlap());
    resolveShipCollisions(world,ships,starts,1/30,()=>0);
    assert.ok(!overlap());
    for(const key of ['x','y','z','vx','vy','vz'])assert.equal(cruiser[key],starts.get(cruiser.id)[key],key);
  }
});

test('open withdrawal vortex skips fleet contacts only inside the throat',()=>{
  function crossing(withdrawal,gateTime,outside=false){
    const world=createWorld('narn');world.targets=[];world.traffic=[];world.ambientTraffic=[];
    // Points are in the gate's own frame (x across its axis, 200 m inside the throat), turned into the world's.
    const g=world.gate,center=outside?500:0;
    const ship=(id,x,fleetFaction)=>({id,name:id,hullId:'cargo',fleetFaction,...gatePoint(g,x,0,-200),yaw:gateYaw(g,0),pitch:0,roll:0,
      vx:0,vy:0,vz:0,hull:100,armor:100,shield:100});
    const a=ship('a',center-1,'narn'),b=ship('b',center+1,'centauri');
    Object.assign(a,{withdrawal,gateTime});
    const starts=new Map([[a.id,{...a,...gatePoint(g,center-30,0,-200)}],[b.id,{...b,...gatePoint(g,center+30,0,-200)}]]);
    let contacts=0;
    resolveShipCollisions(world,[a,b],starts,1,()=>{contacts++;return 1;});
    return contacts;
  }
  assert.equal(crossing('transit',gateChargeSweep),0,'open vortex carries a fleet ship through');
  assert.ok(crossing('transit',gateChargeSweep-.01)>0,'charging fleet ships remain solid');
  assert.ok(crossing('approach',gateChargeSweep)>0,'fleet approaches remain solid');
  assert.ok(crossing('transit',gateChargeSweep,true)>0,'the exception is confined to the throat');
});

test('an unobserved NPC running into an orbiting rock takes impact damage',()=>{
  const world=createWorld(),rock=firstBeltAsteroid(world);
  const from=at(rock.x,rock.y,rock.z-rock.radius-30);
  const to=at(from.x,from.y,from.z+1320);
  const courier={id:'belt-hauler',name:'Belt hauler',...from,from,to,progress:0};
  world.traffic.push(courier);
  tick(world,.5);
  assert.ok(courier.lastCollision.damage>0 && courier.shield<courier.maxShield);
  assert.equal(courier.lastCollision.name,'Asteroid');
  assert.ok(courier.z<rock.z-rock.radius);
});

test('a high-speed ram can destroy a disabled boarding target',()=>{
  const {world,pilot}=setup(),drone=world.targets[0];
  Object.assign(drone,{disabled:true,boardable:true,boardingState:'disabled',hull:4,hp:4,shield:0,armor:0});
  Object.assign(pilot,{z:drone.z-30,vz:130});
  tick(world,.5);
  assert.equal(drone.hull,0);
  assert.equal(drone.boardingState,'destroyed');
  assert.equal(world.impacts.filter(event=>event.layer==='destruction' && event.targetId===drone.id).length,1);
});

test('arcade turns after a wing clip preserve only the remaining momentum',()=>{
  const {world,pilot}=setup();
  addPilot(world,'peer','Aurora');
  const peer=world.pilots.get('peer');
  Object.assign(peer,{hullId:'aurora',x:0,y:0,z:800});
  Object.assign(pilot,{x:9.5,y:0,z:750,vz:140,flightAssist:true});
  tick(world,.7);
  assert.equal(pilot.lastCollision?.name,'Aurora');
  const speedAfterContact=pilot.speed;
  removePilot(world,'peer');
  for (let seq=0;seq<30;seq++) {
    assert.equal(setInput(world,'captain',{seq,turn:1}),true);
    tick(world,1/30);
    assert.ok(pilot.speed<=speedAfterContact+1e-8);
  }
});

test('authoritative visiting ships and mission traffic both deflect and register a ram',()=>{
  for(const ambient of [false,true]) {
    const {world,pilot}=setup();
    const craft=ambient ? world.ambientTraffic[0] : {id:'rescue-cutter',name:'Rescue cutter',
      ...at(500,40,100),from:at(500,40,100),to:at(500,40,210),progress:0};
    if (!ambient) world.traffic.push(craft);
    Object.assign(pilot,at(craft.x-25,craft.y,craft.z));
    pilot.vx=125;
    tick(world,.5);
    assert.equal(pilot.lastCollision.name,craft.name);
    assert.ok(pilot.lastCollision.damage>0 && craft.shield<craft.maxShield);
  }
});

test('docked, jumping and recovering pilots cannot collide and a gentle spawn overlap is harmless',()=>{
  for (const state of [{docked:true},{jump:{}},{trainingRecoverySeconds:3},{}]) {
    const {world,pilot}=setup();
    Object.assign(pilot,at(0,0,300),state);
    tick(world,1/30);
    assert.equal(pilot.shield,pilot.maxShield);
    assert.equal(pilot.lastCollision,undefined);
    if (!Object.keys(state).length) assert.ok(Math.hypot(pilot.x,pilot.y,pilot.z-300)>0);
  }
});

test('a lethal NPC ram enters one tow and restores the pilot with their cargo and ammunition',()=>{
  const {world,pilot}=setup();
  Object.assign(pilot,{z:260,vz:125,shield:0,armor:0,hull:1,shieldDelay:2});
  pilot.account.crates=2;
  const ammo=pilot.ammo;
  tick(world,.5);
  assert.equal(pilot.trainingRecoverySeconds,5);
  assert.equal(pilot.account.shipGeneration,1);
  const death=world.impacts.find(hit=>hit.playerDefeat);
  assert.ok(death);
  assert.equal(death.targetId,pilot.id);
  assert.equal(death.tick,world.tick);
  assert.equal(pilot.account.recoveryDeductible,12);
  assert.equal(pilot.account.credits,108);
  assert.equal(confirmRecovery(world,pilot.id,1),false);
  for (let i=0;i<6;i++) tick(world,1);
  assert.equal(pilot.hull,0);
  assert.equal(confirmRecovery(world,pilot.id,0),false);
  assert.equal(confirmRecovery(world,pilot.id,1),true);
  assert.equal(confirmRecovery(world,pilot.id,1),false);
  assert.equal(pilot.account.credits,108);
  assert.equal(pilot.trainingRecoverySeconds,0);
  assert.equal(pilot.docked,true);assert.equal(pilot.portId,'station');
  assert.equal(pilot.hull,pilot.maxHull);
  assert.equal(pilot.account.crates,2);assert.equal(pilot.ammo,ammo);
  assert.equal(pilot.account.shipGeneration,1);
});

test('a destroyed civilian leaves the collision scene',()=>{
  const {world,pilot}=setup();
  const craft={id:'rescue-cutter',name:'Rescue cutter',...at(500,40,100),
    from:at(500,40,100),to:at(500,40,210),progress:0,hull:1,shield:0,armor:0};
  world.traffic.push(craft);
  Object.assign(pilot,at(475,40,100));pilot.vx=100;
  tick(world,.5);
  assert.equal(craft.disabled,true);
  const position=at(craft.x,craft.y,craft.z);
  Object.assign(pilot,at(craft.x-30,craft.y,craft.z));pilot.vx=100;pilot.vz=0;
  tick(world,.5);
  assert.ok(pilot.vx>0);
  assert.deepEqual(at(craft.x,craft.y,craft.z),position);
});
test('swept oriented components keep empty space between wings traversable',()=>{
  const slab=(x)=>({x,y:0,z:0,hx:1,hy:.5,hz:6});
  const wings=[slab(-5),slab(5)], probe=[{...slab(0),hz:1}];
  const ship={...at(0),roll:Math.PI/2};
  for(const [y,hit] of [[0,false],[5,true],[7,false]]) {
    const from=at(0,y,-100),to=at(0,y,100);
    assert.equal(!!compoundSweep(from,to,probe,ship,ship,wings),hit);
    assert.equal(Number.isFinite(projectileSweep(from,to,ship,ship,wings,.25)),hit);
  }
});

test('projectile radius rounds box corners and a moving or banking wing can sweep through a shot',()=>{
  const box=[{...at(0),hx:1,hy:1,hz:1}],origin=at(0);
  for(const [offset,hit] of [[1.6,true],[1.8,false]]) {
    assert.equal(Number.isFinite(projectileSweep(at(offset,offset,-10),at(offset,offset,10),origin,origin,box,1)),hit);
  }
  const wing=[{...at(5),hx:.4,hy:.4,hz:.4}];
  assert.ok(Number.isFinite(projectileSweep(at(0,-5),at(0,-5),origin,{...origin,roll:Math.PI},wing,.1)));
  assert.ok(Number.isFinite(projectileSweep(origin,origin,at(-10),at(10),box,.01)));
});
test('a fast pilot can traverse the gate bore while the parallel rail approach rebounds',()=>{
  for(const aimedAtRail of [true,false]) {
    const {world,pilot}=setup(),gate=world.gate;
    const offset=aimedAtRail ? (gateMouthScale*46+53.1*gateRailStretch*gateTilt)/Math.sqrt(2) : 0;
    // The run is made in the gate's own frame: down its axis at 180 m/s, facing it, whichever way the gate is turned.
    const v=gateDir(gate,0,0,180);
    // Start clear of the stretched rail's leading edge.
    const start=aimedAtRail ? -59*gateRailStretch-65 : -100;
    Object.assign(pilot,{...gatePoint(gate,offset,offset,start),vx:v.x,vy:v.y,vz:v.z,yaw:gateYaw(gate,0)});
    tick(world,.7);
    const at=gateLocal(gate,pilot),vel=gateLocalDir(gate,pilot.vx,pilot.vy,pilot.vz);
    if(aimedAtRail) {
      assert.equal(pilot.lastCollision?.name,gate.name);
      assert.ok(vel.z<0 && at.z<-50);
    } else {
      assert.equal(pilot.lastCollision,undefined);
      assert.ok(vel.z>0 && at.z>0);
    }
  }
});

test('co-moving rock contact is harmless and faster approaches deal greater damage',()=>{
  function impact(approachSpeed) {
    const {world,pilot}=setup();
    const rock=firstBeltAsteroid(world);
    Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z-rock.radius-4,
      vx:rock.vx,vy:rock.vy,vz:rock.vz+approachSpeed});
    for (let i=0;i<18 && !pilot.lastCollision;i++) tick(world,1/30);
    return {hit:pilot.lastCollision,shield:pilot.shield,maxShield:pilot.maxShield};
  }
  const drift=impact(0),slow=impact(8),medium=impact(50),fast=impact(160);
  assert.equal(drift.shield,drift.maxShield);
  assert.equal(slow.hit.damage,0);
  assert.equal(fast.hit.name,'Asteroid');
  assert.ok(fast.hit.damage>medium.hit.damage && medium.hit.damage>0);
  assert.ok(Math.abs(fast.hit.closingSpeed-160)<2);
});

test('mutually hostile ships can suffer speed-dependent damage in a ram',()=>{
  const {world,pilot}=setup();
  addPilot(world,'peer','Peer');
  const peer=world.pilots.get('peer');
  Object.assign(pilot,at(-18,0,2000),{vx:100});
  Object.assign(peer,at(18,0,2000),{vx:-100,flightAssist:false});
  startTestDuel(world,pilot,peer);

  tick(world,.25);
  assert.ok(peer.lastCollision.damage>0 && pilot.lastCollision.damage>0);
  assert.equal(peer.lastCollision.closingSpeed,200);
});

test('the spherical flight boundary preserves tangential travel and permits an immediate return',()=>{
  const outward={x:.6,y:0,z:-.8};
  const pilot={x:(SYSTEM_RADIUS+1000)*outward.x,y:0,z:(SYSTEM_RADIUS+1000)*outward.z,vx:120,vy:73,vz:-160};
  constrainSystemFlight(pilot);
  assert.ok(Math.abs(Math.hypot(pilot.x,pilot.y,pilot.z)-SYSTEM_RADIUS)<1e-8);
  assert.equal(pilot.vy,73);
  assert.ok(Math.abs(pilot.vx)+Math.abs(pilot.vz)<1e-8);
  pilot.vx=-60;pilot.vz=80;
  constrainSystemFlight(pilot);
  assert.equal(pilot.vx,-60);
  assert.equal(pilot.vz,80);
});

test('a flight tick contains overspeed drift and pilots restored outside the chart',()=>{
  assert.equal(SYSTEM_RADIUS,30000);
  const {world:inside,pilot:outbound}=setup();
  Object.assign(outbound,{x:0,y:29000,z:0,vy:200});
  tick(inside,1/30);
  assert.ok(outbound.y>29000 && outbound.y<SYSTEM_RADIUS);
  for(const distance of [SYSTEM_RADIUS-1,SYSTEM_RADIUS+9000,45000]){
    const {world,pilot}=setup();
    Object.assign(pilot,{x:0,y:distance,z:0,vy:200});
    tick(world,1/30);
    assert.equal(pilot.y,SYSTEM_RADIUS);
    assert.equal(pilot.vy,0);
    pilot.vy=-50;
    tick(world,1/30);
    assert.ok(pilot.y<SYSTEM_RADIUS);
    assert.equal(pilot.shield,pilot.maxShield);
  }
});

test('a disabled NPC restored outside the chart remains reachable at the flight boundary',()=>{
  const {world}=setup(),ship=world.targets[0];
  Object.assign(ship,{x:0,y:SYSTEM_RADIUS+750,z:0,vy:120,disabled:true});
  tick(world,1/30);
  assert.equal(ship.y,SYSTEM_RADIUS);
  assert.equal(ship.vy,0);
  assert.equal(ship.disabled,true);
});



