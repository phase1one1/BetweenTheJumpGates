import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync} from 'node:fs';
import frames from './mount-art/frames.json' with {type:'json'};
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import {addRetrofitLoadoutId,describeLoadout,retrofitOptions} from '../../packages/sim/flight-content.mjs';
import {internalLabel,massBar,projectOffset,shipViewSlots,weaponPairs} from './ship-view-layout.mjs';

test('projectOffset puts the Meridian chin at the nose and the flank toward the wing',()=>{
  const frame=frames.meridian;
  const chin=projectOffset(frame,[0,-1.5,13.8]),flank=projectOffset(frame,[4.65,-1.03,6.5]);
  assert.ok(Math.abs(chin.x-50)<1&&chin.y<15,'chin is centered near the top (bow)');
  assert.ok(flank.x>60&&flank.x<70&&flank.y>25&&flank.y<40,'flank is right of centre, forward of midships');
  const retrofit=projectOffset(frame,[-6.7,-1.03,6.5]);
  assert.ok(retrofit.x<35&&Math.abs(retrofit.y-flank.y)<0.001,'retrofit mirrors the flank on the other side');
});

test('every hull mount and retrofit offer projects inside its hull image',()=>{
  const hulls=Object.keys(equipment.hulls);
  assert.ok(hulls.length);
  const available=new Set(readdirSync(new URL('./mount-art/',import.meta.url)).filter(name=>name.endsWith('.webp')).map(name=>name.slice(0,-5)));
  const yardArt=new Set(readdirSync(new URL('./shipyard-art/',import.meta.url)).filter(name=>name.endsWith('.webp')).map(name=>name.slice(0,-5)));
  for(const hullId of hulls){
    assert.ok(frames[hullId],hullId+' has frame data');
    assert.ok(available.has(hullId),hullId+' has a top-down image');
    assert.ok(yardArt.has(hullId),hullId+' has a shipyard image');
    const loadout=equipment.loadouts.find(entry=>entry.hullId===hullId);
    const fit=describeLoadout(loadout.id);
    const offer=retrofitOptions(hullId)?.[0];
    const layout=shipViewSlots(fit.hull,frames[hullId],offer);
    assert.ok(layout.weapons.length>=1,hullId+' has weapon slots');
    assert.ok(layout.weapons.length<=10,hullId+' has at most ten weapon slots');
    for(const slot of layout.weapons){
      const anchor=projectOffset(frames[hullId],slot.mount.offset??offer.offset);
      assert.deepEqual({x:slot.anchorX,y:slot.anchorY},anchor,hullId+'/'+slot.id+' real anchor');
      assert.ok(slot.anchorX>=0&&slot.anchorX<=100&&slot.anchorY>=0&&slot.anchorY<=100,`${hullId}/${slot.id} anchor ${slot.anchorX.toFixed(1)},${slot.anchorY.toFixed(1)} is inside the image`);
      assert.ok(slot.x>=7&&slot.x<=93&&slot.y>=7&&slot.y<=93,hullId+'/'+slot.id+' button stays clickable inside the frame');
    }
    for(let i=0;i<layout.weapons.length;i++)for(let j=i+1;j<layout.weapons.length;j++){
      const a=layout.weapons[i],b=layout.weapons[j];
      assert.ok(Math.abs(a.x-b.x)>=12||Math.abs(a.y-b.y)>=12,`${hullId}: ${a.id} and ${b.id} do not overlap`);
    }
    assert.equal(layout.weapons.filter(slot=>slot.offer).length,offer&&!fit.hull.mounts.some(m=>m.retrofit)?1:0,hullId+' retrofit offer slot');
    const axis=projectOffset(frames[hullId],[0,0,0]).x;
    for(const slot of layout.weapons.filter(slot=>Math.abs(slot.anchorX-axis)<=2))
      assert.equal(slot.x,50,hullId+'/'+slot.id+' centered');
    for(const [port,starboard] of weaponPairs(layout.weapons,frames[hullId])){
      assert.equal(port.x+starboard.x,100,hullId+' mirrored weapons');
      assert.equal(port.y,starboard.y,hullId+' paired weapon row');
    }
    for(const mount of layout.internals)assert.ok(internalLabel(mount.id),hullId+'/'+mount.id+' has a label');
  }
});

test('both freighters expose empty weapon sockets in the ship view',()=>{
  for(const hullId of ['cargo','bulk-freighter']){
    const fit=describeLoadout(equipment.loadouts.find(entry=>entry.hullId===hullId).id);
    const slots=shipViewSlots(fit.hull,frames[hullId]).weapons;
    assert.equal(slots.length,2,hullId+' has two weapon sockets');
    for(const slot of slots){
      assert.equal(slot.mount.socket,'gun');
      assert.ok(!fit.installed.some(item=>item.mountId===slot.id),hullId+'/'+slot.id+' starts empty');
    }
  }
});

test('an installed retrofit mount replaces the offer slot',()=>{
  const hull={mounts:[{id:'chin',offset:[0,0,5],group:'primary',socket:'gun',size:1},{id:'retrofit-port',offset:[-6,0,2],retrofit:true,socket:'gun',size:1},{id:'drive',socket:'drive',size:1}]};
  // The caller passes the next unbought position only; with every position installed it passes none.
  const layout=shipViewSlots(hull,[0,0,10,5,10],undefined);
  assert.deepEqual(layout.weapons.map(slot=>[slot.id,slot.offer]),[['chin',false],['retrofit-port',false]]);
  const next=shipViewSlots(hull,[0,0,10,5,10],{mountId:'retrofit-2',offset:[6,0,2],socket:'gun',size:1});
  assert.deepEqual(next.weapons.map(slot=>[slot.id,slot.offer]),[['chin',false],['retrofit-port',false],['retrofit-2',true]]);
  for(const a of next.weapons)for(const b of next.weapons)if(a!==b)assert.ok(Math.abs(a.x-b.x)>=14||Math.abs(a.y-b.y)>=14,'boxes do not overlap');
  assert.deepEqual(layout.internals.map(mount=>mount.id),['drive']);
});

test('Omega pairs its physical port and starboard weapons and the Nova spaces its centerline mounts',()=>{
  const fit=describeLoadout('omega-fleet');
  const {weapons}=shipViewSlots(fit.hull,frames.omega);
  const at=id=>weapons.find(slot=>slot.id===id);
  for(const [left,right] of [['port-prow','starboard-prow'],['port-capital-rack','starboard-capital-rack'],['flank-guns-2','flank-guns-1']]){
    assert.equal(at(left).y,at(right).y);
    assert.equal(at(left).x+at(right).x,100);
  }
  assert.equal(at('point-defense-1').x,50);
  const nova=shipViewSlots(describeLoadout('nova-fleet').hull,frames.nova);
  const center=nova.weapons.filter(slot=>slot.x===50);
  assert.ok(center.length>=2);
  assert.equal(center.length,new Set(center.map(slot=>slot.y)).size);
});

test('each real retrofit option occupies the same marker as its offer once purchased',()=>{
  for(const hullId of Object.keys(equipment.hulls)){
    const factory=equipment.loadouts.find(entry=>entry.hullId===hullId);
    const stock=describeLoadout(factory.id);
    for(const offer of retrofitOptions(hullId)){
      const before=shipViewSlots(stock.hull,frames[hullId],offer);
      const id=addRetrofitLoadoutId(stock.id,offer.fitMarker,offer.id,offer.mountId);
      const fit=describeLoadout(id);
      assert.ok(fit,hullId+'/'+offer.id+' installed retrofit resolves');
      const after=shipViewSlots(fit.hull,frames[hullId]);
      const beforeById=new Map(before.weapons.map(slot=>[slot.id,slot]));
      for(const slot of after.weapons){
        const marker=beforeById.get(slot.id);
        assert.deepEqual([slot.x,slot.y,slot.anchorX,slot.anchorY],[marker.x,marker.y,marker.anchorX,marker.anchorY],hullId+'/'+slot.id);
      }
    }
  }
});

test('massBar clamps the fill and flags over capacity',()=>{
  assert.deepEqual(massBar(1285,2050).over,false);
  assert.ok(Math.abs(massBar(1025,2050).percent-50)<1e-9);
  assert.deepEqual(massBar(3000,2050),{percent:100,over:true});
  assert.deepEqual(massBar(0,0),{percent:0,over:false});
});
