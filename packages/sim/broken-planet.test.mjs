// The debris of a planet that has been blown apart is solid and hurts: real system, real campaign flag, real tick, a Ranger's White Star.
import test from 'node:test';
import assert from 'node:assert/strict';
import {brokenField,crustGap,debrisBodies,debrisShare,steeringBodies} from './broken-planet.mjs';
import {BREAK,DRIFT} from './shatter-layout.mjs';
import {startBodyStrike} from './body-strike.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {newRegion,place} from './mission-autoplay-support.mjs';
import {regionalState,tickRegion} from './regional.mjs';
import {predictContacts} from './collision-warning.mjs';
import {holdAtDebris,resolveShipCollisions} from './flight-collisions.mjs';
import {debrisFieldLine} from './debris-harm.mjs';
import {FRONT_HULL_LEFT} from './scenery-rules.mjs';
import {planetDetour,planetWall,worldBodies} from './planet-flight.mjs';
import {combatAsteroids,firstBeltAsteroid} from './outer-asteroids.mjs';
import {hullBound,hullPoints,pointsAt} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {gatePoint} from './gate-frame.mjs';

const SYSTEM='kar_desh_belt',FLAG='canon.karDeshDestroyed',CHARGE=10,DT=1/30;
const health=ship=>ship.shield+ship.armor+ship.hull,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const plus=(p,way,far)=>({x:p.x+way[0]*far,y:p.y+way[1]*far,z:p.z+way[2]*far});
function scene({broken=true,system=SYSTEM,ids=['a']}={}){
  const region=newRegion();region.measureFocus=true;initializeMissionSystem(region,missionDefinitions);
  for(const id of ids){addFittedPilot(region.get('epsilon'),id,'Pilot '+id,'white-star-ranger');place(region,region.get('epsilon').pilots.get(id),system,{portId:region.get(system).sites.find(site=>site.kind==='port').id});}
  if(broken)region.missionGraph.flags[FLAG]=true;
  const world=region.get(system),pilots=ids.map(id=>world.pilots.get(id));
  for(const pilot of pilots)Object.assign(pilot,{docked:false,portId:null});
  const step=(seconds,each=()=>{})=>{for(let i=0;i<Math.round(seconds*30);i++){each(i);region.missionGraph.clock=(region.missionGraph.clock??0)+DT;tickRegion(region,DT);}};
  return {region,world,pilots,pilot:pilots[0],step};
}
const put=(pilot,at,way=[0,0,1],speed=0)=>Object.assign(pilot,{x:at.x,y:at.y,z:at.z,yaw:Math.atan2(way[0],way[2]),pitch:Math.atan2(way[1],Math.hypot(way[0],way[2])),roll:0,vx:way[0]*speed,vy:way[1]*speed,vz:way[2]*speed,speed});
// The middle of the outer face of a slab, and the way out of it, clear of its neighbours and of stones.
function openFace(world){
  const field=brokenField(world);
  for(const [piece,pose] of field.poses.entries()){
    const up=pose.at.map(v=>v/Math.hypot(...pose.at)),from=plus(field,up,3800*2),far=planetWall(world,from,{x:-up[0],y:-up[1],z:-up[2]},3800*2);
    if(far===null)continue;
    const face=plus(from,up,-far),slope=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>crustGap(field,plus(face,axis,5),piece)-crustGap(field,plus(face,axis,-5),piece)),way=slope.map(v=>v/Math.hypot(...slope));// straight out of the face, which is tilted
    if(Math.abs(crustGap(field,face,piece))<5&&!debrisBodies(world,undefined,face,250).some(body=>body.sphere))return {piece,way,face,field};
  }
  throw Error('no open face');
}
const deepest=(field,ship)=>Math.min(...pointsAt(hullPoints(shipBoxes(ship)).flatMap(group=>group.points),ship).map(([x,y,z])=>crustGap(field,{x:ship.x+x,y:ship.y+y,z:ship.z+z})));
function drive({world,pilot,step},from,way,seconds,check=()=>{}){
  put(pilot,from,way,220);const before=health(pilot);let jump=0,last={x:pilot.x,y:pilot.y,z:pilot.z};
  step(seconds,()=>{pilot.input={...pilot.input,thrust:1,turn:0,look:0,brake:false};pilot.inputAge=0;jump=Math.max(jump,dist(last,pilot));last={x:pilot.x,y:pilot.y,z:pilot.z};check();});
  return {lost:before-health(pilot),jump};
}

test('a ship flown at a slab stops at its face, is hurt once by the blow, and is not inside it',()=>{
  const s=scene();s.step(DT);const {way,face,field}=openFace(s.world);let worst=0,hits=0,first=0;
  const {jump}=drive(s,plus(face,way,420),way.map(v=>-v),3,()=>{worst=Math.min(worst,deepest(field,s.pilot));if(s.pilot.lastCollision?.tick===s.world.tick&&s.pilot.lastCollision.damage>0){hits++;first||=s.pilot.lastCollision.damage;}});
  assert.equal(s.pilot.lastCollision?.name,'Planet crust');assert.ok(first>0&&hits<=3,'hurt by '+first+', '+hits+' times');
  assert.ok(worst>-6,'at most a few metres of a wing in the rock: '+worst);assert.ok(jump<30,'nothing throws it: '+jump);
});
test('the warning on the flight screen counts down to the same slab, from the snapshot, and the client stops its own ship there too',()=>{
  const s=scene();s.step(DT);const {way,face}=openFace(s.world),back=way.map(v=>-v);
  put(s.pilot,plus(face,way,500),back,220);s.step(DT);
  const view=regionalState(s.region,s.pilot.id),own=view.pilots.find(pilot=>pilot.id===s.pilot.id);
  const [hit]=predictContacts({...view,traffic:[],targets:[]},own,[]);
  assert.equal(hit?.name,'Planet crust');assert.ok(Math.abs(hit.gap-500+hullBound(shipBoxes(own)))<60,'gap '+hit.gap);
  const ship={...own,...plus(face,way,45)},start={...ship};Object.assign(ship,plus(face,way,20));
  holdAtDebris(view,ship,start);
  assert.ok(deepest(brokenField(view,ship.id),ship)>-1);assert.ok(ship.vx*way[0]+ship.vy*way[1]+ship.vz*way[2]>=0,'its way in is stopped');
});
test('a stone of the field and a rock of the belt are solid by the same rule',()=>{
  const s=scene();s.step(DT);const field=brokenField(s.world);
  const alone=field.stones.find(stone=>stone.radius>45&&!debrisBodies(s.world,undefined,stone,stone.radius+60).some(body=>body!==stone));
  assert.ok(alone,'a large stone with room round it');
  const rock=firstBeltAsteroid(s.world,s.world.tick);
  for(const [body,name] of [[alone,'Debris'],[rock,undefined]]){
    const out=[body.x-field.x,body.y-field.y,body.z-field.z],long=Math.hypot(...out),way=out.map(v=>v/long);let near=Infinity;
    const {lost}=drive(s,plus(body,way,body.radius+320),way.map(v=>-v),4,()=>{near=Math.min(near,dist(s.pilot,body===rock?firstBeltAsteroid(s.world,s.world.tick):body));});
    assert.ok(s.pilot.lastCollision&&(name===undefined||s.pilot.lastCollision.name===name));
    assert.ok(near>body.radius*.9,'kept out of '+(name??'the belt rock')+': '+near+' of '+body.radius);assert.ok(lost>0);
    delete s.pilot.lastCollision;Object.assign(s.pilot,{hull:s.pilot.maxHull,armor:s.pilot.maxArmor,shield:s.pilot.maxShield});
  }
});
test('a ship of nobody’s is stopped by a slab too, and one kilometres long is not',()=>{
  const s=scene();s.step(DT);const {way,face,field}=openFace(s.world);
  for(const [hullId,held] of [['cargo',true],['vorlon-planet-killer',false]]){
    const reach=held?hullBound(shipBoxes({hullId})):0,ship={id:'npc-'+hullId,hullId,name:hullId,hull:500,armor:500,shield:0,maxHull:500,maxArmor:500,maxShield:0,...plus(face,way,0),yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0};
    const from={...ship,...plus(face,way,reach+3)},starts=new Map([[ship.id,from]]),before={x:ship.x,y:ship.y,z:ship.z};let blow=0;
    resolveShipCollisions(s.world,[ship],starts,DT,(world,hit,strength)=>{blow+=strength;return strength;});
    if(held){assert.ok(deepest(field,ship)>-2);assert.ok(blow>0);}else assert.ok(dist(before,ship)<1&&blow===0);
  }
});
test('a shot ends at a slab, and gets through the space beside it',()=>{
  const s=scene();s.step(DT);const {way,face,field}=openFace(s.world),from=plus(face,way,900),axis={x:-way[0],y:-way[1],z:-way[2]};
  const wall=planetWall(s.world,from,axis,3000);assert.ok(Math.abs(wall-900)<5,'at '+wall);
  s.step(DT);assert.equal(planetWall(s.world,from,{x:way[0],y:way[1],z:way[2]},9000),null);
  put(s.pilot,plus(face,way,600),way.map(v=>-v));
  s.step(4,()=>{put(s.pilot,plus(face,way,600),way.map(v=>-v));s.pilot.input={...s.pilot.input,fire:true};s.pilot.inputAge=0;assert.ok(s.world.shots.every(shot=>crustGap(field,shot)>-40),'no shot flies on inside the rock');});
  assert.ok(s.world.serial>0);
});
test('a slab on its way out pushes a ship before it: never stuck in it, never thrown',()=>{
  for(const [n,spot] of [[.05,.423,-.905],[.6,.34,-.72],[-.92,.05,-.4],[.26,.34,.91],[.47,-.86,.2]].entries()){
    const s=scene({broken:false}),run={id:'r'+n,stage:'active',node:'x',members:[{id:s.pilot.legalId||s.pilot.id}],definitionSnapshot:{nodes:{x:{}}}};
    s.region.missionGraph.runs.push(run);s.region.missionGraph.clock=100;
    startBodyStrike(s.region,s.region.missionGraph,run,{systemId:SYSTEM,kind:'shatter',chargeSeconds:CHARGE,flag:FLAG},'strike');
    run.bodyStrikes[0].at=100-CHARGE-BREAK+.5;// half a second before it breaks
    const body=worldBodies(s.world)[0],long=Math.hypot(...spot),way=spot.map(v=>v/long);put(s.pilot,plus(body,way,3800+90),way);
    let fastest=0,worst=0,step=0,last={...s.pilot},whole=true;
    s.step(DRIFT+4,i=>{const field=brokenField(s.world,s.pilot.id);if(i===5)whole=field===null;if(field&&i%6===0){worst=Math.min(worst,deepest(field,s.pilot));}fastest=Math.max(fastest,s.pilot.speed);{const d=dist(last,s.pilot);step=Math.max(step,d);}last={x:s.pilot.x,y:s.pilot.y,z:s.pilot.z};});
    assert.ok(whole,'before the break there is a whole planet');
    assert.ok(worst>-60,n+': never deep in it: '+worst);assert.ok(fastest<400,n+': speed '+fastest);assert.ok(step<75,n+': moved in one tick '+step);
    assert.ok(deepest(brokenField(s.world,s.pilot.id),s.pilot)>-2,n+': free of it at the end');assert.ok(!s.pilot.destroyed&&s.pilot.hull>0);
  }
});
test('a ship that is loaded inside a slab is put out at its nearest face and can fly on',()=>{
  const s=scene();s.step(DT);const {way,face,field}=openFace(s.world);put(s.pilot,plus(face,way,-300),way);
  s.step(1);assert.ok(deepest(field,s.pilot)>-2);assert.ok(s.pilot.speed<150);
  const from={x:s.pilot.x,y:s.pilot.y,z:s.pilot.z};drive(s,from,way,3);assert.ok(dist(from,s.pilot)>200);
});
test('the field costs health for as long as a pilot is in it and never the last quarter of the hull; the gate and the port are clear of it',()=>{
  const s=scene();s.step(DT);const field=brokenField(s.world);let spot;
  for(let i=0;!spot&&i<4000;i++){const y=1-2*(i+.5)/4000,h=Math.sqrt(1-y*y),p=plus(field,[h*Math.cos(i*2.4),y,h*Math.sin(i*2.4)],3800*1.15);if(!debrisBodies(s.world,undefined,p,120).some(body=>body.sphere)&&crustGap(field,p)>150)spot=p;}
  assert.ok(spot,'a gap between the slabs');put(s.pilot,spot);
  const whole=health(s.pilot);assert.equal(debrisShare(field,s.pilot),1);assert.match(debrisFieldLine(regionalState(s.region,s.pilot.id),s.pilot),/you are in it, get clear$/);
  s.step(2,()=>put(s.pilot,spot));const share=(whole-health(s.pilot))/whole/2;assert.ok(share>.01&&share<.05,'a second costs '+share);
  s.step(120,()=>put(s.pilot,spot));assert.ok(s.pilot.hull>=s.pilot.maxHull*FRONT_HULL_LEFT*.99&&!s.pilot.disabled);
  const gate=s.world.gate,port=s.world.sites.find(site=>site.kind==='port');
  for(const at of [plus(gate,[0,1,0],200),plus(port,[0,1,0],(port.radius??0)+300),...[-2500,-1500,-600].map(along=>gatePoint(gate,0,0,along))]){
    Object.assign(s.pilot,{hull:s.pilot.maxHull,armor:s.pilot.maxArmor,shield:s.pilot.maxShield});
    assert.equal(debrisShare(field,at),0);assert.deepEqual(debrisBodies(s.world,s.pilot.id,at,120),[]);
    const before=health(s.pilot);s.step(2,()=>put(s.pilot,at));assert.ok(health(s.pilot)>=before);assert.equal(debrisFieldLine(s.world,s.pilot),null);
  }
});
test('nothing is there for a pilot whose planet is whole, nor in another system',()=>{
  for(const options of [{broken:false},{system:'gorash'}]){
    const s=scene(options);s.step(DT);
    assert.equal(brokenField(s.world,s.pilot.id),null);assert.deepEqual(debrisBodies(s.world,s.pilot.id,{x:-2312,y:-1709,z:1500},5000),[]);assert.equal(worldBodies(s.world)[0].radius,3800);
  }
  // Two pilots in one system: the strike is on for the run's member and the field has already settled for the other.
  const s=scene({broken:false,ids:['a','b']}),run={id:'r',stage:'active',node:'x',members:[{id:s.pilot.legalId||s.pilot.id}],definitionSnapshot:{nodes:{x:{}}}};
  s.region.missionGraph.runs.push(run);startBodyStrike(s.region,s.region.missionGraph,run,{systemId:SYSTEM,kind:'shatter',chargeSeconds:CHARGE},'strike');s.step(DT);
  assert.equal(brokenField(s.world,'b'),null);s.step(CHARGE+BREAK+1);
  assert.ok(brokenField(s.world,'a'));assert.equal(brokenField(s.world,'b'),null,'no flag, not in the run: a whole planet');
  const view=regionalState(s.region,'a');assert.equal(view.bodyStrikes[0].wound.length,3);assert.ok(Math.abs(brokenField(view,'a').gone-brokenField(s.world,'a').gone)<.02,'the snapshot gives the client the same field');
});
test('ships fly round the whole field, and out of it when they are in it',()=>{
  const s=scene();s.step(DT);const [body]=steeringBodies(s.world),field=brokenField(s.world);
  const a=plus(field,[1,0,0],9000),b=plus(field,[-1,0,0],9000),way=planetDetour(a,b,160,worldBodies(s.world));
  assert.ok(way&&dist(way,field)>body.radius);assert.equal(planetDetour(plus(field,[1,0,0],4500),a,160,worldBodies(s.world)),null,'straight out');
  for(let i=0;i<PLACES;i++){const y=1-2*(i+.5)/PLACES,h=Math.sqrt(1-y*y);assert.ok(crustGap(field,plus(field,[h*Math.cos(i*2.4),y,h*Math.sin(i*2.4)],body.radius+5))>0);}
  assert.equal(combatAsteroids(s.world,a,100).some(rock=>rock.debris),false,'the belt is as it was');
});
const PLACES=3000;
