import {gateEntrance,gateActivationRange,gateSpeedLimit} from './jump-timing.mjs';
import {stationOrigin} from './station-bodies.mjs';
import {gateLocal} from './gate-frame.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,interactionPoint,interactionRadius,setInput,tick,withinSiteRange} from './flight.mjs';
import {requestJump,createRegion} from './regional.mjs';

test('the published approach envelope accepts docking and jumping before the old boundary',()=>{
 for(const id of ['station','surface']){
   const w=createWorld(),site=w.sites.find(s=>s.id===id);
   addPilot(w,'ship','Shuttle');
   const p=w.pilots.get('ship');
   const center=interactionPoint(site);
   Object.assign(p,{x:center.x,y:center.y+interactionRadius(site)-1,z:center.z});
   assert.ok(Math.abs(p.y-site.y)>site.radius && withinSiteRange(p,site));
   setInput(w,'ship',{seq:1,interact:true});tick(w,1/30);
   assert.equal(p.portId,id);
 }
 const r=createRegion(),w=r.get('epsilon');addPilot(w,'ship','Shuttle');
 const p=w.pilots.get('ship'),g=w.gate;
 const mouth=gateEntrance(g);
 Object.assign(p,{x:mouth.x,y:mouth.y,z:mouth.z-gateActivationRange-1});
 // Jump travel UX: a jump may be requested at any range and speed; the ship brakes and flies itself to the
 // staging slot, so range and speed no longer gate the request (they still gate joining a wing jump).
 requestJump(w,'ship',{destination:'new_harbor'});assert.equal(p.gateStage.destination,'new_harbor');assert.ok(!p.jump);
 p.gateStage=null;p.z=mouth.z-gateActivationRange;p.speed=gateSpeedLimit+1;
 requestJump(w,'ship',{destination:'new_harbor'});assert.equal(p.gateStage.destination,'new_harbor');
 p.gateStage=null;p.speed=gateSpeedLimit;
 requestJump(w,'ship',{destination:'new_harbor'});assert.equal(p.gateStage.destination,'new_harbor');
});

test('the station center lies directly ahead of the entrance in every public system',()=>{
 for(const world of createRegion().values()){
   const site=world.sites.find(s=>s.kind==='port' && !s.surface);
   if(!site)continue; // Coriana is a planet-only landing field with no station
   const center=stationOrigin(site,world.systemId==='epsilon');
   const mouth=gateEntrance(world.gate);
   // Gates are turned off the station (gate phase 2): in the gate's own frame the station is on the inner side of the entrance and
   // roughly ahead of it (well inside the throat's reach laterally), never beside or behind it.
   const at=gateLocal(world.gate,center),entry=gateLocal(world.gate,mouth);
   assert.ok(at.z<entry.z,world.systemId+' station is on the inner side of the entrance');
   assert.ok(Math.abs(at.x)<at.z*-.4,world.systemId+' station is ahead of the entrance, not off to the side: '+Math.round(at.x));
 }
});

test('orbital and surface docking accept 50 m/s and reject a faster approach',()=>{
  for(const id of ['station','surface'])for(const speed of [50,51]){
    const world=createWorld(),site=world.sites.find(s=>s.id===id);
    addPilot(world,'ship','Shuttle');
    const pilot=world.pilots.get('ship');
    const center=interactionPoint(site);
    Object.assign(pilot,{x:center.x,y:center.y+interactionRadius(site)-5,z:center.z,vz:speed,speed,flightAssist:false});
    setInput(world,'ship',{seq:1,interact:true,flightAssist:false});
    tick(world,.001);
    assert.equal(pilot.docked,speed===50);
  }
});

test('orbital clearance is symmetric about the rendered center and release starts outside it',()=>{
  for(const id of ['epsilon','new_harbor','minbar']){
    const world=createWorld(id),site=world.sites.find(s=>s.kind==='port'&&!s.surface);
    const center=stationOrigin(site,id==='epsilon'),range=interactionRadius(site);
    for(const axis of ['x','y','z'])for(const sign of [-1,1]){
      assert.ok(withinSiteRange({...center,[axis]:center[axis]+sign*(range-1)},site),id);
      assert.equal(withinSiteRange({...center,[axis]:center[axis]+sign*(range+1)},site),false,id);
    }
    addPilot(world,'guest','Guest');
    const pilot=world.pilots.get('guest');
    Object.assign(pilot,{...center,z:center.z-range+1});
    setInput(world,'guest',{seq:1,interact:true});tick(world,1/30);
    assert.equal(pilot.portId,site.id);
    setInput(world,'guest',{seq:2,interact:false});tick(world,1/30);
    setInput(world,'guest',{seq:3,interact:true});tick(world,1/30);
    assert.ok(!pilot.docked && !withinSiteRange(pilot,site),id);
  }
});
