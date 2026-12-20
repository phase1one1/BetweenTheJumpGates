import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {stationBodies,stationOrigin} from './station-bodies.mjs';
import {designBoxes,orientBoxes,portYaw,ENVELOPE_EXTENTS,HERO_BOXES,portShift} from './station-envelopes.mjs';
import {STATION_DESIGNS,stationDesignIds,KIT_ARCHETYPES} from './station-designs.mjs';
import {hullBound,hullDistance} from './compound-sweep.mjs';
import {gateLocal} from './gate-frame.mjs';
import {gateEntrance} from './jump-timing.mjs';
import {approachDepth,throatRadius} from './gate-lane.mjs';

// Real content, real entry points: every public system's world, its real port site, gate and collision bodies. The
// restricted ports (Vorlon, Z'ha'dum, haven) are built by apps/server/restricted-systems.mjs and checked in its own test.
const designed=id=>KIT_ARCHETYPES.includes(STATION_DESIGNS[id]?.archetype);
const worlds=()=>[...createRegion().values()].filter(w=>w.sites.some(s=>s.kind==='port'&&!s.surface&&designed(s.id)));
const bodyOf=(world,site)=>stationBodies(world).find(b=>b.id===site.id);
const BERTH_CLEARANCE=20;// metres from the berth point to the nearest hull box (today's models stand 59 m off)
const GATE_MARGIN=200;// beyond the gate lane's approach reach and the hull radius
const STANDARD_BOUND=320,HERO_BOUND=480;// hullBound of today's largest port; heroes may grow (owner 2026-12-05) but not past this

test('every redesigned orbital port in a public system has finite, positive boxes built from its design',()=>{
  const seen=new Set();
  for(const world of worlds()){
    const site=world.sites.find(s=>s.kind==='port'&&!s.surface),body=bodyOf(world,site);
    assert.ok(body&&body.boxes.length>=2,site.id);
    assert.equal(body.boxes.length,orientBoxes(designBoxes(site.id),site.departure).length,site.id+' uses the design boxes, not the old regional ones');
    for(const b of body.boxes){
      for(const k of ['x','y','z','hx','hy','hz','yaw','pitch','roll'])assert.ok(Number.isFinite(b[k]),site.id+' '+k);
      assert.ok(b.hx>0&&b.hy>0&&b.hz>0,site.id);
    }
    assert.strictEqual(stationBodies(world).find(x=>x.id===site.id).boxes,body.boxes,'box arrays keep their identity between calls');
    seen.add(site.id);
  }
  assert.ok(seen.size>=30,'public orbital ports checked: '+seen.size);
});

test('every kit-archetype port has a design envelope; the table covers all but plain spindles',()=>{
  for(const id of stationDesignIds().filter(designed)){
    assert.ok(designBoxes(id)?.length,id);
    const d=STATION_DESIGNS[id];
    if(d.archetype!=='spindle'||d.hero)assert.ok(ENVELOPE_EXTENTS[id],id+' needs measured extents');
  }
  for(const id of Object.keys(ENVELOPE_EXTENTS))assert.ok(designed(id),id+' is not a kit-archetype port');
  for(const id of Object.keys(HERO_BOXES))assert.ok(STATION_DESIGNS[id]?.heroBuilder,id+' fitted boxes belong to a hero with a builder');
});

test('the boxes cover the measured model extents and do not overshoot them',()=>{
  for(const [id,E] of Object.entries(ENVELOPE_EXTENTS)){
    const boxes=designBoxes(id);let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
    for(const b of boxes){
      const c=Math.abs(Math.cos(b.roll)),s=Math.abs(Math.sin(b.roll)),cy=Math.abs(Math.cos(b.yaw)),sy=Math.abs(Math.sin(b.yaw));
      const ex=c*b.hx+s*b.hy,ey=s*b.hx+c*b.hy,hx=cy*ex+sy*b.hz,hz=sy*ex+cy*b.hz;
      for(const [k,v,e] of [[0,b.x,hx],[1,b.y,ey],[2,b.z,hz]]){lo[k]=Math.min(lo[k],v-e);hi[k]=Math.max(hi[k],v+e);}
    }
    const shift=portShift(id),want=[[E[0],E[1]],[E[2],E[3]],[E[4]-shift,E[5]-shift]];
    for(let k=0;k<3;k++){
      assert.ok(lo[k]<=want[k][0]+6&&hi[k]>=want[k][1]-6,id+' boxes cover axis '+k);
      assert.ok(lo[k]>=want[k][0]-80&&hi[k]<=want[k][1]+80,id+' boxes stay near the model on axis '+k);
    }
  }
});

test('envelope: standard ports stay inside today\'s largest port, heroes inside the hero allowance',()=>{
  for(const id of stationDesignIds().filter(designed)){
    const bound=hullBound(designBoxes(id));
    assert.ok(bound<=(STATION_DESIGNS[id].hero?HERO_BOUND:STANDARD_BOUND),id+' hull bound '+Math.round(bound));
  }
});

test('berth: the hull stands clear of the berth point, and the front half of the approach sphere is open',()=>{
  for(const world of worlds()){
    const site=world.sites.find(s=>s.kind==='port'&&!s.surface),body=bodyOf(world,site),pose={x:body.x,y:body.y,z:body.z,yaw:0,pitch:0,roll:0};
    assert.ok(Math.abs(site.departure[0])<1e-9&&Math.abs(site.departure[1])<1e-9,site.id+' departure runs along Z');
    const berth=hullDistance(pose,site,body.boxes);
    assert.ok(berth>=BERTH_CLEARANCE,site.id+' berth point is '+berth.toFixed(1)+' m from the hull');
    // Sample the half of the approach sphere that faces the departure: ships arrive and leave through it.
    const dir=site.departure;let worst=1e9;
    for(let i=0;i<120;i++){
      const a=i*2.399963,z=1-(i+.5)/120,r=Math.sqrt(1-z*z),v=[r*Math.cos(a),r*Math.sin(a),z];// even points on a sphere
      if(v[0]*dir[0]+v[1]*dir[1]+v[2]*dir[2]<0)continue;
      worst=Math.min(worst,hullDistance(pose,{x:site.x+v[0]*site.radius,y:site.y+v[1]*site.radius,z:site.z+v[2]*site.radius},body.boxes));
    }
    assert.ok(worst>0,site.id+' hull reaches into the open half of the approach sphere');
  }
});

test('gate lane: the gate axis, from the staging ring out to the approach reach, clears every station',()=>{
  for(const world of worlds()){
    const site=world.sites.find(s=>s.kind==='port'&&!s.surface),body=bodyOf(world,site),gate=world.gate;
    const origin=stationOrigin(site,false),local=gateLocal(gate,origin);
    // The station sits on the gate axis, inside the gate: its far end must stay behind the lane's reach plus the margin.
    const nearest=-local.z-hullBound(body.boxes);
    assert.ok(nearest>=approachDepth+GATE_MARGIN,world.systemId+': the station reaches '+Math.round(nearest)+' m from the gate, lane needs '+(approachDepth+GATE_MARGIN));
    // And no box touches the throat cylinder (radius throatRadius) within the approach depth.
    for(const b of body.boxes){
      const c=gateLocal(gate,{x:body.x+b.x,y:body.y+b.y,z:body.z+b.z}),reach=Math.hypot(b.hx,b.hy,b.hz);
      assert.ok(c.z+reach<-approachDepth||Math.hypot(c.x,c.y)-reach>throatRadius,world.systemId+' box in the gate lane');
    }
  }
});

test('Minbar’s oblique crystal tips clear the gate mouth and the whole final approach to Yedor',()=>{
  const world=createRegion().get('minbar'),site=world.sites.find(s=>s.id==='minbar-port'),body=bodyOf(world,site);
  assert.ok(hullDistance(body,gateEntrance(world.gate),body.boxes)>=1800);
  // Follow the published departure in reverse, from the edge of the real docking
  // sphere to the berth. The approach must not slip between disconnected boxes.
  for(let d=site.radius;d>=0;d-=1){
    const point={x:site.x+d*site.departure[0],y:site.y+d*site.departure[1],z:site.z+d*site.departure[2]};
    assert.ok(hullDistance(body,point,body.boxes)>=BERTH_CLEARANCE,'Yedor: obstruction '+d+' m before the berth');
  }
});

test('departure along -Z turns the box frame by a half turn and mirrors the rolls; other headings are refused',()=>{
  const boxes=[{x:10,y:2,z:30,hx:1,hy:2,hz:3,yaw:.5,pitch:0,roll:.4}];
  const turned=orientBoxes(boxes,[0,0,-1])[0];
  assert.deepEqual([turned.x,turned.y,turned.z,turned.roll,turned.yaw],[-10,2,-30,-.4,.5]);
  assert.strictEqual(orientBoxes(boxes,[0,0,1]),boxes);
  assert.throws(()=>orientBoxes(boxes,[.7,0,-.7]));
  assert.equal(portYaw([0,0,-1]),Math.PI);assert.equal(portYaw([0,0,1]),0);
});
