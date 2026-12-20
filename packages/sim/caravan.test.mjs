import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {describeLoadout,resolvePilotLoadout,shipSales} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {commodityRows} from './commodity-market.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {broadsideMounts,caravanCentre,caravanFitId,caravanPrice,caravanScale} from './caravan.mjs';

// Real content: the Babylon 5 shipyard and outfitter ('station'), real markets and the real flight tick.
function buyCaravan(systemId='epsilon',portId='station'){
  const world=createWorld(systemId);addPilot(world,'hauler','Hauler');
  const p=world.pilots.get('hauler'),a=p.account;
  Object.assign(p,{docked:true,portId});a.credits=10000;
  let id=0;const send=(action,extra)=>serviceOrder(p,{id:++id,action,...extra},world);
  send('buyFleetHull',{hullId:'caravan'});
  return {world,p,a,send};
}
const sideIds=new Set(broadsideMounts.map(m=>m.id)),sideGuns=fit=>fit.weaponGroups.primary.filter(w=>sideIds.has(w.mountId));
function undock(p,x=4500,z=4500){Object.assign(p,{docked:false,x,y:0,z,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});}

test('the Caravan is sold at human yards only and arrives with a big hold and a point-defense turret',()=>{
  const {p,a,send}=buyCaravan();
  assert.equal(a.credits,10000-caravanPrice,a.receipt);
  const parked=a.parkedShips.find(ship=>ship.loadoutId===caravanFitId);
  assert.ok(parked,a.receipt);
  send('switchHull',{shipId:parked.id});
  assert.equal(p.hullId,'caravan',a.receipt);
  assert.equal(p.cargoCapacity,160);
  const fit=resolvePilotLoadout(p);
  assert.deepEqual([fit.primary.mountId,fit.fit.find(f=>f.mount==='bow-gun').outfit],['bow-gun','laserHead']);
  assert.deepEqual(fit.weaponGroups.secondary.map(w=>[w.mountId,!!w.pointDefense]),[['dorsal-turret',true]]);
  assert.equal(sideGuns(fit).length,0,'side hardpoints are empty at purchase');
  assert.equal(fit.hull.mounts.filter(m=>sideIds.has(m.id)).length,6);
  const sale=shipSales.find(s=>s.hullId==='caravan');
  for(const [portId,sold] of [['station',true],['harbor',true],['sol-port',true],['carthage_reach-port',true],['spur',false],['narn-port',false],['minbar-port',false],['centauri_prime-port',false]])
    assert.equal(eligibleSale({...p,portId},sale),sold,portId);
  const alien=buyCaravan('narn','narn-port');
  assert.equal(alien.a.credits,10000);assert.ok(!alien.a.parkedShips?.length);
});

test('a hold run between good ports clears more than 1,000 cr and the 160-unit hold is enforced',()=>{
  const {p,a,send,world}=buyCaravan('carthage_reach','carthage_reach-port');
  send('switchHull',{shipId:a.parkedShips.at(-1).id});
  assert.equal(p.hullId,'caravan');
  const start=a.credits;
  const quote=(portId,id)=>commodityRows(portId,world.marketStock?.[portId]).find(r=>r.id===id);
  let row=quote('carthage_reach-port','pressure-seals');
  a.commodityCargo={'machine-spares':60}; // 120 of the 160 hold units
  send('buyCommodity',{commodityId:'pressure-seals',quantity:41,portId:p.portId,stock:row.stock});
  assert.equal(a.crates??0,0,'41 units do not fit');
  send('buyCommodity',{commodityId:'pressure-seals',quantity:40,portId:p.portId,stock:row.stock});
  assert.equal(a.crates,40,a.receipt);
  // Fly the hold to Sigma 957 (a separate system world, as on a real jump).
  p.portId='sigma_957-port';
  const destination=createWorld('sigma_957');
  row=commodityRows('sigma_957-port').find(r=>r.id==='pressure-seals');
  serviceOrder(p,{id:a.lastOrder+1,action:'sellCommodity',commodityId:'pressure-seals',quantity:40,portId:p.portId,stock:row.stock},destination);
  assert.equal(a.crates,0,a.receipt);
  assert.ok(a.credits-start>1000,'profit '+(a.credits-start));
});

function gunship(){
  const c=buyCaravan();
  c.send('switchHull',{shipId:c.a.parkedShips.at(-1).id});
  for(const {id} of broadsideMounts)c.send('buyOutfit',{outfitId:'pulseHead',mountId:id});
  return c;
}

test('six side hardpoints take guns from the outfitter within the fitting mass',()=>{
  const {p,a}=gunship();
  const fit=resolvePilotLoadout(p);
  assert.deepEqual(sideGuns(fit).map(w=>w.mountId).sort(),broadsideMounts.map(m=>m.id).sort(),a.receipt);
  assert.ok(fit.massKg<=fit.hull.outfitMassKg);
  assert.equal(describeLoadout(fit.id).id,fit.id,'the fitted id resolves (save/reload safe)');
  assert.equal(a.credits,10000-caravanPrice-6*60);
});

test('the hardpoint-retrofit frame also fits the Caravan, beside six side guns',()=>{
  const {p,a,send}=gunship();
  send('installRetrofit',{optionId:'gun',expectedShipId:a.activeShipId,expectedShipGeneration:a.activeShipGeneration,expectedRevision:0});
  assert.equal(a.activeRetrofit?.mountId,'retrofit-caravan-ventral',a.receipt);
  const fit=resolvePilotLoadout(p);
  assert.ok(fit.retrofitMount && sideGuns(fit).length===6,'frame added, side guns kept');
});

const step=(c,seq,input={})=>{setInput(c.world,c.p.id,{seq,...input});tick(c.world,1/30);};

test('both rows of bought side guns hit the ship ahead and ignore the selected ship abeam',()=>{
  const c=gunship();undock(c.p);
  const at=(id,x,z)=>createDrone(id,id,4500+x,0,4500+z,1e6,30),ahead=at('ahead',0,600),abeam=at('abeam',-450,0);
  const health=d=>d.shield+d.armor+d.hull;
  c.world.targets=[ahead,abeam];
  const start=[health(ahead),health(abeam)],fired=new Set(),struck=new Set();
  for(let i=1;i<=90;i++){
    step(c,i,{fire:true,pdTarget:'targets:abeam'});
    for(const s of c.world.shots)if(s.ownerId===c.p.id&&sideIds.has(s.mountId))fired.add(s.mountId);
    for(const hit of c.world.impacts)if(hit.ownerId===c.p.id)struck.add(hit.targetId);
  }
  assert.deepEqual([...fired].sort(),[...sideIds].sort());
  assert.ok(health(ahead)<start[0]&&struck.has('ahead'));
  assert.equal(health(abeam),start[1]);
});

test('side guns draw on the ship capacitor beside the bow laser and recover with it',()=>{
  const fire=c=>{undock(c.p);let low=c.p.capacitor;for(let i=1;i<=90;i++){step(c,i,{fire:true});low=Math.min(low,c.p.capacitor);}return low;};
  const stock=buyCaravan();stock.send('switchHull',{shipId:stock.a.parkedShips.at(-1).id});
  const armed=gunship(),low=fire(armed);
  assert.ok(low<fire(stock),'six extra guns cost more energy than the bow laser alone');
  for(let i=91;i<=180;i++)step(armed,i);
  assert.ok(armed.p.capacitor>low);
});

test('the Caravan is slow, heavy and a big target',()=>{
  const caravan=describeLoadout(caravanFitId),frontier=describeLoadout('frontier-hauler');
  assert.ok(caravan.drive.turnScale<frontier.drive.turnScale*.5);
  assert.ok(caravan.drive.driveSupportedSpeedMps<frontier.drive.driveSupportedSpeedMps*.82);
  assert.ok(caravan.drive.driveRatedThrustN/caravan.drive.loadedMassKg<frontier.drive.driveRatedThrustN/frontier.drive.loadedMassKg*.8);
  assert.ok(caravan.armor>frontier.armor*3 && caravan.hull.hull>frontier.hull.hull*3);
  const boxes=shipBoxes({hullId:'caravan'}),reach=k=>Math.max(...boxes.map(b=>Math.abs(b[k])+b['h'+k]));
  // About 100 m long, centred on the hull origin, and about 43 m wide.
  assert.ok(reach('z')>48 && reach('z')<53 && reach('x')>18 && reach('x')<23,JSON.stringify([reach('x'),reach('z')]));
  const hit=(x,y,z)=>boxes.some(b=>Math.abs(b.x-x)<=b.hx && Math.abs(b.y-y)<=b.hy && Math.abs(b.z-z)<=b.hz);
  for(const {offset} of broadsideMounts)assert.ok(hit(offset[0],offset[1]-.8,offset[2]),'side gun sits on a cargo box');
  assert.ok(!hit(0,-6,6),'open space under the spine between the boxes');
  // Round 8: the bow disc sits level with the spine (its centre on the spine's centreline) and the bow gun
  // sits on the hook under its front edge.
  const S=caravanScale,at=z=>(z-caravanCentre)*S;
  assert.ok(hit(0,0,at(60.5)) && hit(0,0,at(70)) && !hit(0,-9*S,at(60.5)),'disc level with the spine');
  const gun=describeLoadout(caravanFitId).hull.mounts.find(m=>m.id==='bow-gun').offset;
  assert.ok(hit(gun[0],gun[1],gun[2]-.5),'bow gun on the hook '+JSON.stringify(gun));
});
