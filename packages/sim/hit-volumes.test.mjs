import assert from 'node:assert/strict';
import test from 'node:test';
import {weapons,getFittingOutfit} from './flight-content.mjs';
import {advanceShots,contactDistance} from './flight-combat.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents,shieldBubbleActive,shieldBubbleEntry,shieldSemiAxes,shotProfile,SHIELD_VOLUME_SCALE} from './hit-volumes.mjs';

test('player weapon radii follow the Release B table; NPC weapons are untouched',()=>{
  const player={rapier:4,talon:4,quarry:4.5,rail:2.5,seeker:2.5,tungstenRail:2.5,mediumGuided:2.5,heavyGuided:2.5,lightGuided:2.5,
    thread:1.5,trainer:1.5,lumen:1.5,lance:1.5,pulse:4,rangerFusion:4,vorlonSpark:4,shadowSpine:4};
  for(const [id,radius] of Object.entries(player))assert.equal(weapons[id].playerRadius,radius,id);
  // Authored (NPC-facing) radii are unchanged.
  const authored={rapier:1.2,talon:2.1,quarry:2.9,rail:1.05,seeker:1.7,thread:.23,trainer:.45,tungstenRail:.65,mediumGuided:1.7,pulse:2.3};
  for(const [id,radius] of Object.entries(authored))assert.equal(weapons[id].radius,radius,id);
  for(const weapon of Object.values(fleetWeapons))assert.equal(weapon.playerRadius,undefined,weapon.name);
  assert.equal(weapons.furyPulse.radius,1.1);
  assert.equal(weapons.laneMissile.playerRadius,undefined);
  // Graded variants inherit the player radius from their base weapon.
  for(const id of Object.keys(weapons).filter(id=>/^(railgun|pulseHead|laserHead|surveyLance|mediumLauncher)_/.test(id)))
    assert.ok(weapons[id].playerRadius>=1.5,id);
  assert.ok(getFittingOutfit('railgun'));
});

test('shotProfile fattens only pilot-fired rounds and raises the shield volume flag',()=>{
  const world=createWorld();addPilot(world,'p','Pilot');
  const pilotShot=shotProfile(world,'p',{...weapons.rapier,id:'rapier'});
  assert.equal(pilotShot.radius,weapons.rapier.playerRadius);
  assert.equal(pilotShot.shieldVolume,true);
  const npc=shotProfile(world,'npc-1',{...weapons.furyPulse,id:'furyPulse'});
  assert.equal(npc.radius,1.1);
  assert.equal(npc.shieldVolume,undefined);
  // A weapon without a player radius never gets thinner.
  assert.equal(shotProfile(world,'p',{radius:3}).radius,3);
});

const boxes=shipBoxes({hullId:'starfury'});
function starfury(extra){
  return {id:'t',hullId:'starfury',x:0,y:0,z:400,yaw:0,pitch:0,roll:0,shield:20,hull:65,maxHull:65,...extra};
}
const origin={x:0,y:0,z:0};
function shoot(target,offset,{radius=1.2,bubble=false}={}){
  const range=Math.hypot(target.z,offset);
  const axis={x:offset/range,y:0,z:target.z/range};
  return contactDistance(origin,axis,target,range+200,radius,undefined,bubble);
}

test('shield bubble is 1.4x the hull extent, a superset of the hull boxes',()=>{
  const extent=hullExtents(boxes),semi=shieldSemiAxes(boxes);
  semi.forEach((value,i)=>assert.ok(Math.abs(value-extent[i]*SHIELD_VOLUME_SCALE)<1e-9));
  assert.equal(SHIELD_VOLUME_SCALE,1.4);
  assert.ok(Math.max(...semi)>=10 && Math.max(...semi)<=16,'about 13-15 m on a Starfury, got '+semi);
  // Anything the precise hull boxes hit the bubble also hits, never later.
  const target=starfury();
  for(let offset=-14;offset<=14;offset+=.5){
    const hull=shoot(target,offset),bubble=shoot(target,offset,{bubble:true});
    if(Number.isFinite(hull))assert.ok(bubble<=hull+1e-9,'offset '+offset);
  }
});

test('with shields up a shot through a hull gap hits the bubble; with shields down it must hit a box',()=>{
  const up=starfury(),down=starfury({shield:0});
  // Find a lateral offset the precise boxes miss but the bubble catches.
  let gap;
  for(let offset=0;offset<=16 && gap===undefined;offset+=.25)
    if(!Number.isFinite(shoot(up,offset)) && Number.isFinite(shoot(up,offset,{bubble:true})))gap=offset;
  assert.ok(gap!==undefined,'a miss/hit gap exists');
  assert.equal(shieldBubbleActive(up),true);
  assert.equal(shieldBubbleActive(down),false);
  assert.ok(Number.isFinite(shoot(up,gap,{bubble:true})));
  // Shields down: the bubble flag changes nothing, the shot misses the hull.
  assert.equal(shoot(down,gap,{bubble:true}),Infinity);
  // Without the flag (NPC fire) the shielded ship is also hit only by its boxes.
  assert.equal(shoot(up,gap),Infinity);
  // The bubble is entered earlier than the hull is reached, and well clear of it.
  const centre=shoot(up,0,{bubble:true}),hull=shoot(up,0);
  assert.ok(centre<hull-2);
  assert.equal(shoot(up,30,{bubble:true}),Infinity,'well outside 1.4x bounds still misses');
});

test('disabled, rock and scenery bodies never form a bubble',()=>{
  assert.equal(shieldBubbleActive({x:0,shield:20,disabled:true}),false);
  assert.equal(shieldBubbleActive({x:0,shield:20,oreRock:true}),false);
  assert.equal(shieldBubbleActive({x:0,shield:20,boxes:[]}),false);
  assert.equal(shieldBubbleActive({x:0,shield:0}),false);
});

test('bubble sweep accounts for target motion and rotation, and is deterministic',()=>{
  const moving=starfury(),start={x:-30,y:0,z:400,yaw:-.4,pitch:0,roll:0};
  const from={x:0,y:0,z:0},to={x:0,y:0,z:600};
  const a=shieldBubbleEntry(from,to,start,moving,boxes,1.2),b=shieldBubbleEntry(from,to,start,moving,boxes,1.2);
  assert.equal(a,b);
  assert.ok(a>0 && a<1);
  // A ship that sweeps entirely beside the line of fire is missed.
  assert.equal(shieldBubbleEntry(from,to,{...moving,x:80},{...moving,x:80},boxes,1.2),Infinity);
  // Starting inside the bubble is an immediate contact.
  assert.equal(shieldBubbleEntry({x:2,y:0,z:402},{x:2,y:0,z:900},moving,moving,boxes,1.2),0);
});

function fireAt(offset,{shield,ownerIsPilot}){
  const world=createWorld();addPilot(world,'p','Pilot');
  world.targets=[];world.ambientTraffic=[];
  const target={id:'drone-x',name:'Drone',kind:'escort',hullId:'starfury',x:0,y:6000,z:400,yaw:0,pitch:0,roll:0,
    hull:65,maxHull:65,armor:18,maxArmor:18,shield,maxShield:Math.max(20,shield)};
  world.traffic=[target];
  const owner=ownerIsPilot?'p':'npc-shooter';
  world.shots.push({id:++world.serial,ownerId:owner,weaponId:'rapier',primitive:'projectile',kind:'energy',
    x:offset,y:6000,z:0,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:1305,range:1220,traveled:0,
    ownerGeneration:0,damage:8,birthTick:world.tick-1,licenses:{[target.id]:{mode:'free'}}});
  world.tick++;
  for(let i=0;i<14;i++)advanceShots(world,1/30);
  return {world,target};
}

test('end to end: a player Rapier bolt through the gap hits shields, the same bolt from an NPC does not',()=>{
  let gap;
  const probe=starfury(),radius=weapons.rapier.playerRadius;
  for(let offset=0;offset<=16+radius && gap===undefined;offset+=.25)
    if(!Number.isFinite(shoot(probe,offset,{radius})) && Number.isFinite(shoot(probe,offset,{radius,bubble:true})))gap=offset;
  assert.ok(gap!==undefined);
  const player=fireAt(gap,{shield:20,ownerIsPilot:true});
  assert.ok(player.world.impacts.some(i=>i.targetId==='drone-x' && i.layer==='shield'),'shield flash recorded at the bubble');
  assert.ok(player.target.shield<20);
  const impact=player.world.impacts.find(i=>i.targetId==='drone-x');
  assert.ok(impact.z<400-5,'the flash sits on the bubble, ahead of the hull');
  const down=fireAt(gap,{shield:0,ownerIsPilot:true});
  assert.equal(down.world.impacts.filter(i=>i.targetId==='drone-x').length,0);
  assert.equal(down.target.hull,65);
  const npc=fireAt(gap,{shield:20,ownerIsPilot:false});
  assert.equal(npc.world.impacts.filter(i=>i.targetId==='drone-x').length,0);
  assert.equal(npc.target.shield,20);
});
