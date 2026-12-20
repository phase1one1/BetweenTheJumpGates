import assert from 'node:assert/strict';
import test from 'node:test';
import {distressHail,distressHit,distressView,stepDistress} from './distress-rescue.mjs';

function incident(){
  const pilot=(id,x=50)=>({id,legalId:'seat-'+id,account:{credits:100},x,y:0,z:0});
  const ship=(id)=>({id,hull:60,frontierEventId:'call-1',x:0,y:0,z:0,name:id});
  const [freight,one,two]=['Mallow Star','Broken Seal','Latchknife'].map(ship);
  const event={id:'call-1',type:'distress',freighterId:freight.id,attackerIds:[one.id,two.id]};
  const [a,b,c]=['Mara','Tavi','Oren'].map(id=>pilot(id));
  const world={frontierEncounter:event,raiders:[freight,one,two],traffic:[],pilots:new Map([a,b,c].map(p=>[p.id,p]))};
  const tick=(dt=1/30)=>stepDistress(world,event,dt);
  const hail=(p,verb,commit)=>distressHail(world,p,{kind:'traffic',id:freight.id,eventId:event.id,action:'rescue-'+verb},commit);
  tick();return {world,event,freight,one,two,a,b,c,tick,hail};
}
test('a disabled freighter needs one close assist, no advance or remote claim, and can retry a failed checkpoint',()=>{
  const {world,event,a,b,tick,hail}=incident();
  event.mode='recovery';event.attackerIds=[];a.x=600;
  tick();
  assert.match(distressView(world,a).line,/Approach/);
  hail(a,'accept');hail(b,'advance');tick();
  assert.equal(event.rescue.stage,'under-fire');
  assert.equal(b.account.credits,100);
  a.x=100;
  hail(a,'accept',()=>{throw Error('retry');});
  assert.equal(event.rescue.assisted,undefined);
  hail(a,'accept');hail(b,'accept');tick();
  assert.equal(distressView(world,a).canClaim,true);
  assert.equal(distressView(world,b,{direct:true}).canClaim,false);
  hail(a,'claim');assert.equal(a.account.credits,100+event.rescue.budget);
});
test('breaking pursuit does not finish an escort before arrival, and bystanders cannot collect',()=>{
  const {world,event,a,b,one,two,tick,hail}=incident();
  event.mode='breakout';
  assert.match(distressView(world,b).line,/rendezvous/);
  hail(b,'accept');distressHit(world,a,one);one.hull=two.hull=0;tick();
  assert.equal(event.rescue.stage,'under-fire');
  event.extracted=true;tick();
  assert.equal(distressView(world,a).canClaim,true);
  assert.equal(distressView(world,b).canClaim,false);
});
test('one wing advance and one shared final fee for genuine defenders, including an unsolicited assist',()=>{
  const {world,one,two,a,b,c,tick,hail}=incident();
  hail(a,'advance');hail(a,'advance');hail(b,'advance');hail(c,'accept');
  assert.deepEqual([a,b,c].map(p=>p.account.credits),[120,100,100]);
  distressHit(world,a,one);distressHit(world,b,two);one.withdrawal='approach';two.disabled=true;
  world.raiders=world.raiders.filter(ship=>ship!==two);world.traffic.push(two);
  tick();tick();assert.equal(distressView(world,a).share,50);assert.equal(distressView(world,c).canClaim,false);
  hail(a,'claim');hail(b,'claim');hail(c,'claim');hail(a,'claim');
  assert.deepEqual([a,b,c].map(p=>p.account.credits),[170,150,100]);
  assert.deepEqual([a,b,c].map(p=>p.account.freightRescues??0),[1,1,0]);
});
test('freighter lost, or still under attack when time expires, cannot pay out',()=>{
  for(const outcome of ['lost','relieved']){
    const {world,freight,one,a,tick,hail}=incident();
    hail(a,'advance');distressHit(world,a,one);
    if(outcome==='lost')freight.hull=0;
    tick(outcome==='lost'?.2:240);
    assert.equal(world.frontierEncounter.rescue.stage,outcome);
    hail(a,'claim');assert.equal(a.account.credits,120);assert.equal(a.account.freightRescues,undefined);
  }
});
test('the broadcast keeps its local range and the direct channel still honors flight state',()=>{
  const {world,event,freight,a,b,hail}=incident();
  a.x=4500;assert.equal(distressView(world,a).canAdvance,true);
  a.x=5200;assert.equal(distressView(world,a),null);
  event.relay='Traffic Control';assert.equal(distressView(world,a).broadcast,true);
  a.x=8200;assert.equal(distressView(world,a),null);
  assert.equal(distressView(world,a,{direct:true}).canAdvance,true);
  event.relaySystem='epsilon';assert.equal(distressView(world,a).broadcast,true);
  delete event.relaySystem;
  for(const state of ['docked','disabled','jump','trainingRecoverySeconds']){
    a[state]=true;
    assert.equal(distressView(world,a,{direct:true}),null);
    hail(a,'advance');
    assert.equal(a.account.credits,100);
    delete a[state];
  }
  freight.hull=0;
  hail(b,'advance');assert.equal(b.account.credits,100);
});
test('stale broadcasts and freighter attackers cannot collect fees',()=>{
  const {world,freight,one,two,a,b,tick,hail}=incident();
  a.x=b.x=9000;
  distressHail(world,a,{kind:'traffic',id:freight.id,eventId:'another-call',action:'rescue-advance'});
  distressHit(world,a,one);distressHit(world,a,freight);distressHit(world,b,two);
  one.hull=two.hull=0;tick();hail(a,'claim');hail(b,'claim');
  assert.equal(a.account.credits,100);assert.equal(a.account.freightRescues,undefined);
  assert.equal(b.account.credits,220);assert.equal(b.account.freightRescues,1);
});
test('failed checkpoint reverts funds and claim eligibility; stable pilot can claim after reconnect',()=>{
  const {world,event,one,two,a,tick,hail}=incident();
  const fail=()=>{throw Error('checkpoint interrupted');};
  hail(a,'advance',fail);assert.equal(a.account.credits,100);assert.equal(event.rescue.advanced,undefined);
  hail(a,'advance');distressHit(world,a,one);one.hull=two.hull=0;tick();hail(a,'claim',fail);
  assert.equal(a.account.credits,120);assert.equal(distressView(world,a).canClaim,true);
  const returning={...a,id:'new-session',account:structuredClone(a.account)};
  world.pilots.delete(a.id);world.pilots.set(returning.id,returning);
  world.frontierEncounter.rescue=structuredClone(event.rescue);
  hail(returning,'claim');tick();hail(returning,'claim');
  assert.equal(returning.account.credits,220);assert.equal(returning.account.freightRescues,1);
  assert.equal(tick(91),true);
});
