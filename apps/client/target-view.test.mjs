import test from 'node:test';
import assert from 'node:assert/strict';
import {chaseOffsets} from './chase-camera.mjs';
import {createTargetView,forwardEdge,screenProjection,shipSelection,sightVisible,targetViewKey} from './target-view.mjs';

const pilot={x:0,y:0,z:0},forward={x:0,y:0,z:1},up={x:0,y:1,z:0};
const selected={group:'traffic',entity:{id:'ship'}};
const args=(target,hullId='meridian')=>({position:pilot,forward,up,selected,target,offsets:chaseOffsets({hullId}),dt:1/60});
const distance=v=>Math.hypot(v.x,v.y,v.z);

test('only selected ships toggle the view and loss or reset clears it',()=>{
  const camera=createTargetView();
  for(const s of [undefined,{group:'chunks',entity:{}},{group:'targets',entity:{oreRock:true}}]){
    assert.equal(shipSelection(s),false);assert.equal(camera.toggle(s),'no-target');
  }
  assert.equal(camera.toggle(selected),'on');assert.ok(camera.active());
  camera.frame({...args(null),selected:undefined});assert.equal(camera.active(),false);
  assert.equal(camera.toggle(selected),'on');camera.reset();assert.equal(camera.active(),false);
  assert.equal(camera.toggle({...selected,entity:{disabled:true}}),'on');assert.equal(camera.toggle(selected),'off');
});
test('orbit remains outside hull, finite and bounded through rear, vertical and coincident targets',()=>{
  for(const hull of ['meridian','sun-hawk','caravan']){
    const camera=createTargetView();camera.toggle(selected);
    let previous;
    for(const target of [{x:0,y:0,z:500},{x:0,y:0,z:-500},{x:0,y:500,z:0},{x:0,y:0,z:0}]){
      for(let i=0;i<120;i++){
        const view=camera.frame(args(target,hull));
        assert.ok(view && Object.values(view).every(v=>Object.values(v).every(Number.isFinite)));
        assert.ok(distance(view.eye)>=chaseOffsets({hullId:hull}).back-.001);
        if(previous)assert.ok(distance({x:view.eye.x-previous.x,y:view.eye.y-previous.y,z:view.eye.z-previous.z})<chaseOffsets({hullId:hull}).back*.05);
        previous=view.eye;
      }
    }
    camera.toggle(selected);
    let result;for(let i=0;i<300;i++)result=camera.frame(args({x:0,y:0,z:100},hull));
    assert.equal(result,null,'returns exactly to ordinary chase');
  }
});
test('forward marker follows camera-space direction with the real behind projection',()=>{
  assert.equal(forwardEdge({x:640,y:360,behind:false},1280,720),null);
  const right=forwardEdge({x:1500,y:360,behind:false},1280,720);
  assert.ok(right.x>640 && right.x<=1250);
  const projection=[1,0,0,0,0,1];
  const projected=screenProjection({x:20,y:5,z:-10},projection,1280,720,1);
  assert.ok(projected.behind);
  const behind=forwardEdge(projected,1280,720);
  assert.ok(behind.x>640 && behind.y<360);
  assert.ok(forwardEdge({x:640,y:360,behind:true},1280,720).y>360);
});
test('an upward nose cue stays clear of the top toolbar and keeps its bearing',()=>{
  const point={x:1480,y:-20,behind:true};
  const edge=forwardEdge(point,1600,1000);
  assert.ok(edge.x>800 && edge.x<=1024 && edge.y>=105);
  assert.equal(edge.angle,Math.atan2(point.y-500,point.x-800));
});
test('offscreen sight is disabled only during target view and transitions',()=>{
  const off={x:1400,y:360,behind:false};
  assert.equal(sightVisible(off,1280,720,true),false);
  assert.equal(sightVisible(off,1280,720,false),true);
  assert.equal(sightVisible({...off,behind:true},1280,720,false),false);
});
test('near-edge boresight and edge cue are mutually exclusive, including small viewports',()=>{
  for(const [width,height] of [[1440,900],[1280,720],[240,160]]){
    for(const point of [{x:width/2,y:height/2,behind:false},{x:width*.03,y:height/2,behind:false},
      {x:width/2,y:height*.03,behind:false},{x:width/2,y:height/2,behind:true}]){
      assert.notEqual(sightVisible(point,width,height,true),!!forwardEdge(point,width,height));
    }
  }
  assert.equal(sightVisible({x:47,y:360,behind:false},1440,900,false),true,'ordinary chase is unchanged');
});
test('camera up stays continuous as the target crosses the vertical pole',()=>{
  const camera=createTargetView();camera.toggle(selected);
  let previous;
  for(let i=0;i<=300;i++){
    const angle=Math.PI*i/300;
    const view=camera.frame(args({x:0,y:500*Math.sin(angle),z:500*Math.cos(angle)}));
    if(previous)assert.ok(view.up.x*previous.x+view.up.y*previous.y+view.up.z*previous.z>.98);
    previous=view.up;
  }
});
test('plain C alone triggers a visual key action under an eligible flight focus',()=>{
  const e={code:'KeyC'};assert.ok(targetViewKey(e,true));assert.equal(targetViewKey(e,false),false);
  for(const modifier of ['repeat','shiftKey','ctrlKey','altKey','metaKey','isContentEditable'])assert.equal(targetViewKey({...e,[modifier]:true},true),false);
  assert.equal(targetViewKey({code:'KeyV'},true),false);
});
