import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {applyHit,detonateShip,fireMount} from './flight-combat.mjs';
import {weapons} from './flight-content.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {testBrief} from './test-brief.mjs';

function context(definitions){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');
  Object.assign(lead,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:lead'});
  initializeMissionSystem(region,definitions);
  return {region,world,lead,definitions};
}
const mission=(enter,objective={type:'wait',seconds:60})=>({id:'canon-trial',version:1,brief:testBrief,kind:'campaign',title:'Escort a principal',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A canon ship is present.',stakes:'It cannot be harmed.',requirements:{},start:'work',rewards:{credits:80},nodes:{work:{title:'Stay close',text:'Fly with the principal.',objective,enter,onSuccess:'success',onFailure:'failure',timeout:120}}});
const spawn=(group,ships,extra={})=>({type:'spawn',group,systemId:'epsilon',position:[2000,0,2000],ships,hostile:false,...extra});
function accept(c){assert.ok(missionOrder(c.region,c.lead,{action:'accept',missionId:c.definitions[0].id},c.definitions));return c.region.missionGraph.runs.at(-1);}
function spawned(extra={}){
  const c=context([mission([spawn('canon',[{hullId:'starfury',name:'Canon ship',role:'principal',invulnerable:true},{hullId:'starfury',name:'Ordinary ship',role:'plain'}],extra)])]);
  const run=accept(c),[canon,plain]=findMissionEntities(c.region,run,'canon');
  return {c,run,canon,plain};
}
const layers=ship=>[ship.shield,ship.armor,ship.hull,ship.hp,ship.disabled,ship.destroyed,ship.boardable];

test('an invulnerable spawn is flagged, unboardable and whole; an ordinary spawn is unchanged',()=>{
  const {canon,plain}=spawned();
  assert.equal(canon.invulnerable,true);assert.equal(canon.boardable,false);assert.equal(canon.disabled,false);
  assert.equal('invulnerable' in plain,false,'old-style spawns carry no new field');assert.equal(plain.boardable,true);
});

test('no weapon, damage type or missile can reduce an invulnerable ship; ordinary ships still take damage',()=>{
  const {canon,plain}=spawned();
  const before=layers(canon);
  for(const [id,weapon] of Object.entries(weapons)){
    applyHit(canon,weapon,10,{x:canon.x,y:canon.y,z:canon.z+5});
    assert.deepEqual(layers(canon),before,id+' must not change an invulnerable ship');
    assert.equal(canon.hullScars,undefined);
  }
  applyHit(canon,{damage:99999,damageType:'blast',fullRange:0,range:1,endDamage:1},0);
  applyHit(canon,{damage:99999,damageType:'impact',fullRange:0,range:1,endDamage:1},0);
  assert.deepEqual(layers(canon),before);
  const plainBefore=plain.shield+plain.armor+plain.hull;
  applyHit(plain,weapons.trainer??Object.values(weapons)[0],10);
  assert.ok(plain.shield+plain.armor+plain.hull<plainBefore);
});

test('real player fire does not harm or disable an invulnerable ship but harms the ordinary one',()=>{
  const {c,canon,plain}=spawned();
  const {world,lead}=c;Object.assign(lead,{docked:false,portId:undefined,x:8000,y:0,z:0,yaw:0,pitch:0,roll:0,speed:0});
  for(const ship of [canon,plain])Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.09});
  for(const [ship,z] of [[canon,50],[plain,50]]){
    Object.assign(ship,{x:8000,y:1.5,z});
    const other=ship===canon?plain:canon;Object.assign(other,{x:5000,y:0,z:5000});
    for(let i=0;i<8;i++){lead.energyCooldown=0;lead.capacitor=100;fireMount(world,lead,'primary',.1);}
  }
  assert.equal(canon.hull,canon.maxHull*.09);assert.ok(!canon.disabled&&!canon.destroyed&&canon.boardingState===undefined);
  assert.ok(plain.disabled||plain.destroyed||plain.hull<plain.maxHull*.09,'control ship is damaged by the same fire');
});

test('blasts (including a destroyed neighbour) and collisions cannot harm an invulnerable ship',()=>{
  const {c,canon}=spawned();
  const {world,lead}=c;
  Object.assign(canon,{x:0,y:0,z:0});Object.assign(lead,{docked:false,portId:undefined,x:0,y:0,z:0});
  const before=layers(canon),wreck={id:'wreck',name:'Wreck',x:10,y:0,z:0,hullId:'frazi',kind:'escort'};
  const event=enqueueShipBlast(world,wreck);event.detonateTick=world.tick;
  detonateShip(world,event);
  assert.deepEqual(layers(canon),before);
  // Ram it: the pilot starts inside the hull and flies through it for several ticks.
  Object.assign(lead,{x:0,y:0,z:-60,vx:0,vy:0,vz:260,speed:260,yaw:0,pitch:0,roll:0,flightAssist:false});
  for(let i=0;i<30;i++){Object.assign(canon,{x:0,y:0,z:0});tick(world,1/30);}
  assert.deepEqual(layers(canon),before);
});

test('boarding and capture are unavailable: not a boarding target and cannot reach a disabled state',async()=>{
  const {c,canon}=spawned();
  const {boardingTargets}=await import('./boarding.mjs');
  assert.equal(boardingTargets(c.world).includes(canon),false);
});

test('the flag survives a JSON save round trip and still blocks damage; the group config keeps it',()=>{
  const {c,run,canon}=spawned();
  const saved=JSON.parse(JSON.stringify({ship:canon,groups:run.groups}));
  assert.equal(saved.ship.invulnerable,true);assert.equal(saved.groups.canon.config.ships[0].invulnerable,true);
  const restored=saved.ship,before=layers(restored);
  applyHit(restored,{damage:5000,damageType:'blast',fullRange:0,range:1,endDamage:1},0);
  assert.deepEqual(layers(restored),before);
  // A save written before this field existed has no flag and behaves as before.
  const old=JSON.parse(JSON.stringify(c.world.traffic.find(s=>s.id.endsWith(':1'))));
  const hull=old.hull;applyHit(old,{damage:5,damageType:'blast',fullRange:0,range:1,endDamage:1},0);
  assert.ok(old.hull<hull||old.armor<old.maxArmor||old.shield<old.maxShield);
});

test('validator accepts the flag and rejects malformed or unsatisfiable uses; flagless definitions are unchanged',()=>{
  const good=mission([spawn('canon',[{hullId:'starfury',role:'p',invulnerable:true}])]);
  assert.doesNotThrow(()=>validateMissionDefinitions([good]));
  assert.doesNotThrow(()=>validateMissionDefinitions([mission([spawn('plain',[{hullId:'starfury',role:'p'}],{hostile:true})],{type:'destroy',group:'plain'})]));
  assert.throws(()=>validateMissionDefinitions([mission([spawn('canon',[{hullId:'starfury',invulnerable:'yes'}])])]));
  assert.throws(()=>validateMissionDefinitions([mission([spawn('canon',[{hullId:'starfury',invulnerable:true,disabled:true}])])]));
  assert.throws(()=>validateMissionDefinitions([mission([spawn('canon',[{hullId:'starfury',invulnerable:true}],{hostile:true})],{type:'destroy',group:'canon'})]),/invulnerable/);
  assert.throws(()=>validateMissionDefinitions([mission([spawn('canon',[{hullId:'starfury',invulnerable:true}],{hostile:true})],{type:'all',objectives:[{type:'disable',group:'canon'}]})]),/invulnerable/);
});
