import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissionBeatView} from './mission-beat-view.js';
import {chapterThreeMissions} from '../../content/missions/chapter3.mjs';

function element(){
  return {append(){},setAttribute(){},remove(){},style:{setProperty(){},removeProperty(){}},
    classList:{toggle(){},remove(){}}};
}

function rig(){
  const state={now:1000,selected:undefined,view:false,ready:false,motion:true,spec:null,switches:[]};
  let nextFrame;
  const view=createMissionBeatView({
    doc:{body:element(),createElement:element},
    now:()=>state.now,
    motionAllowed:()=>state.motion,
    raf:callback=>{nextFrame=callback;return 1;},
    renderer:{
      setBeatCamera:spec=>{state.spec=spec;},
      targetViewOps:{
        find:ids=>state.ready && ids.includes('capital')?'traffic:capital':undefined,
        selectedKey:()=>state.selected,
        select:key=>{state.selected=key;},
        viewActive:()=>state.view,
        setView:on=>{state.view=on;state.switches.push(on);},
      },
    },
  });
  return {state,view,frame(){const frame=nextFrame;nextFrame=undefined;assert.ok(frame);frame();}};
}

const focus={entityIds:['capital'],x:100,y:40,z:20};
const gate={id:'arrival',focus,seconds:3,expiresAt:6000,camera:'gate-arrival'};
const reply={id:'reply',focus,seconds:3,expiresAt:9000};

test('adjacent subtitles hold a single shot across a late reply without extending the line',()=>{
  const {state,view,frame}=rig();
  state.ready=true;
  const events=Object.values(chapterThreeMissions.find(m=>m.id==='ch3-severed-dreams').nodes).flatMap(node=>node.events??[]);
  const lines=events.filter(event=>event.beat?.line).map(event=>event.beat.line);
  assert.ok(lines.length>=2);
  const first={...reply,id:'first',continues:true,line:lines[0]};
  view.update([first],true);
  state.now=3900;frame();
  const shot=view.view().shotId;
  assert.equal(state.spec.weight,1);
  assert.deepEqual(view.view().line,lines[0]);
  state.now=4100;frame();
  assert.equal(view.view().line,null);
  assert.equal(view.view().dialogue,true);
  assert.equal(state.spec.weight,1);
  view.update([{...reply,line:lines[1]}],true);frame();
  assert.equal(view.view().shotId,shot);
  assert.deepEqual(view.view().line,lines[1]);
  assert.equal(state.spec.weight,1);
  assert.deepEqual(state.switches,[true]);
  view.skip();frame();
  assert.equal(!!view.view().dialogue,false);
  assert.deepEqual(state.switches,[true,false]);
});

test('a manual camera release persists across a queued reply on the same subject',()=>{
  const {state,view,frame}=rig();
  state.ready=true;
  const line={speaker:'Control',text:'Standing by.'};
  view.update([{...reply,id:'first',line},{...reply,line}],true);
  state.now=3900;frame();
  assert.equal(state.spec.weight,1);
  state.view=false;view.releaseCamera();
  state.now=4050;frame();
  assert.equal(view.view().id,reply.id);
  assert.equal(state.spec.weight,0);
  assert.equal(state.view,false);
});

test('the gate view starts before the contact resolves, then the exchange uses automatic target chase',()=>{
  const {state,view,frame}=rig();
  view.update([{...gate,focus:{...focus,entityIds:[]}},reply],true);
  state.now=2000;frame();
  assert.equal(state.selected,undefined);
  assert.equal(state.view,false);
  assert.equal(state.spec.camera,'gate-arrival');
  assert.ok(state.spec.weight>0);

  state.ready=true;
  view.update([gate,reply],true);
  frame();
  assert.equal(state.selected,'traffic:capital');
  assert.equal(state.view,true);
  state.now=4020;frame();
  assert.equal(view.view().id,reply.id);
  assert.equal(state.spec.camera,null);
  assert.equal(state.selected,'traffic:capital');
  assert.equal(state.view,true);
  assert.deepEqual(state.switches,[true]);

  state.now=7040;frame();
  assert.equal(state.selected,undefined);
  assert.equal(state.view,false);
  assert.deepEqual(state.switches,[true,false]);
  assert.equal(state.spec.weight,0);
});

test('manual target-view release stops the gate shot and camera turn through the rest of the beat',()=>{
  const {state,view,frame}=rig();
  state.ready=true;
  view.update([gate],true);
  state.now=2000;frame();
  assert.equal(state.view,true);

  state.view=false;
  view.releaseCamera();
  frame();
  assert.equal(state.view,false);
  assert.equal(state.spec.camera,null);
  assert.equal(state.spec.weight,0);
});

test('camera motion off leaves both the gate shot and automatic target chase inactive',()=>{
  const {state,view,frame}=rig();
  state.ready=true;state.motion=false;
  view.update([gate],true);
  state.now=2000;frame();
  assert.equal(view.live(),true);
  assert.equal(state.view,false);
  assert.equal(state.selected,undefined);
  assert.equal(state.spec.camera,null);
  assert.equal(state.spec.weight,0);
});

test('without camera motion a quiet view is one cut to the watch framing and one cut back, and Escape leaves the arrow',()=>{
  for(const motion of [false,true]){
    const {state,view,frame}=rig();state.motion=motion;state.now=1000;
    const place={entityIds:[],x:0,y:0,z:-900},held=()=>({id:'run:quiet',hold:true,camera:'watch',focus:place,seconds:5,expiresAt:state.now+5000});
    const weights=[];
    view.update([held()],true);
    for(let i=0;i<60;i++){frame();weights.push(state.spec.weight);assert.equal(state.spec.camera,'watch');state.now+=100;view.update([held()],true);}
    assert.equal(weights.at(-1),1);
    if(motion){assert.equal(weights[0],0);assert.ok(new Set(weights).size>10,'with motion it eases in');}
    else assert.deepEqual([...new Set(weights)],[1],'the first frame is already the whole view');
    // The server stops: full view to the last frame, then the ordinary one.
    if(!motion){while(state.spec){assert.equal(state.spec.weight,1);state.now+=100;view.update([],true);frame();}}
    // Escape: the view goes at once, the look target stays while the server keeps asking, and goes when it stops.
    const again=rig();again.state.motion=motion;
    again.view.update([held()],true);again.frame();again.view.skip();
    for(let i=0;i<20;i++){again.state.now+=1000;again.view.update([{...held(),expiresAt:again.state.now+5000}],true);again.frame();
      assert.equal(again.view.live(),false);assert.equal(again.view.lookAvailable(),true);assert.equal(again.state.spec.camera,null);assert.equal(again.state.spec.weight,0);}
    again.state.now+=5100;again.view.update([],true);assert.equal(again.view.lookAvailable(),false);
  }
});
