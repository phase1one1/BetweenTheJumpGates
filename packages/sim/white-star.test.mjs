import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,snapshot} from './flight.mjs';
import {describeLoadout,replacementFit,retrofitOffers,shipSales} from './flight-content.mjs';
import {fireMount,launchFrame} from './flight-combat.mjs';
import {rangerFitId} from './white-star.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {serviceOrder} from './port-services.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullOffset} from './capital-hulls.mjs';
import {hyperFactorsOfFit} from './hyperspace.mjs';
import {hullPerformance} from './npc-performance.mjs';
import {fleetFits} from './fleet-roster.mjs';

test('White Star player and NPC share the faster normal-space hull and retain its hyperspace trim',()=>{
  const fit=describeLoadout(rangerFitId);
  assert.ok(hullPerformance(fit.hullId).speedLimit>hullPerformance('vorlon-fighter').speedLimit);
  assert.equal(hyperFactorsOfFit(fit).trim,Math.sqrt(350/250));
  assert.deepEqual(fleetFits[fit.hullId].battery[0].offset,fit.primary.offset);
  const frames=retrofitOffers(fit.hullId);
  assert.equal(frames.length,4);
  for(const {support,offset} of frames){
    const [x,y]=hullOffset(fit.hullId,[14.421222,-.450731]);
    assert.ok(Math.abs(Math.abs(support.hullContact[0])-x)<1e-8);
    assert.ok(Math.abs(support.hullContact[1]-y)<1e-8);
    assert.ok(Math.abs(Math.abs(offset[0])-x-support.surveyClearanceM)<1e-8);
    assert.ok(Math.abs(offset[2]+support.receiverOffset[2]-support.receiver[2])<1e-8);
  }
});

test('Ranger command can be claimed once by either qualifying branch, and never bought from ordinary stock',()=>{
  const sale=shipSales.find(s=>s.hullId==='white-star');
  // 5.3 Objects at Rest is the live branch; receipts of the retired 'What peace costs' mission (campaign-peace) in saves still qualify.
  for(const [missionId,choice] of [['ch5-objects-at-rest','who'],['campaign-peace','open'],['campaign-peace','private']]){
    const world=createWorld('minbar');
    addPilot(world,'pilot','Ranger');
    const p=world.pilots.get('pilot'),a=p.account;
    Object.assign(p,{docked:true,portId:'minbar-port'});
    let id=0;
    const send=(action,extra)=>serviceOrder(p,{id:++id,action,...extra},world);
    a.credits=5000;
    send('claimRangerCommission');
    assert.equal(a.rangerCommissionClaimed,undefined);
    a.missionReceipts=[{missionId,outcome:'success',choices:['bought']}];
    send('claimRangerCommission');
    assert.equal(a.rangerCommissionClaimed,undefined);
    a.missionReceipts=[{missionId,outcome:'success',choices:[choice]}];
    assert.equal(eligibleSale(p,sale),false);
    for(const action of ['buyFleetHull','purchaseHull','tradeHull'])send(action,{hullId:'white-star'});
    assert.equal(p.hullId,'meridian');assert.ok(!a.parkedShips?.length);
    a.localHeat={minbar:2};send('claimRangerCommission');
    assert.equal(a.rangerCommissionClaimed,undefined);
    a.localHeat={};send('claimRangerCommission');send('claimRangerCommission');
    assert.equal(a.parkedShips.length,1);assert.equal(a.parkedShips[0].loadoutId,rangerFitId);
    assert.equal(a.credits,5000);assert.equal(p.hullId,'meridian');
    send('switchHull',{shipId:a.parkedShips[0].id});
    assert.equal(p.hullId,'white-star');assert.equal(a.parkedShips[0].loadoutId,'meridian-courier');
  }
});

test('forward beam and four pulses launch from their model sockets and refits preserve untouched emitters',()=>{
  const fit=describeLoadout(rangerFitId),world=createWorld();
  addPilot(world,'ranger','Ranger',fit.id);
  const p=world.pilots.get('ranger');
  Object.assign(p,{x:5300,y:1500,z:2400,yaw:.43,pitch:.18,roll:-.27});
  fireMount(world,p,'primary',1/30);fireMount(world,p,'secondary',1/30);
  const shots=snapshot(world).shots;
  assert.equal(shots.length,5);
  const muzzles=[[0,-1,29.8],[-2,2.4,22],[2,2.4,22],[-14,-.2,7],[14,-.2,7]].map(offset=>hullOffset(p.hullId,offset));
  assert.equal(shots[0].weaponId,'rangerNeutron');
  for(const [i,shot] of shots.entries()){
    const origin=launchFrame(p,muzzles[i]);
    assert.deepEqual(shot.muzzle,muzzles[i]);
    assert.deepEqual([shot.x,shot.y,shot.z],[origin.x,origin.y,origin.z]);
  }
  const changed=replacementFit(fit,'defenseLaser','starboard-forward');
  assert.equal(fit.weaponGroups.secondary.filter(w=>w.pointDefense).map(w=>w.mountId).join(),'dorsal-turret','stock fit carries a dorsal point-defence laser');
  const equipped=replacementFit(changed,'defenseLaser','ventral-turret');
  const swapped=replacementFit(equipped,'pulseHead','neutron-beam');
  assert.equal(swapped.weaponGroups.secondary.filter(w=>w.id==='rangerFusion').length,3);
  assert.equal(swapped.weaponGroups.secondary.filter(w=>w.pointDefense).length,3);
  assert.equal(describeLoadout(swapped.id),swapped);
  const boxes=shipBoxes(p);
  assert.equal(shipBoxes({kind:'escort',hullId:p.hullId}),boxes);
  const hit=(...point)=>{
    const [x,y,z]=hullOffset(p.hullId,point);
    return boxes.some(b=>Math.abs(b.x-x)<=b.hx && Math.abs(b.y-y)<=b.hy && Math.abs(b.z-z)<=b.hz);
  };
  assert.ok(hit(14,-.6,6) && hit(0,.4,29.4) && hit(-2.9,0,-29));
  assert.ok(!hit(7,0,4) && !hit(0,0,-28));
});
