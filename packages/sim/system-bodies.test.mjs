// Several bodies per system and a configured star in every system (owner 2026-12-05). Real content: launch40, the real flight world, the real
// mission definitions and the real encounter placement; the bodies are the ones in content/systems/system-bodies.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import launch40 from '../../content/systems/launch40.json' with {type:'json'};
import {missionDefinitions,legacyMissionDefinitions} from '../../content/missions/index.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {createWorld,addPilot,setInput,tick,stepPilotMotion} from './flight.mjs';
import {planetAltitude,planetBody,planetBlocks,planetDetour,planetWall,worldBodies} from './planet-flight.mjs';
import {LEGACY_PLANET,nearestBody,primaryBody,starAngularDegrees,systemBodies,systemGate,systemStar} from './system-bodies.mjs';
import {encounterPositionClear,resolveEncounterSite} from './encounter-locations.mjs';
import {validateAllContent,BODY_RULE,gateAxisAngles} from './content-validation.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

const DT=1/30;
const ids=launch40.systems.map(system=>system.id);

test('every launch40 system has a valid star and exactly one primary body at the legacy place',()=>{
  assert.deepEqual(validateAllContent().filter(p=>p.file.includes('system-bodies')),[]);
  for(const id of ids){
    const star=systemStar(id),bodies=systemBodies(id);
    assert.ok(star,id+' has a star');
    assert.ok(star.temperatureK>1500 && star.radiusSolar>0 && star.distanceAu>0 && /^[A-Z]/.test(star.spectralClass));
    assert.ok(Math.abs(Math.hypot(...star.direction)-1)<.01 && star.direction[2]<0,id+' star direction');
    assert.equal(bodies.filter(body=>body.primary).length,1);
    assert.equal(primaryBody(id),bodies[0],'the primary is listed first');
    for(const key of Object.keys(LEGACY_PLANET))assert.equal(bodies[0][key],LEGACY_PLANET[key],id+' primary '+key);
  }
  assert.deepEqual(primaryBody('sol'),{...primaryBody('sol')},'frozen content is readable');
  assert.equal(planetBody.x,LEGACY_PLANET.x);
});

test('no two systems look alike: the star colour (temperature) or its size in the sky differs',()=>{
  const stars=ids.map(id=>[id,systemStar(id)]);
  for(let a=0;a<stars.length;a++)for(let b=a+1;b<stars.length;b++){
    const [ia,p]=stars[a],[ib,q]=stars[b];
    const sizeRatio=Math.max(starAngularDegrees(p),starAngularDegrees(q))/Math.min(starAngularDegrees(p),starAngularDegrees(q));
    assert.ok(Math.abs(p.temperatureK-q.temperatureK)>=100 || sizeRatio>=1.25,ia+' and '+ib+' have the same star');
  }
  // The real stars the brief names.
  assert.equal(systemStar('sol').spectralClass,'G2V');assert.equal(systemStar('sol').temperatureK,5772);
  assert.equal(systemStar('epsilon').spectralClass,'K2V');
  assert.equal(systemStar('meridian_spur').spectralClass,'A0V');assert.ok(systemStar('meridian_spur').temperatureK>9000);
  assert.equal(systemStar('proxima').spectralClass,'M5.5V');assert.ok(systemStar('proxima').radiusSolar<.2);
});

test('Sol holds Earth, Luna and Mars; Mars is reachable by sublight',()=>{
  const [earth,luna,mars]=systemBodies('sol');
  assert.deepEqual([earth.name,luna.name,mars.name],['Earth','Luna','Mars']);
  assert.ok(luna.radius<earth.radius && mars.radius<earth.radius && luna.kind==='moon' && mars.kind==='planet');
  const world=createWorld('sol'),gate=world.gate;
  const between=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  assert.ok(between(luna,earth)<=BODY_RULE.moonMaxFromPrimary,'Luna is close to Earth');
  assert.ok(Math.abs(Math.hypot(mars.x,mars.y,mars.z)-27000)<1,'Mars is centred 27 km from the origin');
  const toMars=between(gate,mars)-mars.radius;
  assert.ok(toMars>10000 && toMars<40000,'Mars is tens of km away: '+Math.round(toMars));
  assert.ok(toMars/262<240,'a freighter (262 m/s) reaches it in a few minutes');
  // Room for a ring of six defence platforms near Earth: nothing else within 4 km of its shell.
  for(const other of [luna,mars])assert.ok(between(earth,other)-earth.radius-other.radius>2500,other.name+' leaves the ring free');
  assert.equal(systemBodies('zhadum').length,1,'restricted systems keep their one planet');
  for(const body of [luna,mars])assert.ok(Math.hypot(body.x,body.y,body.z)+body.radius+body.clearance<=SYSTEM_RADIUS,body.name+' has a reachable orbital shell');
});

test('a ship flown into Luna or Mars is stopped by orbital protection, as at Earth',()=>{
  for(const body of systemBodies('sol')){
    const world=createWorld('sol');seedSimRandom(world,5);world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
    addPilot(world,'p','Pilot','white-star-ranger');
    const pilot=world.pilots.get('p');
    const start={x:body.x,y:body.y+body.radius+body.clearance+900,z:body.z-1200};
    const aim=[body.x-start.x,body.y-start.y,body.z-start.z],length=Math.hypot(...aim);
    Object.assign(pilot,{docked:false,portId:null,...start,yaw:Math.atan2(aim[0],aim[2]),pitch:Math.asin(aim[1]/length),roll:0,vx:0,vy:0,vz:0,speed:0,legalId:'seat:p'});
    let low=Infinity,held=false;
    for(let t=0;t<60/DT;t++){
      setInput(world,'p',{seq:t+1,thrust:1,boost:true});tick(world,DT);
      low=Math.min(low,planetAltitude(pilot,[body]));held||=!!pilot.orbitHold;
    }
    assert.ok(low>=body.clearance-1,body.name+' stays above its shell: lowest altitude '+Math.round(low));
    assert.ok(held,body.name+' engaged orbital protection');
  }
});

test('the client prediction keeps out of the same bodies: stepPilotMotion with a system id',()=>{
  const [,luna]=systemBodies('sol');
  const world=createWorld('sol');addPilot(world,'p','Pilot','white-star-ranger');
  const pilot=Object.assign(world.pilots.get('p'),{x:luna.x,y:luna.y+luna.radius+luna.clearance+200,z:luna.z,vx:0,vy:-260,vz:0,speed:260,
    yaw:0,pitch:-Math.PI/2,roll:0,docked:false});
  pilot.input={...pilot.input,thrust:1};
  for(let i=0;i<120;i++)stepPilotMotion(pilot,DT,undefined,'sol');
  assert.ok(planetAltitude(pilot,[luna])>=luna.clearance-1,'predicted flight stays out of Luna');
});

test('planetWall stops a beam at Mars, and the detour goes round it',()=>{
  const world=createWorld('sol'),[,,mars]=systemBodies('sol');
  const from={x:mars.x+3000,y:mars.y,z:mars.z},to={x:mars.x-3000,y:mars.y,z:mars.z},axis={x:-1,y:0,z:0};
  const wall=planetWall(world,from,axis,1e6);
  assert.ok(Math.abs(wall-(3000-mars.radius))<1e-6,'enters at the surface');
  assert.equal(planetWall(world,from,axis,wall-1),null);
  assert.equal(planetWall(world,from,{x:0,y:1,z:0},1e6),null,'a beam away from Mars hits nothing');
  assert.ok(planetBlocks(world,from,to));
  const detour=planetDetour(from,to,160,worldBodies(world));
  assert.ok(detour && Math.hypot(detour.x-mars.x,detour.y-mars.y,detour.z-mars.z)>=mars.radius+mars.clearance+160);
  assert.equal(planetWall({hyper:true,systemId:'sol'},from,axis,1e6),null,'hyperspace has no bodies');
  // The same beam in Valen's Passage (which has no Mars) passes.
  assert.equal(planetWall(createWorld('valens_passage'),from,axis,1e6),null);
});

test('ports, sites and mission points near the primary body are where they were; nothing sits in a new body',()=>{
  const world=createWorld('sol');
  assert.deepEqual([world.gate.x,world.gate.y,world.gate.z].map(Math.round),systemGate('sol').position,'Sol gate is its content pose (gates are radial now)');
  const epsilon=createWorld('epsilon');
  const surface=epsilon.sites.find(site=>site.surface);
  assert.ok(surface,'Epsilon keeps its surface port');
  assert.ok(Math.abs(Math.hypot(surface.x-planetBody.x,surface.y-planetBody.y,surface.z-planetBody.z)-planetBody.radius)<150,'the surface port is still on the globe');
  const points=[];
  const walk=(o,depth=0)=>{
    if(depth>12||o===null||typeof o!=='object')return;
    if(Array.isArray(o)){if(o.length===3&&o.every(Number.isFinite))points.push(o);else o.forEach(v=>walk(v,depth+1));return;}
    if(['x','y','z'].every(k=>Number.isFinite(o[k])))points.push([o.x,o.y,o.z]);
    for(const v of Object.values(o))walk(v,depth+1);
  };
  walk(missionDefinitions);
  assert.ok(points.length>100,'real mission content walked');
  for(const body of systemBodies('sol').slice(1))for(const p of points)
    assert.ok(Math.hypot(p[0]-body.x,p[1]-body.y,p[2]-body.z)>body.radius+body.clearance+400,body.name+' holds clear of mission point '+p);
  for(const site of world.sites)for(const body of systemBodies('sol').slice(1))
    assert.ok(Math.hypot(site.x-body.x,site.y-body.y,site.z-body.z)>body.radius+body.clearance,site.id+' outside '+body.name);
});

test('encounter placement refuses a site inside any body of the system',()=>{
  const world=createWorld('sol'),[,luna]=systemBodies('sol');
  const site={id:'probe',systemId:'sol',name:'Probe',clearance:200,anchor:{type:'point',position:[luna.x,luna.y,luna.z]}};
  assert.throws(()=>resolveEncounterSite(site,{world,seed:1,offsets:{a:[0,0,0]}}),/intersects Luna/);
  const clear={...site,anchor:{type:'point',position:[0,0,1500]}};
  assert.doesNotThrow(()=>resolveEncounterSite(clear,{world,seed:1,offsets:{a:[0,0,0]}}));
  assert.ok(!encounterPositionClear(world,[luna.x,luna.y,luna.z],200),'the helper agrees');
  const [earth]=systemBodies('sol');
  assert.equal(nearestBody('sol',{x:earth.x,y:earth.y+earth.radius+50,z:earth.z}).body.name,'Earth');
  assert.equal(nearestBody('sol',{x:luna.x,y:luna.y+luna.radius+50,z:luna.z}).body.name,'Luna');
});

const between=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('every system follows the placement rule: moons near the primary, other planets far out inside the boundary',()=>{
  let moons=0,planets=0;
  for(const id of ids){
    const [primary,...extras]=systemBodies(id);
    assert.ok(extras.length<=3,id+' has at most 3 extra bodies');
    for(const body of extras){
      const origin=Math.hypot(body.x,body.y,body.z);
      assert.ok(origin+body.radius+body.clearance<=SYSTEM_RADIUS,body.name+' has a reachable orbital shell');
      if(body.kind==='moon'){moons++;assert.ok(between(body,primary)<=BODY_RULE.moonMaxFromPrimary,body.name+' is near '+primary.name);}
      else{
        planets++;
        assert.ok(origin>=BODY_RULE.planetMinFromOrigin,body.name+' is far from the origin');
        assert.ok(between(body,primary)>=BODY_RULE.planetMinFromPrimary,body.name+' is far from the primary');
      }
      assert.ok(typeof body.basis==='string' && body.basis.length>3,body.name+' says where it comes from');
    }
  }
  assert.ok(moons>=2 && planets>=5,'real variety: '+moons+' moons, '+planets+' outer planets');
  assert.ok(ids.filter(id=>systemBodies(id).length>1).length>=5,'a few systems hold extra bodies');
  assert.equal(systemBodies('zhadum').length,1,'restricted systems stay sparse');
});

test('no new body sits on a gate, port, site, approach lane or mission point of its system',()=>{
  const points=[];
  const walk=(o,depth=0)=>{
    if(depth>12||o===null||typeof o!=='object')return;
    if(Array.isArray(o)){if(o.length===3&&o.every(Number.isFinite))points.push(o);else o.forEach(v=>walk(v,depth+1));return;}
    if(['x','y','z'].every(k=>Number.isFinite(o[k])))points.push([o.x,o.y,o.z]);
    for(const v of Object.values(o))walk(v,depth+1);
  };
  walk(missionDefinitions);walk(legacyMissionDefinitions);
  assert.ok(points.length>100,'real mission content walked');
  let checked=0;
  for(const id of ids){
    const extras=systemBodies(id).slice(1);
    if(!extras.length)continue;
    const world=createWorld(id),gate=world.gate,ports=world.sites.filter(site=>site.kind==='port');
    for(const body of extras){
      const shell=body.radius+body.clearance;
      assert.ok(between(body,gate)>shell+gate.radius+1000,id+': '+body.name+' clear of the gate');
      for(const site of world.sites)assert.ok(between(body,site)>shell+(site.radius??0)+500,id+': '+body.name+' clear of '+site.id);
      for(const port of ports){ // the gate-to-port lane
        const ab=[port.x-gate.x,port.y-gate.y,port.z-gate.z],ap=[body.x-gate.x,body.y-gate.y,body.z-gate.z];
        const t=Math.max(0,Math.min(1,(ab[0]*ap[0]+ab[1]*ap[1]+ab[2]*ap[2])/(ab[0]**2+ab[1]**2+ab[2]**2)));
        assert.ok(Math.hypot(ap[0]-ab[0]*t,ap[1]-ab[1]*t,ap[2]-ab[2]*t)>shell+300,id+': '+body.name+' off the lane to '+port.id);
      }
      for(const p of points)assert.ok(Math.hypot(p[0]-body.x,p[1]-body.y,p[2]-body.z)>shell+300,id+': '+body.name+' clear of mission point '+p);
      for(const other of systemBodies(id))if(other!==body)assert.ok(between(body,other)>shell+other.radius+other.clearance+1000,id+': '+body.name+' clear of '+other.name);
      checked++;
    }
  }
  assert.ok(checked>=7,'every new body checked: '+checked);
});

test('a ship flown into an outer planet or a moon in another system is stopped by orbital protection',()=>{
  const cases=[['wayfarer','ice'],['proxima','ice'],['meridian_spur','ice'],['farpoint_relay','luna'],['crestfall_estate','desert']];
  for(const [id,look] of cases){
    const body=systemBodies(id).find(b=>b.look===look);
    assert.ok(body,id+' has a '+look+' body');
    const world=createWorld(id);seedSimRandom(world,5);world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
    addPilot(world,'p','Pilot','white-star-ranger');
    const pilot=world.pilots.get('p');
    const start={x:body.x,y:body.y+body.radius+body.clearance+900,z:body.z-1200};
    const aim=[body.x-start.x,body.y-start.y,body.z-start.z],length=Math.hypot(...aim);
    Object.assign(pilot,{docked:false,portId:null,...start,yaw:Math.atan2(aim[0],aim[2]),pitch:Math.asin(aim[1]/length),roll:0,vx:0,vy:0,vz:0,speed:0,legalId:'seat:p'});
    let low=Infinity,held=false;
    for(let t=0;t<60/DT;t++){
      setInput(world,'p',{seq:t+1,thrust:1,boost:true});tick(world,DT);
      low=Math.min(low,planetAltitude(pilot,[body]));held||=!!pilot.orbitHold;
    }
    assert.ok(low>=body.clearance-1,id+': '+body.name+' stays above its shell: lowest altitude '+Math.round(low));
    assert.ok(held,id+': '+body.name+' engaged orbital protection');
  }
});

test('canon systems keep only canon bodies, and extras are rare (owner 2026-12-05)',()=>{
  // (the "at most 5 systems with extra bodies" count below includes Centauri Prime's moon)
  assert.deepEqual(systemBodies('epsilon').map(b=>b.name),['Epsilon III']);
  assert.deepEqual(systemBodies('sol').map(b=>b.name),['Earth','Luna','Mars']);
  // Chapter 5.4 (docs/plans/chapters/ch5-season5.md): Centauri Prime gets one invented moon for the battle's shadow-hide.
  assert.deepEqual(systemBodies('centauri_prime').map(b=>b.id),['centauri_prime-primary','centauri_prime-moon']);
  for(const id of ['narn','minbar','brakir','markab','zhabar','vorlon_approach','vorlon_homeworld','zhadum'])assert.equal(systemBodies(id).length,1,id+' has only its primary');
  assert.ok(ids.filter(id=>id!=='sol'&&systemBodies(id).length>1).length<=6,'extra bodies stay the exception');
});

test('no gate axis points at any body, the primary included: 45 degrees to its centre and 30 to its edge, in every system',()=>{
  for(const id of ids)for(const body of systemBodies(id)){
    const gate=systemGate(id),a=gateAxisAngles(body,{...gate,x:gate.position[0],y:gate.position[1],z:gate.position[2]});
    assert.ok(a.centre>=BODY_RULE.gateAxisCentreDegrees && a.edge>=BODY_RULE.gateAxisEdgeDegrees,id+': '+body.name+' '+JSON.stringify(a));
  }
  // A body dead ahead of the gate is refused by the content rule.
  const bad={x:0,y:0,z:9000,radius:1000};assert.ok(gateAxisAngles(bad).edge<1);
});

test('every gate sits on a radius from the system centre, pointing outward along it, off the planets and the station, inside the boundary',()=>{
  for(const id of ids){
    const gate=systemGate(id),[x,y,z]=gate.position,reach=Math.hypot(x,y,z);
    assert.ok(gate.position&&Number.isFinite(gate.yaw),id+' has a gate pose');
    assert.ok(Math.abs(Math.hypot(Math.sin(gate.yaw)*reach-x,Math.cos(gate.yaw)*reach-z))<2,id+': the axis points outward along the radius');
    assert.ok(reach>2000&&reach<=3601&&reach<SYSTEM_RADIUS,id+': a reasonable flight from the station ('+Math.round(reach)+')');
    for(const body of systemBodies(id))assert.ok(Math.hypot(body.x-x,body.y-y,body.z-z)>body.radius+body.clearance+600,id+': the gate is clear of '+body.name);
    if(!systemNames[id])continue;// the restricted systems build their worlds in the server
    const world=createWorld(id);
    assert.deepEqual([world.gate.x,world.gate.y,world.gate.z,world.gate.yaw],[x,y,z,gate.yaw],id+': the world gate is the content pose');
    // Station lane: the inner axis out to 1500 m (the staging point and beyond) clears every port by its radius plus 300 m.
    const f=[Math.sin(gate.yaw),Math.cos(gate.yaw)];
    for(const port of world.sites.filter(site=>site.kind==='port')){
      const v=[port.x-x,port.y-y,port.z-z],t=Math.max(0,Math.min(1500,-(v[0]*f[0]+v[2]*f[1])));
      assert.ok(Math.hypot(v[0]+f[0]*t,v[1],v[2]+f[1]*t)>port.radius+300,id+': the inner axis clears '+port.name);
    }
  }
});

test('neighbouring systems do not dress the same extra bodies',()=>{
  const sig=id=>systemBodies(id).slice(1).map(body=>body.look).sort().join('+');
  const key=new Map(launch40.systems.map(system=>[system.key,system.id]));
  for(const [a,b] of launch40.edges){
    const x=key.get(a),y=key.get(b);
    if(sig(x))assert.notEqual(sig(x),sig(y),x+' and '+y+' look alike');
  }
});
