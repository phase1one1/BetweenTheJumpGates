import assert from 'node:assert/strict';
import {test} from 'node:test';
import {place,order} from './mission-autoplay-support.mjs';
import {atTheYard,skipTo} from './movements-flight-support.mjs';

// 5.5 Movements of Fire and Shadow, flown with the real controls in a chapter 5 ship: the breakers' yard, the chase that two sides want to win and
// the gate. The night over Centauri Prime is in mission-burning-sky.test.mjs; the routes, forks and endings are in chapter5.test.mjs.
// Slow file (scripts/test.mjs).
const standing=s=>s.group('moored').filter(ship=>!ship.destroyed).length;
const stop=s=>{for(const ship of s.group('writ')){ship.disabled=true;ship.hull=ship.maxHull*.15;}s.step();s.step();};

test('the row blows up around the pilot, the crews are beaten off, and she is stopped before the Drazi or the gate can have her',()=>{
  const s=atTheYard({flags:{'ch5.flask':'told'}});
  assert.equal(s.group('moored').length,10);assert.ok(s.group('moored').every(ship=>ship.unlit),'not a light in the rows');
  s.until(()=>false,3);assert.equal(standing(s),10,'nothing goes up while the pilot is still in the dock');
  s.launch();
  const row=s.until(()=>s.run().node!=='yard',90,()=>s.fly());
  assert.equal(s.run().node,'aboard');assert.ok(standing(s)<=6,'half the row has gone: '+standing(s));
  const lines=new Set(),fight=s.until(()=>s.run().node!=='aboard',150,()=>{s.fly();if(s.run().node==='aboard')for(const row of s.view()?.objectives??[])lines.add(row.line);});assert.equal(s.run().node,'hunt');
  assert.ok(lines.has('Franklin and Lyta are aboard · 26 s')&&lines.has('Franklin and Lyta are aboard · 9 s'),'the wait counts down and says what it is for: '+[...lines]);
  assert.ok(lines.has('Disable or destroy the Drazi demolition cutter ×2')&&lines.has('Disable or destroy the Drazi demolition cutter'),'one is left: '+[...lines]);
  assert.equal(s.group('cutters').length,2);for(const id of ['wall','felt','cut','out'])assert.ok(s.heard.has(id),'heard '+id);
  assert.equal(standing(s),0,'the whole row is gone');
  const [writ]=s.group('writ');assert.ok(!writ.unlit,'her lights come on');
  const chase=s.until(()=>s.run().node!=='hunt',200,()=>s.fly());
  console.log('row',row?.toFixed(0),'s, crews',fight?.toFixed(0),'s, chase',chase?.toFixed(0),'s ->',s.run().node,'pilot hull',(s.pilot.hull/s.pilot.maxHull).toFixed(2));
  assert.equal(s.run().node,'deskTold');assert.ok(chase>20,'a strong ship has to work for it: '+chase);
});

test('a pilot who never moves loses her to the row, one who never fires loses her to the demolition crews',()=>{
  const still=atTheYard();still.launch();
  const row=still.until(()=>still.run().node!=='yard',150,()=>still.send(still.pilot,{brake:true}));
  assert.equal(still.run().node,'broken');assert.ok(row<100,'the row does not wait: '+row?.toFixed(0)+' s');
  const quiet=atTheYard();quiet.launch();quiet.until(()=>quiet.run().node!=='yard',90,()=>quiet.fly());assert.equal(quiet.run().node,'aboard');
  const fixed=quiet.until(()=>quiet.run().node!=='aboard',150,()=>quiet.fly(quiet.pilot,{fight:false}));
  console.log('no shot fired: she goes up after',fixed?.toFixed(0),'s');assert.equal(quiet.run().node,'broken');assert.ok(quiet.heard.has('charges-fixed'));
  // The ending says what they have in their hands.
  const told=s=>{s.choose('report');s.step();return s.run().epilogue;};
  assert.match(told(still),/before anyone could look inside it/);
  assert.equal(/piece in Franklin’s coat died with the ship/.test(told(quiet)),quiet.heard.has('cut'));
});

test('with the rivet from the gossip case the doctor holds the charges back and only one crew comes',()=>{
  const s=atTheYard({way:'rivet'});assert.equal(s.run().node,'service');s.launch();
  s.until(()=>s.run().node!=='service',90,()=>s.fly());assert.equal(s.run().node,'aboard');assert.equal(standing(s),10,'nothing has been blown up yet');
  s.until(()=>s.run().node!=='aboard',150,()=>s.fly());assert.equal(s.run().node,'hunt');assert.equal(s.group('cutters').length,1);
  assert.ok(s.heard.has('key'));assert.ok(standing(s)<10,'they found another key');
});

test('two pilots: the one without the passengers can leave and come back in the middle of the chase',()=>{
  const s=atTheYard({extra:['q']}),[p,q]=s.pilots;s.launch(p);s.launch(q);
  s.until(()=>s.run().node==='hunt',240,()=>{s.fly(p);s.fly(q);});assert.equal(s.run().node,'hunt');
  assert.ok(order(s.region,q,{action:'leave'},s.run()),s.region.missionGraph.notice);s.until(()=>false,2);
  assert.equal(s.run().stage,'active');assert.ok(order(s.region,q,{action:'helpAndTrack'},s.run()),s.region.missionGraph.notice);
  s.until(()=>s.run().node!=='hunt',200,()=>{s.fly(p);s.fly(q);});assert.notEqual(s.run().node,'hunt');
});

test('a pilot who lost the ship in the chase still finishes: the passengers go ashore at Vega and the message comes aboard',()=>{
  const s=atTheYard();delete s.pilot.account.missionCargo;s.pilot.account.shipGeneration=(s.pilot.account.shipGeneration??0)+1;
  skipTo(s,'carry');place(s.region,s.pilot,'meridian_spur',{portId:'spur'});s.until(()=>s.run().node==='pod',3);assert.equal(s.run().node,'pod');
  s.choose('varo');s.step();assert.equal(s.run().node,'approach');assert.equal(s.pilot.account.missionCargo.id,'vir-message');
});

test('the gate run is flown to the end, with and without somebody at the desk',()=>{
  for(const flask of ['kept','told']){
    const s=atTheYard({flags:{'ch5.flask':flask}});s.launch();s.until(()=>s.run().node==='hunt',240,()=>s.fly());assert.equal(s.run().node,'hunt');
    stop(s);
    const node=flask==='told'?'deskTold':'desk';assert.equal(s.run().node,node);const began=s.clock;let seen=0;
    const out=s.until(()=>s.run().node!==node,200,()=>{s.fly();
      const [star]=s.group('rangers');if(!star||s.pilot.jump)return;
      const away=[star.x-s.pilot.x,star.y-s.pilot.y,star.z-s.pilot.z],range=Math.hypot(...away),{yaw,pitch=0}=s.pilot;
      const ahead=(away[0]*Math.sin(yaw)*Math.cos(pitch)+away[1]*Math.sin(pitch)+away[2]*Math.cos(yaw)*Math.cos(pitch))/range;
      if(range<2500&&ahead>Math.cos(.6))seen+=1/30;});
    console.log(node,out?.toFixed(0),'s ->',s.run().node,'White Star in view',seen.toFixed(1),'s, heard',[...s.heard.keys()].slice(-6).join(' '));
    assert.equal(s.run().node,'carry');
    assert.equal(s.heard.has('running'),flask==='told');assert.equal(s.heard.has('ringing'),flask==='kept');
    // The White Star comes while even a quick pilot is still on the way to the gate.
    if(flask==='told')assert.ok(s.heard.get('door')-began<10,'the White Star comes in time to be seen');
    if(flask==='told')assert.ok(seen>3,'and she is in front of the pilot, not above or behind');
    assert.equal(s.group('rangers').length,flask==='told'?1:0);
  }
});
