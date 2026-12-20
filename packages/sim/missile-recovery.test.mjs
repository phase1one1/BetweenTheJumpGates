import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {describeLoadout,isWeaponMount,replacementFit} from './flight-content.mjs';
import {createDrone} from './loadout-swap.mjs';
import {mountControl} from './mount-controls.mjs';
import {activeSecondaryId} from './secondary-select.mjs';
import {boardShip} from './ship-shop.mjs';

const dt=1/30;

function range(fit){
  const world=createWorld();
  const target=createDrone('target','Range target',3100,2300,-12450,100000,60);
  Object.assign(world,{traffic:[],ambientTraffic:[],targets:[target]});
  addPilot(world,'p','Range pilot',fit.id);
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:3100,y:2300,z:-13300,docked:false,portId:null});
  const launches=[];
  const seen=new WeakSet();
  const step=(input={kinetic:true})=>{
    setInput(world,pilot.id,{seq:pilot.seq+1,...input});
    tick(world,dt);
    for(const shot of world.shots){
      if(shot.ownerId!==pilot.id||shot.kind!=='missile'||seen.has(shot))continue;
      seen.add(shot);
      const activeFit=describeLoadout(pilot.loadoutId);
      const weapon=activeFit.weaponGroups.secondary.find(w=>w.mountId===shot.mountId);
      launches.push({tick:world.tick,shot,cooldown:mountControl(pilot,activeFit,weapon).cooldown});
    }
  };
  const waitForLaunches=(count,input)=>{
    for(let i=0;i<300&&launches.length<count;i++)step(input);
    assert.equal(launches.length,count,'expected missile launch within ten seconds');
  };
  return {world,pilot,launches,step,waitForLaunches};
}

function novaWith(...outfits){
  let fit=describeLoadout('nova-fleet');
  const mounts=fit.hull.mounts.filter(isWeaponMount);
  for(const [i,outfit] of outfits.entries()){
    fit=replacementFit(fit,outfit,mounts[i].id);
    assert.ok(fit,'refit accepts '+outfit);
  }
  return fit;
}

test('extra Anvils rotate and increase reserves at the two-rack launch cadence',()=>{
  const firstLaunches=(outfits,count)=>{
    const rig=range(novaWith(...outfits));
    rig.waitForLaunches(count);
    return rig.launches;
  };
  const single=firstLaunches(['heavyLauncher'],2);
  const twin=firstLaunches(Array(2).fill('heavyLauncher'),4);
  const stack=firstLaunches(Array(4).fill('heavyLauncher'),4);
  assert.ok(single[1].tick>twin[1].tick,'the twin retains a faster follow-up');
  assert.deepEqual(stack.map(s=>s.tick),twin.map(s=>s.tick));
  assert.equal(new Set(stack.map(s=>s.shot.mountId)).size,4,'all four physical tubes launch');
});

test('stock Sun-Hawk retains its alternating twin launch cooldown',()=>{
  const rig=range(describeLoadout('sun-hawk-warship'));
  rig.waitForLaunches(4);
  const [first,second,third,fourth]=rig.launches;
  assert.notEqual(first.shot.mountId,second.shot.mountId);
  assert.equal(first.shot.mountId,third.shot.mountId);
  assert.equal(second.shot.mountId,fourth.shot.mountId);
  const gap=(second.tick-first.tick)*dt;
  assert.ok(gap>=first.cooldown/2 && gap<first.cooldown/2+dt+1e-9,'the second tube launches after half a rack cycle');
});

test('cycling to another missile type and releasing the trigger cannot bypass recovery',()=>{
  const fit=novaWith('heavyLauncher','mediumLauncher');
  const rig=range(fit);
  assert.equal(activeSecondaryId(rig.pilot,fit),'heavyGuided');
  rig.waitForLaunches(1);
  const [first]=rig.launches;
  rig.step({cycleSecondary:true,kinetic:false});
  assert.equal(activeSecondaryId(rig.pilot,fit),'mediumGuided');
  const medium=fit.weaponGroups.secondary.find(w=>w.id==='mediumGuided');
  const control=mountControl(rig.pilot,fit,medium);
  while((rig.world.tick-first.tick+1)*dt<first.cooldown/2)rig.step();
  assert.equal(control.lockProgress,1,'can lock during recovery');
  assert.equal(control.ammo,medium.rounds,'waiting consumes no rounds');
  assert.equal(rig.launches.length,1);
  rig.waitForLaunches(2);
  assert.equal(rig.launches[1].shot.weaponId,'mediumGuided');
  assert.equal(control.ammo,medium.rounds-1);
});

test('a side-mounted launcher shares recovery with the bow launcher',()=>{
  let fit=describeLoadout('caravan-hauler');
  const side=fit.hull.mounts.find(m=>m.id==='broadside-starboard-1');
  fit=replacementFit(fit,'heavyLauncher','bow-gun');
  fit=replacementFit(fit,'mediumLauncher',side.id);
  const rig=range(fit);
  rig.waitForLaunches(1);
  const [first]=rig.launches;
  assert.equal(first.shot.mountId,'bow-gun');
  rig.step({cycleSecondary:true,kinetic:false});
  rig.waitForLaunches(2);
  const [,second]=rig.launches;
  assert.equal(second.shot.mountId,side.id);
  assert.equal(second.shot.lockId,'target','it locks the ship ahead');
  assert.ok((second.tick-first.tick)*dt>=first.cooldown/2-1e-9,'the side mount cannot fire early');
});

test('boarding another owned ship of the same class clears the previous ship’s recovery',()=>{
  const fit=novaWith('heavyLauncher','mediumLauncher');
  const rig=range(fit);
  rig.waitForLaunches(1);
  const [first]=rig.launches;
  const parked={id:'other-nova',loadoutId:fit.id};
  rig.pilot.account.parkedShips=[parked];
  assert.ok(boardShip(rig.pilot,parked).fit);
  rig.step({cycleSecondary:true});
  rig.waitForLaunches(2);
  const [,second]=rig.launches;
  assert.equal(second.shot.weaponId,'mediumGuided');
  assert.ok((second.tick-first.tick)*dt<first.cooldown/2,'the new ship is ready to launch');
});
