import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,confirmRecovery,createWorld,interactionPoint,setInput} from './flight.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {describeLoadout} from './flight-content.mjs';
import {DUTY_SECONDS,DUTY_VERSION,dutyRate,hireQuote,releaseHire,tickHires} from './hired-crew.mjs';
import {publicStorageAccount} from './bonded-storage-state.mjs';
import {awardTrainingXp,changeTrainingAllocation} from './pilot-training-account.mjs';
import {grantChapterReset} from './pilot-training-resets.mjs';
import {marketHolds} from './market-cargo.mjs';
import {commodityRows} from './commodity-market.mjs';
import {createRegion,locate,plotCourse,requestBlindExit,requestJump,tickRegion} from './regional.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {blindExitIndex} from './hyperspace-lane.mjs';
import {blindExitM} from './hyperspace-pull.mjs';

function setup(world=createWorld()){
  addPilot(world,'p','Pilot','meridian-courier');
  const pilot=world.pilots.get('p'),account=pilot.account;
  Object.assign(pilot,{portId:'station',docked:true});
  account.credits=2000;
  let id=0;
  const hire=(hullId,fields={})=>serviceOrder(pilot,{action:'hireHull',id:++id,hullId,...fields},world);
  return {pilot,world,account,hire,hangar:portById.get('station').services.hangar};
}

test('a local hire prepays the quoted standard fit once, with its own empty hold and no transferable ship',()=>{
  const {pilot,world,account,hire,hangar}=setup();
  account.crates=2;
  account.commodityCargo={food:3};
  const before=structuredClone(account),active=pilot.loadoutId;
  const quote=hireQuote(pilot,hangar,'frontier');
  world.missionStock={hulls:{frontier:1}};
  hire('frontier',{price:0,rate:1,loadoutId:'white-star-ranger',capacity:999});
  hire('frontier',{id:1});
  assert.equal(account.hires.length,1);
  const crew=account.hires[0];
  assert.equal(crew.rate,quote.rate);
  assert.equal(crew.remaining,DUTY_SECONDS);
  assert.equal(crew.dutyVersion,DUTY_VERSION);
  assert.equal(crew.loadoutId,'frontier-hauler');
  assert.equal(crew.capacity,describeLoadout(crew.loadoutId).hull.cargoCrates);
  assert.equal(crew.crates,0);
  assert.deepEqual(crew.commodityCargo,{});
  assert.equal(world.missionStock.hulls.frontier,1);
  assert.equal(account.credits,before.credits-quote.rate);
  serviceOrder(pilot,{action:'switchHull',id:3,shipId:crew.id},world);
  assert.equal(pilot.loadoutId,active);
  for(const key of ['items','parkedShips','crates','commodityCargo'])assert.deepEqual(account[key],before[key]);
});

test('daily rates reflect the hull role and its combat capability',()=>{
  assert.equal(dutyRate('caravan'),10);
  assert.ok(dutyRate('frontier')>=4 && dutyRate('frontier')<=6);
  assert.equal(dutyRate('aurora'),25);
  assert.ok(dutyRate('kestrel')>=20 && dutyRate('kestrel')<=25);
  assert.ok(dutyRate('nial')>=35 && dutyRate('nial')<=45);
  assert.equal(dutyRate('white-star'),undefined);
});

test('Cargo Stowage follows existing and new escorts per hold, without changing daily hire rates',()=>{
  const {pilot,account,hire,hangar}=setup();
  awardTrainingXp(account,5000);
  const hulls=['kestrel','kestrel','frontier','caravan'];
  const quotes=hulls.map(id=>hireQuote(pilot,hangar,id));
  hire(hulls[0]);
  const train=revision=>changeTrainingAllocation(pilot,{revision,action:'train',skillId:'cargo-1'});
  assert.ok(train(0).ok);
  for(const id of hulls.slice(1))hire(id);
  const contracts=structuredClone(account.hires);
  for(let rank=1;rank<=5;rank++){
    if(rank>1)assert.ok(train(rank-1).ok);
    const ranks=account.training.ranks;
    const expected=account.hires.map(h=>describeLoadout(h.loadoutId,ranks).hull.cargoCrates);
    const client={...pilot,training:account.training,account:publicStorageAccount(account)};
    delete client.account.training;
    assert.deepEqual(client.account.hires.map(h=>h.capacity),expected);
    assert.deepEqual(marketHolds(pilot).slice(1).map(h=>h.free),expected);
    assert.deepEqual(marketHolds(client).slice(1).map(h=>h.free),expected);
    for(const [index,id] of hulls.entries()){
      const quote=hireQuote(client,hangar,id);
      assert.equal(quote.capacity,expected[index]);
      assert.equal(quote.rate,quotes[index].rate);
      assert.equal(account.hires[index].capacity,quotes[index].capacity);
      assert.equal(account.hires[index].rate,quotes[index].rate);
    }
  }
  grantChapterReset(account,1);
  assert.ok(changeTrainingAllocation(pilot,{revision:5,action:'reset'}).ok);
  assert.deepEqual(account.hires,contracts);
  assert.deepEqual(publicStorageAccount(account).hires.map(h=>h.capacity),quotes.map(q=>q.capacity));
});

test('a paid escort can load its trained limit and blocks a refund even with another empty hold',()=>{
  const {pilot,world,account,hire}=setup();
  awardTrainingXp(account,5000);
  account.credits=5000;
  hire('frontier');
  hire('kestrel');
  for(let revision=0;revision<5;revision++)assert.ok(changeTrainingAllocation(pilot,{revision,action:'train',skillId:'cargo-1'}).ok);
  const [cargo,other]=account.hires;
  cargo.release=true;
  account.missionCargo={quantity:pilot.cargoCapacity};
  const commodityId='machine-spares';
  const order=(id,action,quantity)=>{
    const row=commodityRows('station',world.marketStock?.station).find(r=>r.id===commodityId);
    serviceOrder(pilot,{id,action,quantity,portId:'station',commodityId,stock:row.stock},world);
  };
  order(3,'buyCommodity',25);
  assert.equal(cargo.commodityCargo[commodityId],25);
  assert.equal(marketHolds(pilot)[1].free,0);
  assert.equal(marketHolds(pilot)[2].free,8);
  const loaded=structuredClone(account);
  order(4,'buyCommodity',5);
  assert.equal(account.credits,loaded.credits);
  assert.deepEqual(account.hires,loaded.hires);
  delete account.missionCargo;
  grantChapterReset(account,1);
  const refund={revision:5,action:'reset'};
  const before=structuredClone(account);
  const refused=changeTrainingAllocation(pilot,refund);
  assert.equal(refused.ok,false);
  assert.ok(refused.reason.includes(cargo.name) && refused.reason.includes('10 hold units'));
  assert.deepEqual(account,before);
  assert.deepEqual(other.commodityCargo,{});
  order(5,'sellCommodity',5);
  assert.ok(changeTrainingAllocation(pilot,refund).ok);
  assert.equal(marketHolds(pilot)[1].free,0);
  assert.equal(cargo.commodityCargo[commodityId],20);
});

test('hires respect local stock, restrictions, warrants, funds and commissions',()=>{
  const {pilot,world,account,hire}=setup();
  pilot.docked=false;
  hire('frontier');
  pilot.docked=true;
  hire('frontier',{variantId:'package'});
  hire('no-such-ship');
  hire('nial');
  hire('white-star');
  world.missionStock={hulls:{frontier:false,nial:true,'white-star':true}};
  hire('frontier');
  hire('nial');
  hire('white-star');
  account.localHeat={epsilon:2};
  hire('meridian');
  assert.equal(account.credits,2000);
  account.localHeat={};
  account.credits=0;
  hire('meridian');
  assert.equal(account.hires?.length??0,0);
  assert.equal(account.credits,0);
});

test('four mixed or repeated ships have individual callsigns, caps and reversible hail orders',()=>{
  const {account,pilot,hire}=setup();
  for(const hull of ['caravan','kestrel','caravan','frontier'])hire(hull);
  const paid=account.credits;
  const hires=account.hires;
  assert.equal(new Set(hires.map(h=>h.id)).size,4);
  assert.equal(new Set(hires.map(h=>h.name)).size,4);
  assert.equal(releaseHire(pilot,'missing'),false);
  assert.equal(releaseHire(pilot,hires[2].id),true);
  assert.deepEqual(hires.map(h=>h.release),[false,false,true,false]);
  hire('frontier');
  assert.equal(account.credits,paid);
  assert.equal(hires.length,4);
  releaseHire(pilot,hires[2].id);
  assert.equal(hires[2].release,false);
});

test('the flight timer pauses at berth and resets on renewing a consumed day',()=>{
  const {world,account,pilot,hire}=setup();
  hire('frontier');
  hire('kestrel');
  const [first,second]=account.hires,paid=account.credits;
  const notices=[],sales=[];
  const tick=dt=>tickHires(world,pilot,dt,(w,p,h)=>{
    assert.equal(w,world);
    assert.equal(p,pilot);
    assert.ok(p.account.hires.includes(h));
    sales.push(h.id);
    account.credits+=25;
    return 25;
  },text=>notices.push(text));
  tick(DUTY_SECONDS);
  assert.equal(first.remaining,DUTY_SECONDS);
  pilot.docked=false;
  releaseHire(pilot,second.id);
  tick(DUTY_SECONDS-0.1);
  assert.equal(notices.length,0);
  assert.equal(account.credits,paid);
  assert.equal(sales.length,0);
  tick(.2);
  assert.deepEqual(sales,[second.id]);
  assert.deepEqual(account.hires,[first]);
  assert.equal(account.credits,paid-first.rate+25);
  assert.equal(first.remaining,DUTY_SECONDS);
  assert.match(account.receipt,/25 cr/);
  account.credits=0;
  tick(first.remaining);
  tick(1);
  assert.deepEqual(account.hires,[]);
  assert.deepEqual(sales,[second.id,first.id]);
  assert.equal(account.credits,25);
});

function regionalSetup(){
  const region=createRegion();region.measureFocus=true;
  return {region,...setup(region.get('epsilon'))};
}

function interact(region,world,pilot){
  assert.ok(setInput(world,pilot.id,{seq:pilot.seq+1,interact:true}));
  tickRegion(region,1/30);
  assert.ok(setInput(world,pilot.id,{seq:pilot.seq+1,interact:false}));
}

test('a successful landing takes one day, keeps the hold available, and bills once at departure',()=>{
  const {region,world,pilot,account,hire}=regionalSetup();
  hire('frontier');
  const [crew]=account.hires,paid=account.credits;
  interact(region,world,pilot);
  assert.equal(pilot.docked,false);
  assert.equal(account.credits,paid);
  const station=world.sites.find(site=>site.id==='station');
  const {x,y,z}=interactionPoint(station);
  Object.assign(pilot,{x,y,z,speed:0});
  world.dockingClosed=true;
  interact(region,world,pilot);
  assert.equal(pilot.docked,false);
  assert.ok(crew.remaining>0);
  assert.equal(account.credits,paid);
  world.dockingClosed=false;
  crew.remaining=0.01;
  interact(region,world,pilot);
  assert.equal(pilot.docked,true);
  assert.equal(crew.remaining,0);
  assert.equal(account.credits,paid,'no charge for a landing on the fallback threshold');
  tickRegion(region,1);
  assert.equal(account.credits,paid);
  assert.ok(marketHolds(pilot).some(hold=>hold.owner===crew));
  account.missionCargo={quantity:pilot.cargoCapacity};
  const commodityId='machine-spares';
  const row=commodityRows('station',world.marketStock?.station).find(item=>item.id===commodityId);
  serviceOrder(pilot,{id:2,action:'buyCommodity',portId:'station',commodityId,quantity:1,stock:row.stock},world);
  assert.equal(crew.commodityCargo[commodityId],1);
  const afterLoading=account.credits;
  interact(region,world,pilot);
  assert.equal(account.credits,afterLoading-crew.rate);
  assert.equal(crew.remaining,DUTY_SECONDS);
  tickRegion(region,1);
  assert.equal(account.credits,afterLoading-crew.rate);
});

test('an unaffordable launch renewal sells the expired hold locally and does not strand the captain',()=>{
  const {region,world,pilot,account,hire}=regionalSetup();
  hire('frontier');
  const [crew]=account.hires;
  crew.remaining=0;
  crew.commodityCargo={'machine-spares':2};
  const stock=commodityRows('station',world.marketStock?.station).find(row=>row.id==='machine-spares').stock;
  account.credits=0;
  interact(region,world,pilot);
  assert.equal(account.hires.length,0);
  assert.equal(pilot.docked,false);
  assert.equal(world.marketStock.station['machine-spares'],stock+2);
  assert.match(account.receipt,/insufficient credits.*Cargo sold/);
});

test('a hail can release a crew whose paid day has already ended at berth',()=>{
  const {region,pilot,account,hire}=regionalSetup();
  hire('frontier');
  const [crew]=account.hires,paid=account.credits;
  crew.remaining=0;
  assert.ok(releaseHire(pilot,crew.id));
  assert.equal(marketHolds(pilot).length,1);
  tickRegion(region,1/30);
  assert.equal(account.hires.length,0);
  assert.equal(account.credits,paid);
  assert.equal(pilot.docked,true);
});

test('disconnected pilots, practice, replay and forced recovery do not bill',()=>{
  const {region,world,pilot,account,hire}=regionalSetup();
  hire('frontier');
  const [crew]=account.hires,paid=account.credits;
  pilot.docked=false;
  crew.remaining=0.01;
  region.missionOnline=new Set();
  tickRegion(region,1/30);
  region.missionOnline.add(pilot.id);
  world.testMode=true;
  tickRegion(region,1/30);
  world.testMode=false;
  region.trainingReplay=true;
  tickRegion(region,1/30);
  delete region.trainingReplay;
  pilot.trainingRecoverySeconds=recoveryReadySeconds;
  assert.ok(confirmRecovery(world,pilot.id,pilot.account.shipGeneration??0));
  assert.equal(pilot.docked,true);
  tickRegion(region,1/30);
  assert.equal(crew.remaining,0.01);
  assert.equal(account.credits,paid);
});

test('a rejected jump takes no day and a real multi-hop lane renews once per completed hop',()=>{
  const {region,world,pilot,account,hire}=regionalSetup();
  hire('frontier');
  const [crew]=account.hires,paid=account.credits;
  interact(region,world,pilot);
  requestJump(world,pilot.id,{destination:'nowhere'});
  assert.ok(!pilot.gateStage);
  assert.equal(account.credits,paid);
  assert.ok(plotCourse(world,pilot.id,{destination:'meridian_spur'}));
  assert.deepEqual(pilot.course.path,['epsilon','new_harbor','meridian_spur']);
  placeAtSlot(world,pilot);
  pilot.gateStage.staged=true;
  let paidAtWaypoint;
  assert.ok(flyUntilClear(region,pilot,{after(){
    if(pilot.hyper?.node===1)paidAtWaypoint=account.credits;
  }}),pilot.jumpMessage);
  assert.equal(locate(region,pilot.id).systemId,'meridian_spur');
  assert.equal(paidAtWaypoint,paid-crew.rate);
  assert.equal(account.credits,paid-2*crew.rate);
});

test('a manual blind exit can complete a new hop, while a forced exit to the same system does not',()=>{
  for(const manual of [true,false]){
    const {region,world,pilot,account,hire}=regionalSetup();
    hire('frontier');
    const [crew]=account.hires,paid=account.credits;
    interact(region,world,pilot);
    assert.ok(plotCourse(world,pilot.id,{destination:'meridian_spur'}));
    placeAtSlot(world,pilot);
    pilot.gateStage.staged=true;
    const step=1/30;
    for(let i=0;i<30/step;i++){
      tickRegion(region,step);
      const member=pilot.hyper,instance=member&&region.hyper.instances[member.instance];
      if(instance && blindExitIndex(instance,member)===1)break;
    }
    assert.equal(pilot.hyper.node,0,'the next waypoint is nearer but has not yet been reached');
    crew.remaining=0.01;
    if(manual)assert.ok(requestBlindExit(world,pilot.id));
    else pilot.hyper.ship.x=pilot.hyper.u=blindExitM()+100;
    tickRegion(region,step);
    assert.equal(locate(region,pilot.id).systemId,'new_harbor');
    assert.equal(account.credits,manual?paid-crew.rate:paid);
    assert.equal(crew.remaining,manual?DUTY_SECONDS:0.01);
  }
});
