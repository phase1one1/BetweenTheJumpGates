import test from 'node:test';import assert from 'node:assert/strict';import {captionOffset,crowded} from './flight-cue-offset.mjs';
const viewport={width:1280,height:720}, groups=[{left:330,right:520,top:590,bottom:680},{left:542,right:800,top:590,bottom:680}];
const box=(left,top,width=170,height=28)=>({left,top,right:left+width,bottom:top+height});
test('only intersecting chase captions move above their conflicting instruments',()=>{assert.equal(captionOffset(box(10,300),groups,viewport),null);const source=box(600,620),offset=captionOffset(source,groups,viewport);assert.deepEqual(offset,{x:0,y:-63});assert.equal(source.top+offset.y+28,585);});
test('clamps shifted captions to viewport and accounts for multiple heights',()=>{const o=captionOffset(box(-40,650,180,30),[{left:-20,right:70,top:600,bottom:700},{left:0,right:80,top:550,bottom:600}],{width:400,height:720});assert.deepEqual(o,{x:40,y:-135});});
test('updated bounds use the new viewport',()=>{const c=box(600,620);assert.equal(captionOffset(c,[{left:900,right:1000,top:590,bottom:700}],{width:1920,height:1080}),null);});
import {placeCaption,placeEdgeCue} from './flight-cue-offset.mjs';
test('a close fleet leaves the sight, weapon strip, lead pip and previous captions readable',()=>{
 for(const x of [470,640,730]){
  const occupied=[box(x-25,335,50,50),box(x-225,300,450,22),box(x+30,336,36,50),box(x-36,325,40,30)];
  for(const desired of [box(x-100,300),box(x-100,340,230,36),box(x-80,379),box(x-65,394),box(x-45,375,260)]){
   const {box:b}=placeCaption(desired,occupied,viewport);
   assert.ok(b.top>=0&&b.bottom<=viewport.height&&b.left>=0&&b.right<=viewport.width);
   assert.ok(occupied.every(o=>b.right<=o.left||b.left>=o.right||b.bottom<=o.top||b.top>=o.bottom));
   occupied.push(b);
  }
 }
});
test('captions stay below the header bar and clear of the left panels',()=>{const view={width:1280,height:720},cap={left:20,top:50,right:240,bottom:74},panel={left:38,top:75,right:368,bottom:458};
 const s=placeCaption(cap,[panel],view,{topInset:79});assert.ok(cap.top+s.y>=79);assert.ok(s.box.left>=368||s.box.top>=458||s.box.bottom<=75);
 assert.equal(captionOffset(cap,[],view,{topInset:79}).y,29);assert.equal(captionOffset({...cap,top:100,bottom:124},[],view,{topInset:79}),null);});
test('an edge cue slides clear of panels and keeps its caption beside the arrow',()=>{const view={width:1280,height:720},size={w:200,h:22},panel={left:38,top:75,right:368,bottom:458};
 const u=placeEdgeCue({x:104,y:112},size,[panel],view,{topInset:79});assert.ok(u);
 const a={left:u.x-13,right:u.x+13,top:u.y-13,bottom:u.y+13},c={left:u.caption.left,right:u.caption.left+200,top:u.caption.top,bottom:u.caption.top+22};
 for(const b of [a,c]){assert.ok(!(b.left<panel.right&&b.right>panel.left&&b.top<panel.bottom&&b.bottom>panel.top));assert.ok(b.top>=79);}
 assert.ok(Math.abs((c.left>a.right?c.left-a.right:a.left-c.right))<=8||Math.abs((c.top>a.bottom?c.top-a.bottom:a.top-c.bottom))<=8);
 assert.equal(placeEdgeCue({x:5,y:5},size,[{left:0,top:0,right:1280,bottom:720}],view),null);});
test('a transmission edge cue clears the route and distress panels',()=>{
 const obstacles=[box(386,130,508,97),box(1010,263,255,82),box(965,419,300,135)];
 for(const wanted of [{x:790,y:112},{x:1176,y:300}]){
  const size={w:220,h:28},u=placeEdgeCue(wanted,size,obstacles,viewport,{topInset:79});
  assert.ok(u);
  for(const b of [box(u.x-13,u.y-13,26,26),box(u.caption.left,u.caption.top,size.w,size.h)])
   assert.ok(obstacles.every(o=>b.right<=o.left||b.left>=o.right||b.bottom<=o.top||b.top>=o.bottom));
 }
});

test('a secondary label knows when its full form would cover a warning or another label',()=>{
  const warning={left:560,top:400,right:720,bottom:440};
  assert.equal(crowded({x:640,y:405},'Target · Raider · 120 m',[warning]),true);
  assert.equal(crowded({x:640,y:500},'Target · Raider · 120 m',[warning]),false);
});
