import assert from 'node:assert/strict';
import {test} from 'node:test';
import {currentGateLayout,gateLocal,gateLocalDir} from '../../packages/sim/gate-frame.mjs';
import {gatePair,repinPoint} from '../../packages/sim/gate-repin.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {savedGatePair} from './gate-facing-migration.mjs';
import {migrateRegion,migrateSave} from './save-migrations.mjs';
import {freshWorldSnapshot,openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';

const veil='outer_veil';
const overlap=[831,0,2864];
const [x,y,z]=overlap;
const {now:radialGate,legacy:legacyGate}=savedGatePair(veil);
const offset=gateLocal(radialGate,{x,y,z});
const oldPoint=[legacyGate.x+offset.x,legacyGate.y+offset.y,legacyGate.z+offset.z];
const gateSite=gate=>({...gate,id:'gate',kind:'gate'});
const positionOf=({x,y,z})=>[x,y,z];
const runAt=position=>({
  stage:'active',definitionId:'old-trip',definitionSnapshot:{
    id:'old-trip',version:1,nodes:{travel:{objective:{type:'travel',systemId:veil,position}}},
  },
});
const targetOf=run=>run.definitionSnapshot.nodes.travel.objective.position;

test('the same Outer Veil coordinate is preserved or moved according to its saved layout',()=>{
  assert.equal(legacyGate.x,1000,'use the original private approach offset');
  assert.deepEqual(repinPoint(veil,oldPoint,savedGatePair),overlap,'the migrated point is itself inside the overlap');
  const relocated=repinPoint(veil,overlap,savedGatePair);
  assert.ok(relocated,'inferring the source from coordinates alone would move the point again');
  const ship={x,y,z,vx:0,vy:0,vz:20,yaw:0,gateStage:{slot:1},jump:{phase:'charging'}};
  const alreadyMoved={...ship,gateMoved:true};
  const incomingWard={x:-5000,y:0,z:-5000,missionRoute:{destination:oldPoint},missionGateRun:{from:{x:oldPoint[0],y:oldPoint[1],z:oldPoint[2]}}};
  const raw={version:7,worlds:{[veil]:{sites:[gateSite(legacyGate)],traffic:[ship,alreadyMoved,incomingWard]}},
    seats:{
      legacy:{x,y,z,systemId:veil},
      current:{x,y,z,systemId:veil,gateLayout:currentGateLayout},
    }};
  migrateSave(raw);
  assert.deepEqual(positionOf(raw.seats.current),overlap);
  assert.deepEqual(positionOf(raw.seats.legacy).map(Math.round),relocated);
  assert.deepEqual(positionOf(alreadyMoved),overlap);
  assert.deepEqual(positionOf(ship).map(Math.round),relocated);
  const localVelocity=gateLocalDir(radialGate,ship.vx,ship.vy,ship.vz);
  assert.ok(Math.abs(localVelocity.x)<1e-6&&Math.abs(localVelocity.z-20)<1e-6);
  assert.equal(ship.gateStage,undefined);
  assert.equal(ship.jump,undefined);
  assert.deepEqual(positionOf(incomingWard),[-5000,0,-5000],'a ward away from the old gate retains its current position');
  assert.deepEqual(incomingWard.missionRoute.destination,overlap);
  assert.deepEqual(positionOf(incomingWard.missionGateRun.from),overlap);
  const saved=structuredClone(raw);
  migrateSave(raw);
  assert.deepEqual(raw,saved,'second pass preserves offline seats and ships');
});

test('older v7 radial gate sites and ambiguous unmarked seats both keep their positions',()=>{
  for(const systemId of [veil,'epsilon']){
    const {now}=gatePair(systemId);
    const seat={systemId,x:now.x,y:now.y,z:now.z};
    const ship={...seat};
    const raw={version:7,worlds:{[systemId]:{sites:[gateSite(now)],traffic:[ship]}},seats:{s:seat}};
    migrateSave(raw);
    assert.deepEqual(positionOf(seat),positionOf(now));
    assert.deepEqual(positionOf(ship),positionOf(now));
    assert.equal(seat.gateLayout,currentGateLayout);
  }
  const raw={version:7,seats:{unknown:{x,y,z,systemId:veil}}};
  migrateSave(raw);
  assert.deepEqual(positionOf(raw.seats.unknown),overlap);
  assert.equal(raw.seats.unknown.gateLayout,'unknown');
  const saved=structuredClone(raw);
  migrateSave(raw);
  assert.deepEqual(raw,saved);
});

test('pinned legacy runs move once and current or previously migrated runs keep overlapping coordinates',()=>{
  const legacy=runAt(oldPoint),current={...runAt(overlap),gateLayout:currentGateLayout};
  legacy.groups={guard:{systemId:veil,config:{systemId:veil,position:oldPoint}}};
  legacy.waves=[{group:'guard',position:oldPoint}];
  const raw={version:7,worlds:{[veil]:{sites:[gateSite(legacyGate)]}},missionGraph:{runs:[legacy,current]}};
  migrateSave(raw);
  const region=createRegion();region.missionGraph=raw.missionGraph;
  migrateRegion(region);
  assert.deepEqual(targetOf(legacy),overlap);
  assert.deepEqual(targetOf(current),overlap);
  assert.deepEqual(legacy.groups.guard.config.position,overlap);
  assert.deepEqual(legacy.waves[0].position,overlap);
  assert.equal(legacy.gateLayout,currentGateLayout);
  const graph=structuredClone(raw.missionGraph);
  migrateRegion(region);
  assert.deepEqual(region.missionGraph,graph);

  const previouslyMigrated=runAt(overlap);
  const oldBuild={version:7,appliedMigrations:['2026-12-05-gate-facing-runs'],missionGraph:{runs:[previouslyMigrated]}};
  migrateSave(oldBuild);
  region.missionGraph=oldBuild.missionGraph;
  migrateRegion(region);
  assert.deepEqual(targetOf(previouslyMigrated),overlap);
});

test('early v7 Outer Veil saves use the pre-offset axial gate as their origin',()=>{
  const earlierGate={...legacyGate,x:0};
  const earlierPoint=[offset.x,earlierGate.y+offset.y,earlierGate.z+offset.z];
  const seat={x:earlierPoint[0],y:earlierPoint[1],z:earlierPoint[2],systemId:veil};
  const run=runAt(earlierPoint);
  const raw={version:7,worlds:{[veil]:{sites:[gateSite(earlierGate)]}},seats:{s:seat},missionGraph:{runs:[run]}};
  migrateSave(raw);
  assert.deepEqual(positionOf(seat).map(Math.round),overlap);
  assert.deepEqual(targetOf(run),overlap);
  const saved=structuredClone(raw);
  migrateSave(raw);
  assert.deepEqual(raw,saved);
});

test('a fresh v7 campaign marks its worlds and current flight survives its first restart',()=>{
  const first=freshWorldSnapshot();
  assert.equal(first.version,7);
  assert.equal(first.worlds.epsilon.gateLayout,currentGateLayout);
  const key=saveSeatKey('90'.repeat(32));
  const region=createRegion();
  const save=openMemoryPilotCampaign('gate-frame-test',first,()=>{});
  let payload;
  try{
    save.restore(region);
    assert.ok(save.join(region,'p',key,'Gate test','meridian-courier'));
    const pilot=region.get('epsilon').pilots.get('p'),point=positionOf(gatePair('epsilon').now);
    Object.assign(pilot,{x:point[0],y:point[1],z:point[2],docked:false,portId:null});
    payload=structuredClone(save.snapshot(region));
    assert.equal(payload.seats[key].gateLayout,currentGateLayout);
    assert.deepEqual(positionOf(payload.seats[key]),point);
  }finally{save.close();}
  const restarted=createRegion();
  const again=openMemoryPilotCampaign('gate-frame-test',payload,()=>{});
  try{
    again.restore(restarted);
    assert.ok(again.join(restarted,'p',key,'Gate test','meridian-courier'));
    const pilot=restarted.get('epsilon').pilots.get('p');
    assert.deepEqual(positionOf(pilot),positionOf(gatePair('epsilon').now));
    assert.deepEqual(gateLocal(restarted.get('epsilon').gate,pilot),{x:0,y:0,z:0});
  }finally{again.close();}
});
