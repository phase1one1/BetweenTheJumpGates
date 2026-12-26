// The unnamed raiders of "A View from the Gallery" (gallery-ships.mjs): three hulls that only a mission can bring in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fleetFits,fleetWeapons,navies} from './fleet-roster.mjs';
import {galleryBreacher,galleryCarrier,galleryDrives,galleryScout,galleryTurrets,hoopPoint} from './gallery-ships.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullDistance,hullExtents} from './compound-sweep.mjs';
import {validateShip} from './ship-invariants.mjs';
import {hullPerformance} from './npc-performance.mjs';
import {hullParts} from './capital-parts.mjs';
import {npcGroupsFor} from './npc-weapon-groups.mjs';
import {prizeLoadoutId} from './prize-hulls.mjs';
import {flightLoadouts,shipSales} from './flight-content.mjs';
import {hasOwnJumpPoint} from './mission-transit.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {applyHit} from './combat-strike.mjs';
import {at,spawn,definition,rig,ships,healthOf} from './fleet-battle-fixture.mjs';
import {readFileSync,readdirSync} from 'node:fs';

const ids=['gallery-scout','gallery-breacher','gallery-carrier'],layouts=[galleryScout,galleryBreacher,galleryCarrier];
const fitOf=id=>fleetFits[id],tough=id=>fitOf(id).hull+fitOf(id).armor+fitOf(id).shield;
const inside=(id,[x,y,z],slack=.01)=>hullDistance({x:0,y:0,z:0},{x,y,z},shipBoxes({kind:'raider',hullId:id}))<=slack;

test('each hull is a valid hostile ship with its own boxes, guns that exist and a drive',()=>{
  for(const id of ids){
    const fit=fitOf(id),ship={id,kind:'raider',hullId:id,x:0,y:0,z:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
    assert.deepEqual(validateShip(ship),[],id);
    assert.ok(fleetWeapons[fit.weapon],id+' weapon');
    assert.notEqual(shipBoxes(ship),shipBoxes({kind:'raider',hullId:'unknown-hull'}),id);
    assert.equal(hullPerformance(id).source,'npc hull data');
    assert.ok(galleryDrives[id][0].length>=3,id+' drives');
    assert.ok(!/drakh|shadow/i.test(fit.name),'nobody knows who they are');
  }
});

test('toughness and speed sit between the ships they are measured against',()=>{
  assert.ok(tough('gallery-scout')>tough('nial')&&tough('gallery-scout')<tough('starfury'));
  assert.ok(tough('gallery-breacher')>tough('salt-jackal')&&tough('gallery-breacher')<tough('thentus'));
  assert.ok(tough('gallery-carrier')>tough('tloth')&&tough('gallery-carrier')<tough('gquan'));
  const speed=id=>hullPerformance(id).speedLimit;
  assert.ok(speed('gallery-scout')>speed('starfury')&&speed('gallery-scout')>speed('gallery-breacher')&&speed('gallery-breacher')>speed('gallery-carrier'));
});

test('the boxes follow the hoops and leave their middles and open ends free',()=>{
  layouts.forEach((S,n)=>{
    const id=ids[n];
    for(const H of S.hoops)for(let k=0;k<12;k++){const a=-Math.PI/2+H.gap+.05+k/11*(2*Math.PI-2*H.gap-.1);assert.ok(inside(id,hoopPoint(H,a)),id+' block at '+a.toFixed(2));}
  });
  const [ring]=galleryCarrier.hoops;
  for(const a of [.8,Math.PI-.8,-Math.PI/2])assert.ok(!inside('gallery-carrier',hoopPoint(ring,a,ring.radius*(a<0?1:.7)),2),'a shot passes through the first hoop at '+a);
  assert.ok(!inside('gallery-scout',hoopPoint(galleryScout.hoops[0],-Math.PI/2),.3));
  const length=id=>{const zs=shipBoxes({hullId:id,kind:'raider'}).flatMap(b=>[b.z-b.hz,b.z+b.hz]);return Math.max(...zs)-Math.min(...zs);};
  assert.ok(length('gallery-scout')<length('gallery-breacher')&&length('gallery-breacher')<length('gallery-carrier')/5);
  assert.ok(hullExtents(shipBoxes({hullId:'gallery-carrier'})).radius<hullExtents(shipBoxes({hullId:'omega'})).radius);
});

test('guns sit on the hull, and the carrier can lose its engines and turrets',()=>{
  for(const id of ids)for(const {id:gun,offset} of fitOf(id).battery)assert.ok(inside(id,offset,6),id+' '+gun);
  const turrets=npcGroupsFor('gallery-carrier').find(group=>group.id==='shoulder-turrets').mounts.map(mount=>mount.offset);
  assert.equal(turrets.length,galleryTurrets.length);
  turrets.forEach((at,i)=>assert.ok(Math.hypot(...at.map((v,k)=>v-galleryTurrets[i][k]))<6,'turret '+i+' is where the model draws it'));
  assert.deepEqual(Object.keys(hullParts('gallery-carrier').spots).sort(),['engines','turrets']);
  assert.equal(hullParts('gallery-scout'),null);
  assert.ok(hasOwnJumpPoint('gallery-carrier')&&!hasOwnJumpPoint('gallery-breacher'));
});

test('none of the three can be bought, taken as a prize or met outside a mission',()=>{
  const open=JSON.stringify([navies,trafficRules,shipSales,flightLoadouts]);
  assert.ok(!open.includes('gallery-'));
  for(const id of ids)assert.equal(prizeLoadoutId(id),null);
  // The files that roll ordinary traffic, patrols, ambushes, route fights and hunters.
  const here=new URL('.',import.meta.url),rolls=readdirSync(here).filter(name=>/^(route-|hyperspace-|frontier-|bounty-|standing-|raider-|patrol-|navy-|flight-traffic|faction-fleet|fleet-ops|encounter-).*\.mjs$/.test(name)&&!/test/.test(name));
  assert.ok(rolls.length>10);
  for(const name of rolls)assert.ok(!readFileSync(new URL(name,here),'utf8').includes('gallery-'),name);
});

test('a mission spawns all three as hostile ships: they fly, they shoot and they can be shot',()=>{
  const node={title:'Probe',text:'Something looks at you.',enter:[spawn('gallery',at(0,0,2600),ids.map(hullId=>({hullId,name:'Unidentified ship',count:1})),{hostile:true,awake:true})],
    objective:{type:'destroy',group:'gallery'},timeout:600,onSuccess:'success',onFailure:'failure'};
  const {region,run,driver,p}=rig(41,definition(node)),found=()=>ships(region,run,'gallery');
  driver.step([[p,{}]]);
  assert.deepEqual(found().map(ship=>ship.hullId).sort(),[...ids].sort());
  const start=new Map(found().map(ship=>[ship.id,[ship.x,ship.y,ship.z]])),health=p.shield+p.armor+p.hull;
  let least=health;
  for(let k=0;k<30*20;k++){driver.step([[p,{}]]);least=Math.min(least,p.shield+p.armor+p.hull);}
  for(const ship of found()){
    assert.deepEqual(validateShip(ship),[],ship.hullId);
    const [x,y,z]=start.get(ship.id);assert.ok(Math.hypot(ship.x-x,ship.y-y,ship.z-z)>50,ship.hullId+' moves');
    assert.ok(ship.kind==='raider'&&!ship.invulnerable);
  }
  assert.ok(least<health,'they open fire');
  const scout=found().find(ship=>ship.hullId==='gallery-scout'),was=healthOf(scout);
  applyHit(scout,{name:'t',primitive:'projectile',damageType:'particle',damage:30,range:1000,fullRange:1000,endDamage:1},10,null,{attackerId:p.id});
  assert.ok(healthOf(scout)<was);
});
