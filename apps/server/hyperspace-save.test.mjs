// Hyperspace trip state is transient (owner 2026-12-04): a save never carries a trip, and a seat saved on the lane (by this build or by
// an older one that wrote the whole trip) loads parked at the gate of the system it left from. SQLite only (Postgres stores the same JSON).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate,plotCourse,tickRegion} from '../../packages/sim/regional.mjs';
import {inHyper} from '../../packages/sim/hyperspace.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';

const step=1/30;
const fileOf=name=>fileURLToPath(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
const quiet=region=>{tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];};

function rewrite(name,change) {
  const database=new DatabaseSync(fileOf(name),{timeout:0});
  try {
    const payload=JSON.parse(database.prepare('SELECT payload FROM sortie WHERE id = 1').get().payload);
    change(payload);
    database.prepare('INSERT OR REPLACE INTO sortie (id,payload) VALUES (1,?)').run(JSON.stringify(payload));
  } finally {database.close();}
}

function flyToLane(region,id) {
  const world=region.get('epsilon'),pilot=world.pilots.get(id);
  assert.equal(plotCourse(world,id,{destination:'centauri_prime'}),true);
  placeAtSlot(world,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot),'on the lane');
  return pilot;
}

const seatsOf=name=>{
  const database=new DatabaseSync(fileOf(name),{timeout:0});
  try {
    const payload=JSON.parse(database.prepare('SELECT payload FROM sortie WHERE id = 1').get().payload);
    return {region:payload.hyper,seats:Object.values(payload.seats)};
  } finally {database.close();}
};

test('a save taken mid-transit carries no trip, and the seat loads at the departure gate, not on the lane',()=>{
  const name='hyper-save-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  try {
    assert.ok(save.join(region,'one',key,'Pilot','meridian-courier'));
    quiet(region);
    const pilot=flyToLane(region,'one');
    for(let i=0;i<30*10;i++)tickRegion(region,step);
    assert.ok(inHyper(pilot));
    save.commit(region);save.close();
    const written=seatsOf(name);
    assert.deepEqual(written.region.instances,{},'no instances are saved');
    assert.equal(JSON.stringify(written.seats).includes('"instance"'),false,'no trip state in a seat');
    assert.deepEqual(written.seats.map(seat=>seat.hyper),[{version:2,transient:true}]);
    save=openSortieSave(name);region=createRegion();save.restore(region);
    assert.ok(save.join(region,'two',key,'Pilot','meridian-courier'));
    const back=region.get('epsilon').pilots.get('two'),gate=region.get('epsilon').gate;
    assert.equal(inHyper(back),false);assert.equal(back.hyper,undefined);assert.equal(back.jump??null,null);
    assert.equal(locate(region,'two').systemId,'epsilon');
    assert.equal(back.docked,false);
    assert.ok(Math.hypot(back.x-gate.x,back.y-gate.y,back.z-gate.z)<1000,'parked near the gate it left from');
    quiet(region);
    for(let i=0;i<60;i++)tickRegion(region,step);
    assert.equal(Object.keys(region.hyper.instances).length,0);
  } finally {save.close();rmSync(fileOf(name),{force:true});}
});

test('a save written by an older build with the whole trip loads at the departure gate, and one with no hyperspace keys still loads',()=>{
  const name='hyper-old-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name),region=createRegion();
  try {
    assert.ok(save.join(region,'one',key,'Pilot','meridian-courier'));
    quiet(region);
    flyToLane(region,'one');
    save.commit(region);save.close();
    // The shape older builds wrote: a whole trip on the seat and the instance on the region.
    rewrite(name,payload=>{
      for(const seat of Object.values(payload.seats))seat.hyper={version:1,member:{s:5000,node:1,carry:0,rating:1,state:'lane',helm:'manual',lock:.5,traits:{currentBonus:.1}},
        instance:{id:'h1',route:['epsilon','beta_hydri','centauri_prime']},jump:{phase:'hyperspace'}};
      payload.hyper={version:1,nextId:7,instances:{h1:{id:'h1'}}};
    });
    save=openSortieSave(name);region=createRegion();save.restore(region);
    assert.ok(save.join(region,'two',key,'Pilot','meridian-courier'));
    let pilot=region.get('epsilon').pilots.get('two');
    assert.equal(inHyper(pilot),false);assert.equal(locate(region,'two').systemId,'epsilon');
    assert.equal(region.hyper.nextId>=7,true,'the id counter survives');
    assert.deepEqual(region.hyper.instances,{},'saved instances are not restored');
    save.close();
    rewrite(name,payload=>{delete payload.hyper;for(const seat of Object.values(payload.seats))delete seat.hyper;});
    save=openSortieSave(name);region=createRegion();save.restore(region);
    assert.ok(save.join(region,'three',key,'Pilot','meridian-courier'));
    pilot=region.get('epsilon').pilots.get('three');
    assert.equal(pilot.hyper,undefined);assert.equal(locate(region,'three').systemId,'epsilon');
    quiet(region);
    for(let i=0;i<30;i++)tickRegion(region,step);
  } finally {save.close();rmSync(fileOf(name),{force:true});}
});
