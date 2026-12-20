import test from 'node:test';
import assert from 'node:assert/strict';
import {member,fleetFits} from './fleet-roster.mjs';
import {hullDistance,localContactPoint} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {between,length} from './combat-vectors.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {approachBay,bayPoint,deckFor,launchNext,loseFighter,recoverFighter,tickDeck} from './carrier-deck.mjs';

const carrier=(hullId='omega')=>Object.assign(member('flagship',hullId,'Flagship'),{x:15000,y:0,z:14000});
const launch=(sortie=1)=>(index,point,hullId)=>Object.assign(member('wing-'+sortie+'-'+index,hullId,'Wing'),point);

test('real bays rotate with each hull, launch one at a time and keep lost slots spent over reload',()=>{
  for(const hullId of ['omega','nova','gquan']){
    const ship=Object.assign(carrier(hullId),{yaw:2.3,pitch:.4,roll:-.25});
    const fit=fleetFits[hullId].fighterComplement;
    const wing=launchNext(ship,launch());
    assert.equal(wing.hullId,fit.hullId);
    assert.equal(wing.carrierId,ship.id);
    assert.equal(wing.carrierSlot,0);
    localContactPoint(ship,wing).forEach((v,i)=>assert.ok(Math.abs(v-fit.launchMounts[0].offset[i])<1e-6));
    assert.equal(launchNext(ship,launch()),null);
    tickDeck(ship,2);
    const second=launchNext(ship,launch());
    assert.equal(second.carrierSlot,1);
    assert.ok(!loseFighter(ship,{...wing,carrierSlot:1}));
    assert.ok(!recoverFighter(ship,{...wing,carrierId:'other'}));
    assert.ok(loseFighter(ship,wing));
    assert.ok(!recoverFighter(ship,wing));
    const reload=JSON.parse(JSON.stringify(ship));
    tickDeck(reload,100);
    assert.equal(launchNext(reload,launch()),null);
    second.hull=2;
    assert.ok(recoverFighter(reload,second));
    assert.ok(!loseFighter(reload,second));
    tickDeck(reload,1);
    assert.equal(launchNext(reload,launch()),null);
    const serviced=JSON.parse(JSON.stringify(reload));
    tickDeck(serviced,30);
    const deck=deckFor(serviced);
    deck.recalling=true;
    assert.equal(launchNext(serviced,launch(2)),null);
    deck.recalling=false;
    const next=launchNext(serviced,launch(2));
    assert.equal(next.carrierSlot,second.carrierSlot);
    assert.ok(next.hull>second.hull);
    assert.ok(!loseFighter(serviced,second));
    assert.deepEqual(deck.slots.map(slot=>slot.state),['lost','flying']);
  }
});

test('declined slots stay aboard, a disabled ship cannot launch and old saves never gain fresh fighters',()=>{
  const ship=carrier();
  assert.equal(deckFor(carrier('starfury')),null);
  assert.equal(launchNext({...ship,fighterComplementLaunched:true},launch()),null);
  assert.equal(launchNext({...ship,disabled:true},launch()),null);
  assert.equal(launchNext(ship,()=>null),null);
  assert.equal(launchNext(ship,(i,p,h)=>i===1?launch()(i,p,h):null).carrierSlot,1);
  tickDeck(ship,10);
  assert.equal(launchNext(ship,launch()).carrierSlot,0);
});

test('return from the opposite flank clears the hull and brakes at the moving launch mount',()=>{
  const dt=1/30,world={systemId:'sol'};
  for(const hullId of ['omega','nova','gquan']){
    const ship=carrier(hullId);
    const wing=launchNext(ship,launch());
    wing.x=ship.x+450;
    const boxes=shipBoxes(ship);
    let caught=false;
    for(let i=0;i<30*30&&!caught;i++){
      ship.yaw+=.04*dt;
      ship.vx=75*Math.sin(ship.yaw);
      ship.vy=0;
      ship.vz=75*Math.cos(ship.yaw);
      ship.x+=ship.vx*dt;
      ship.z+=ship.vz*dt;
      caught=approachBay(world,ship,wing,dt);
      assert.ok(hullDistance(ship,wing,boxes)>2,'fighter crossed '+hullId);
    }
    assert.ok(caught,hullId);
    assert.ok(length(between(wing,bayPoint(ship,wing.carrierSlot)))<10);
    assert.ok(Math.hypot(wing.vx-ship.vx,wing.vy,wing.vz-ship.vz)<=contactSpeedLimit);
    assert.ok(recoverFighter(ship,wing));
  }
});

test('a fast pass, an unrelated ship and a dead fighter do not land',()=>{
  const ship=carrier(),wing=launchNext(ship,launch());
  wing.vx=200;
  assert.equal(approachBay({combatSpace:true},ship,wing,1/30),false);
  assert.equal(approachBay({combatSpace:true},ship,{...wing,id:'other',vx:0},1/30),false);
  wing.hull=0;
  assert.equal(recoverFighter(ship,wing),false);
  assert.ok(loseFighter(ship,wing));
});
