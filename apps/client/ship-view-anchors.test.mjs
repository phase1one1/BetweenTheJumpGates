import assert from 'node:assert/strict';
import test from 'node:test';
import frames from './mount-art/frames.json' with {type:'json'};
import table from './mount-art/internal-anchors.json' with {type:'json'};
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import {describeLoadout,retrofitOptions} from '../../packages/sim/flight-content.mjs';
import {shipViewSlots} from './ship-view-layout.mjs';
import {anchorFor,leaderHitsBox,placeInternals,RELOAD_CORNER,silhouette,SLOT_BOX,SYSTEM_BOX,visibleLeaderSegments} from './ship-view-anchors.mjs';

function placementFor(hullId,{retrofit=true}={}) {
  const loadout=equipment.loadouts.find(entry=>entry.hullId===hullId),fit=describeLoadout(loadout.id);
  const layout=shipViewSlots(fit.hull,frames[hullId],retrofit?retrofitOptions(hullId)?.[0]:undefined);
  const ids=[...layout.internals.map(mount=>mount.id),'auxiliary'];
  return {layout,ids,placed:placeInternals({table,hullId,frame:frames[hullId],ids})};
}

test('every hull places every internal slot inside the view box, off the weapon slots, in input order',()=>{
  assert.equal(Object.keys(equipment.hulls).length,44);
  for(const hullId of Object.keys(equipment.hulls)){
    const {layout,ids,placed}=placementFor(hullId);
    assert.deepEqual(placed.map(slot=>slot.id),ids,hullId+' keeps focus order');
    for(const slot of placed){
      for(const [name,value] of [['x',slot.x],['y',slot.y],['anchorX',slot.anchorX],['anchorY',slot.anchorY]])
        assert.ok(value>=0&&value<=100,`${hullId}/${slot.id} ${name}=${value} inside the view box`);
      assert.ok(slot.x-SYSTEM_BOX.halfWidth>=0&&slot.x+SYSTEM_BOX.halfWidth<=100,hullId+'/'+slot.id+' label inside horizontally');
      assert.ok(slot.y-SYSTEM_BOX.halfHeight>=0&&slot.y+SYSTEM_BOX.halfHeight<=100,hullId+'/'+slot.id+' label inside vertically');
      for(const weapon of layout.weapons)
        assert.ok(Math.abs(weapon.x-slot.x)>=SYSTEM_BOX.halfWidth+SLOT_BOX.halfWidth,`${hullId}: ${slot.id} clears weapon ${weapon.id}`);
    }
    for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++)
      assert.ok(Math.abs(placed[i].x-placed[j].x)>=13||Math.abs(placed[i].y-placed[j].y)>=15.5,`${hullId}: ${placed[i].id} and ${placed[j].id} do not overlap`);
  }
});

test('outside columns use shared rows across the fleet and mirror the two capital reactor bays',()=>{
  for(const hullId of Object.keys(equipment.hulls)){
    const {placed}=placementFor(hullId);
    const left=placed.filter(slot=>slot.x<50),right=placed.filter(slot=>slot.x>50);
    assert.ok(Math.abs(left.length-right.length)<=1,hullId+' balanced slot count');
    assert.equal(left[0].x+right[0].x,100,hullId+' mirrored columns');
    assert.ok(left.every(slot=>slot.x===left[0].x)&&right.every(slot=>slot.x===right[0].x),hullId+' aligned columns');
    const shared=left.filter(slot=>right.some(other=>other.y===slot.y)).length;
    assert.equal(shared,Math.min(left.length,right.length),hullId+' shared rows');
    const aux=placed.find(slot=>slot.id==='aux-reactor');
    if(aux){
      const main=placed.find(slot=>slot.id==='reactor');
      assert.equal(main.y,aux.y,hullId+' reactor row');
      assert.equal(main.x+aux.x,100,hullId+' mirrored reactors');
    }
  }
});

test('the top right corner stays clear for Reload all on every hull, its guns and system slots alike',()=>{
  const clears=(slot,box)=>slot.x+box.halfWidth<=RELOAD_CORNER.left||slot.y-box.halfHeight>=RELOAD_CORNER.bottom;
  for(const hullId of Object.keys(equipment.hulls))for(const retrofit of [true,false]){
    const {layout,placed}=placementFor(hullId,{retrofit});
    for(const slot of placed)assert.ok(clears(slot,SYSTEM_BOX),`${hullId}: ${slot.id} is under the button`);
    for(const weapon of layout.weapons)assert.ok(clears(weapon,SLOT_BOX),`${hullId}: weapon ${weapon.id} is under the button`);
  }
  // A right column too full for the rows under the corner is squeezed under it.
  const ids=Array.from({length:12},(_,index)=>'extra-'+index);
  for(const slot of placeInternals({table,hullId:'meridian',frame:frames.meridian,ids}))assert.ok(clears(slot,SYSTEM_BOX),slot.id);
});

test('revealed guides never pass under a slot or label, hull by hull',()=>{
  for(const hullId of Object.keys(equipment.hulls)){
    const {layout,placed}=placementFor(hullId);
    const slots=[...layout.weapons,...placed];
    for(const slot of slots)for(const segment of visibleLeaderSegments(slot,slots)){
      for(const other of slots){
        const {halfWidth,halfHeight}=other.side?SYSTEM_BOX:SLOT_BOX;
        const content={halfWidth:halfWidth-.001,halfHeight:halfHeight-.001};
        assert.equal(leaderHitsBox(segment,other,content),false,`${hullId}/${slot.id} guide clears ${other.id}`);
      }
    }
  }
});

test('the owner layout: drive and thrusters aft, scanner at the bow, reactor mid-aft on the centre line',()=>{
  const {placed}=placementFor('meridian'),at=id=>placed.find(slot=>slot.id===id);
  assert.ok(at('scanner').anchorY<20&&Math.abs(at('scanner').anchorX-50)<1,'scanner near the bow, on the centre line');
  assert.ok(at('drive').anchorY>75&&at('thrusters').anchorY>70,'drive and thrusters at the stern');
  assert.ok(at('reactor').anchorY>55&&at('reactor').anchorY<75&&Math.abs(at('reactor').anchorX-50)<1,'reactor mid-aft');
  assert.ok(at('utility').anchorX<50&&at('plating').anchorX>50,'shield and armor on opposite hull sides');
  assert.ok(at('marines').anchorY>35&&at('marines').anchorY<65,'marines amidships');
  const half=silhouette(frames.meridian).halfWidth;
  for(const slot of placed)assert.ok(Math.abs(slot.anchorX-50)<=half+0.01,slot.id+' anchor is on the hull silhouette');
  for(const slot of placed)assert.ok(Math.abs(slot.x-50)>half,slot.id+' box sits outside the Meridian silhouette');
});

test('a guide runs to its true anchor when clear, with a gap behind a blocking icon',()=>{
  const slot={x:10,y:50,side:'left',anchorX:75,anchorY:50};
  const blocker={x:50,y:50};
  const segments=visibleLeaderSegments(slot,[slot,blocker]);
  assert.deepEqual(segments,[
    {from:{x:19.5,y:50},to:{x:43.5,y:50}},
    {from:{x:56.5,y:50},to:{x:75,y:50}},
  ]);
});

test('an unknown hull, missing frame data and unknown slot ids still lay out sensibly',()=>{
  const ids=['scanner','drive','reactor','plating','mystery-a','mystery-b','mystery-c'];
  const placed=placeInternals({table,hullId:'no-such-hull',frame:undefined,ids});
  assert.deepEqual(placed.map(slot=>slot.id),ids);
  assert.equal(silhouette(undefined).fallback,true);assert.equal(silhouette([0,0,'x']).fallback,true);
  assert.equal(silhouette(frames.meridian).fallback,false);
  for(const slot of placed){
    assert.ok(slot.x>=0&&slot.x<=100&&slot.y>=0&&slot.y<=100&&slot.anchorX>=0&&slot.anchorX<=100&&slot.anchorY>=0&&slot.anchorY<=100,slot.id);
  }
  assert.deepEqual(placed.filter(slot=>slot.fallback).map(slot=>slot.id),['mystery-a','mystery-b','mystery-c']);
  assert.equal(placeInternals({table:undefined,hullId:'x',frame:undefined,ids:['drive']}).length,1,'no table at all');
  assert.equal(placeInternals({table,hullId:'x',frame:frames.meridian,ids:[]}).length,0);
});

test('hull overrides and metre offsets in the anchor table win over the defaults',()=>{
  const custom={...table,hulls:{meridian:{drive:{u:.5,lat:.5,side:'right'},scanner:{offset:[0,0,10],side:'left'}}}};
  const drive=anchorFor(custom,'meridian',frames.meridian,'drive'),plain=anchorFor(table,'meridian',frames.meridian,'drive');
  assert.ok(drive.y<plain.y&&drive.x>50);
  const scanner=anchorFor(custom,'meridian',frames.meridian,'scanner');
  assert.ok(scanner.y<30&&Math.abs(scanner.x-50)<.01);
  assert.equal(anchorFor(custom,'kestrel',frames.kestrel,'drive').y,plain.y===anchorFor(table,'kestrel',frames.kestrel,'drive').y?plain.y:NaN,'other hulls unaffected');
  assert.equal(anchorFor(table,'meridian',frames.meridian,'utility').side,'left','aliases resolve to the shield entry');
  assert.equal(anchorFor(table,'meridian',frames.meridian,'nonsense'),undefined);
});

test('leaderHitsBox detects a line through a slot and ignores one beside it',()=>{
  const line={from:{x:0,y:50},to:{x:100,y:50}};
  assert.equal(leaderHitsBox(line,{x:50,y:50}),true);
  assert.equal(leaderHitsBox(line,{x:50,y:80}),false);
});

test('more slots than spots still places every slot',()=>{
  const ids=Array.from({length:30},(_,index)=>'extra-'+index);
  const placed=placeInternals({table,hullId:'meridian',frame:frames.meridian,ids});
  assert.equal(placed.length,30);
  for(const slot of placed)assert.ok(slot.x>=0&&slot.x<=100&&slot.y>=0&&slot.y<=100);
});
