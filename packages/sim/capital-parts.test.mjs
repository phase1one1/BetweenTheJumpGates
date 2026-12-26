// Parts of cruisers and capitals (capital-parts.mjs): real hulls, real weapons, through the real fire, damage and movement code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES_OUT_FACTOR,engineFactor,PART_KINDS,PART_SHARE,hullParts,partsView,spotPoint} from './capital-parts.mjs';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {advanceShots,launchInheriting,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {strikeNpcResponse} from './combat-strike.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {weapons} from './flight-content.mjs';
import {flyToward,npcLimits} from './npc-performance.mjs';
import {trafficSnapshot,usableWeapons} from './flight-traffic.mjs';
import {length,between,unit} from './combat-math.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const HULLS=['omega','omega-hybrid','nova','gquan','octurion','sharlin','vorchan','hyperion','tloth','tinashi'];
function scene(hullId,extra={}){
  const world=createWorld('sol');addPilot(world,'p','Test','kestrel-interceptor');
  const pilot=world.pilots.get('p'),fit=fleetFits[hullId];
  world.targets=[];
  Object.assign(pilot,{docked:false,x:9000,y:0,z:1800,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0});
  const craft={id:'cap',name:'Capital',kind:'raider',hullId,x:9000,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:0,maxShield:fit.shield,captainTier:'standard',
    missionEntity:true,missionHostile:true,responseDelay:1e6,...extra};
  world.traffic.push(craft);
  return {world,pilot,craft};
}
/** Fires one real round at a place on the hull from outside it (straight out, or along a given local direction) and lets it land. */
function shootSpot(world,pilot,craft,kind,spot,weapon,side){
  const local=side?spot.map((v,i)=>v+400*side[i]):kind==='engines'?[spot[0],spot[1],spot[2]-400]:(()=>{const r=Math.hypot(spot[0],spot[1])||1;return [spot[0]*(1+400/r),spot[1]*(1+400/r),spot[2]];})();
  const from=spotPoint(craft,local),gun=weapons[weapon];
  Object.assign(launchInheriting(world,from,unit(between(from,spotPoint(craft,spot))),weapon,pilot.id,gun.speed,gun.range,{vx:0,vy:0,vz:0}),{ownerGeneration:pilot.account.shipGeneration||0});
  for(let i=0;i<60&&world.shots.length;i++){world.tick++;advanceShots(world,1/30);}
}
const gunId=Object.keys(weapons).find(id=>weapons[id].primitive==='projectile'&&!weapons[id].pointDefense&&weapons[id].speed>600&&weapons[id].range>900);
const wearOut=(craft,...kinds)=>{craft.partWear=Object.fromEntries(kinds.map(kind=>[kind,1]));};

test('every capital and cruiser has the parts its own drives and mounts give it, and a shot at each place wears that part',()=>{
  for(const hullId of HULLS){
    const parts=hullParts(hullId),fit=fleetFits[hullId];
    assert.ok(parts.spots.engines.length,hullId+' has engines');
    if(fit.secondaryRack)assert.ok(parts.spots.launchers,hullId+' carries a rack');
    for(const kind of Object.keys(parts.spots))for(const spot of parts.spots[kind]){
      // Some mounts sit between two hull sections, so a pilot has to pick the side: one clear approach is enough.
      assert.ok([undefined,[0,1,0],[0,-1,0],[0,0,1]].some(side=>{
        const {world,pilot,craft}=scene(hullId);
        shootSpot(world,pilot,craft,kind,spot,gunId,side);
        return craft.armor+craft.hull<craft.maxArmor+craft.maxHull&&craft.partWear?.[kind]>0;
      }),hullId+' '+kind+' at '+spot+' can be hit');
    }
  }
  assert.equal(hullParts('sharlin').spots.launchers,undefined,'the Minbari carry no missiles');
  for(const id of ['starfury','cargo','artemis','white-star'])assert.equal(hullParts(id),null,id+' has no separate parts');
});

test('a raised shield protects the parts, and shooting one out costs less than disabling the ship',()=>{
  const {world,pilot,craft}=scene('omega',{shield:fleetFits.omega.shield});
  shootSpot(world,pilot,craft,'engines',hullParts('omega').spots.engines[0],gunId);
  assert.ok(craft.shield<craft.maxShield);assert.equal(craft.partWear,undefined);
  craft.shield=0;
  let shots=0;
  while(!(craft.partWear?.engines>=1)&&++shots<500)shootSpot(world,pilot,craft,'engines',hullParts('omega').spots.engines[0],gunId);
  assert.ok(craft.partWear.engines===1&&!craft.disabled&&craft.hull>craft.maxHull*.5,'the engines go long before the ship');
  assert.ok(world.impacts.some(hit=>hit.layer==='part'&&hit.part==='engines'&&hit.targetId==='cap'),'the kill is announced');
  assert.ok(PART_KINDS.every(kind=>PART_SHARE[kind]<.5));
});

test('NPC fire wears parts by the same rule',()=>{
  const {world,craft}=scene('hyperion'),spot=hullParts('hyperion').spots.launchers[0];
  strikeNpcResponse(world,'other-ship',craft,craft,{...fleetWeapons.vorchanPlasma,id:'vorchanPlasma'},100,spotPoint(craft,spot));
  assert.ok(craft.partWear.launchers>0);
});

test('without launchers no missile leaves the ship; without turrets its side is safe; the main gun still fires',()=>{
  const fired=(hullId,place,...out)=>{
    const {world,pilot,craft}=scene(hullId,{aggressor:'p',responseDelay:0});
    Object.assign(pilot,place);if(out.length)wearOut(craft,...out);
    const seen=new Set();
    for(let i=0;i<600;i++){world.tick++;pilot.shield=pilot.maxShield;pilot.hull=pilot.maxHull;craft.capacitor=1e3;trainingResponse(world,1/30);for(const shot of world.shots)seen.add(shot.kind==='missile'?'missile':shot.weaponId);world.shots.length=0;world.impacts.length=0;}
    return seen;
  };
  for(const hullId of ['omega','hyperion','tloth']){
    const ahead={x:9000,z:1100},main=fleetFits[hullId].weapon;
    assert.ok(fired(hullId,ahead).has('missile'),hullId+' launches when whole');
    const silenced=fired(hullId,ahead,'launchers');
    assert.ok(!silenced.has('missile')&&silenced.has(main),hullId+' keeps only its guns');
    const side={x:9700,z:0};
    assert.ok(fired(hullId,side).size>0,hullId+' covers its side');
    assert.equal(fired(hullId,side,'turrets').size,0,hullId+' leaves its side open');
    assert.ok(fired(hullId,ahead,'turrets').has(main));
    const {craft}=scene(hullId);wearOut(craft,'launchers');
    assert.ok(!usableWeapons(craft).some(weapon=>weapon.primitive==='guided_projectile'),'its crew stops counting on the missiles');
  }
});

test('with its engines out a fast cruiser is caught by a slower warship',()=>{
  const chase=out=>{
    const {craft:prey}=scene('vorchan'),{craft:hunter}=scene('gquan',{z:-1500});
    if(out)wearOut(prey,'engines');
    let nearest=Infinity;
    for(let i=0;i<30*40;i++){
      flyToward(prey,[0,0,1e6],1e4,1/30);flyToward(hunter,[prey.x,prey.y,prey.z],1e4,1/30);
      nearest=Math.min(nearest,length(between(hunter,prey)));
    }
    return nearest;
  };
  assert.ok(chase(true)<200);assert.ok(chase(false)>1000);
  const {craft}=scene('omega'),whole=npcLimits(craft);wearOut(craft,'engines');const limped=npcLimits(craft);
  for(const key of ['speedLimit','accel','yaw','pitch'])assert.ok(limped[key]<=whole[key]*ENGINES_OUT_FACTOR+1e-9,key);
});

test('a friendly mission ship whose engines are out gets full engines again once it flies a route',()=>{
  const {craft}=scene('gquan',{missionHostile:false});
  craft.partWear={engines:1};assert.ok(engineFactor(craft)<1);
  craft.missionRoute={destination:[0,0,9e3]};assert.equal(engineFactor(craft),1);
});
test('a friendly mission ship on a route keeps its engines',()=>{
  const {world,pilot,craft}=scene('gquan',{missionHostile:false,missionRoute:{destination:[0,0,9e3]}});
  shootSpot(world,pilot,craft,'engines',hullParts('gquan').spots.engines[0],gunId);
  assert.equal(craft.partWear?.engines,undefined);assert.equal(partsView(craft).parts.engines,undefined);
});

test('hits silence the parts of a protected ship for a time and never touch its hull',()=>{
  const full={shield:fleetFits.omega.shield,invulnerable:true},spot=hullParts('omega').spots.launchers[0];
  const plain=scene('omega',full);
  shootSpot(plain.world,plain.pilot,plain.craft,'launchers',spot,gunId);
  assert.equal(plain.craft.partWear,undefined);assert.equal(partsView(plain.craft),undefined,'no parts shown where none can be hurt');
  const {world,pilot,craft}=scene('omega',{...full,partsRecover:20});
  for(let i=0;i<500&&!(craft.partWear?.launchers>=1);i++)shootSpot(world,pilot,craft,'launchers',spot,gunId);
  assert.equal(partsView(craft).parts.launchers,0);
  assert.deepEqual([craft.hull,craft.armor,craft.shield],[craft.maxHull,craft.maxArmor,craft.maxShield]);
  Object.assign(craft,JSON.parse(JSON.stringify(craft)));
  for(let i=0;i<15*30;i++)rechargeNpcs(world,1/30);
  assert.equal(partsView(craft).parts.launchers,0,'still silent');
  for(let i=0;i<6*30;i++)rechargeNpcs(world,1/30);
  assert.equal(partsView(craft).parts.launchers,100,'and back');assert.equal(craft.partRest,undefined);
});

test('a locked missile follows the part its pilot chose',()=>{
  const impact=part=>{
    const {world,pilot,craft}=scene('omega');craft.missionHoldFire=true;wearOut(craft,'turrets');// point defence would shoot the round down
    Object.assign(pilot,{docked:false,x:10500,y:0,z:0,yaw:-Math.PI/2,pitch:0,roll:0,vx:0,vy:0,vz:0,trainingRecoverySeconds:0});
    let shot;
    for(let i=0;i<900;i++){
      setInput(world,'p',{seq:i+1,kinetic:!shot,pdTarget:'traffic:cap',targetPart:part});tick(world,1/30);
      shot??=world.shots.find(s=>s.kind==='missile');
      const hit=shot&&world.impacts.find(h=>h.targetId==='cap'&&h.weaponId===shot.weaponId&&h.localPoint&&h.layer!=='part');
      if(hit)return hit.localPoint;
    }
    assert.fail('no missile landed');
  };
  const middle=impact(''),stern=impact('engines');
  assert.ok(stern[2]<middle[2]-60,'aimed '+stern+' against '+middle);
});

test('the snapshot row stays small and only capital ships carry it',()=>{
  const {world,craft}=scene('omega');
  world.traffic.push({...craft,id:'fury',hullId:'starfury'});
  const rows=trafficSnapshot(world),row=rows.find(r=>r.id==='cap');
  assert.deepEqual(row.parts,{engines:100,turrets:100,launchers:100});
  assert.ok(JSON.stringify(row.parts).length<60);
  assert.equal('parts' in rows.find(r=>r.id==='fury'),false);
  craft.disabled=true;assert.equal('parts' in trafficSnapshot(world).find(r=>r.id==='cap'),false);
});

test('only a working capital or cruiser may carry the partsRecover spawn field',()=>{
  const base=missionDefinitions.find(d=>Object.values(d.nodes).some(n=>n.enter?.some(e=>e.type==='spawn'&&e.ships.some(s=>s.hullId==='omega'&&s.invulnerable&&!s.friendGuard))));
  const withField=(value,edit={})=>{
    const copy=structuredClone(base);
    for(const node of Object.values(copy.nodes))for(const effect of node.enter??[])if(effect.type==='spawn')for(const ship of effect.ships)
      if(ship.hullId==='omega'&&ship.invulnerable)Object.assign(ship,{partsRecover:value},edit);
    return missionDefinitions.map(d=>d===base?copy:d);
  };
  validateMissionDefinitions(withField(45));
  for(const bad of [0,-5,4,301,NaN,'45'])assert.throws(()=>validateMissionDefinitions(withField(bad)),/partsRecover/);
  assert.throws(()=>validateMissionDefinitions(withField(45,{hullId:'starfury'})),/partsRecover/);
});
