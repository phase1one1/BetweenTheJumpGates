import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissionBeatView} from './mission-beat-view.js';
import {chapterThreeMissions} from '../../content/missions/chapter3.mjs';

function element(){
  const classes=new Set();
  return {append(){},setAttribute(){},remove(){},style:{setProperty(){},removeProperty(){}},classes,
    classList:{toggle(name,on){on?classes.add(name):classes.delete(name);},remove(...names){for(const name of names)classes.delete(name);}}};
}

function rig(){
  const state={now:1000,selected:undefined,view:false,ready:false,motion:true,spec:null,switches:[]};
  let nextFrame;const body=element(),made=[];state.shown=()=>made.find(node=>node.id==='beatPointer')?.hidden===false;state.exit=()=>made.find(node=>node.className==='beat-exit')?.hidden===false;state.classes=body.classes;
  const view=createMissionBeatView({
    doc:{body,createElement:()=>{const node=element();made.push(node);return node;}},
    now:()=>state.now,
    motionAllowed:()=>state.motion,
    raf:callback=>{nextFrame=callback;return 1;},
    renderer:{
      setBeatCamera:spec=>{state.spec=spec;},beatFocusScreen:()=>state.focus,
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
const gate={id:'arrival',focus,seconds:3,expiresAt:6000,camera:'frame',arrival:true};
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
  assert.equal(view.live(),false);assert.deepEqual(view.view().line,lines[1],'the line is finished while the pilot flies');
  assert.deepEqual(state.switches,[true,false]);
  view.update([],false);
  assert.equal(!!view.view().dialogue,false,'a berth or a jump ends the words too');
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
  assert.equal(state.spec.camera,'frame');
  assert.ok(state.spec.weight>0);

  state.ready=true;
  view.update([gate,reply],true);
  frame();
  assert.equal(state.selected,undefined,'a shot with a camera of its own needs no target view');
  assert.equal(state.view,false);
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

test('manual target-view release stops the camera turn through the rest of the beat',()=>{
  const {state,view,frame}=rig();
  state.ready=true;
  view.update([{...gate,camera:undefined}],true);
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

test('without camera motion the loss of a ship is still shown, as one cut that C gives back',()=>{
  const {state,view,frame}=rig();state.motion=false;
  const loss={id:'loss',focus,seconds:8,expiresAt:20000,camera:'impact'};
  view.update([loss],true);const weights=[];
  for(let i=0;i<30;i++){frame();weights.push(state.spec.weight);state.now+=100;}
  assert.deepEqual([...new Set(weights)],[1],'no easing: there at once');
  view.releaseCamera();frame();assert.equal(state.spec.weight,0,'the view is the pilot’s again');
  state.now+=100;frame();assert.equal(state.spec.weight,0,'and stays so');
});

test('a framed shot reaches the camera with its picture and leaves the pilot’s target alone',()=>{
  const {state,view,frame}=rig();
  state.ready=true;state.selected='traffic:raider';
  const shot={id:'framed',focus,seconds:6,expiresAt:9000,camera:'frame',frame:{from:'side'}};
  view.update([shot],true);state.now=3000;frame();
  assert.equal(state.spec.camera,'frame');assert.equal(state.spec.cinematic,true);assert.equal(state.spec.id,'framed');assert.deepEqual(state.spec.frame,{from:'side'});
  assert.equal(state.selected,'traffic:raider');assert.deepEqual(state.switches,[]);
  state.motion=false;frame();
  assert.equal(state.spec.camera,null,'no camera work with story shots off');assert.equal(state.spec.weight,0);
  state.motion=true;view.skip();frame();
  assert.equal(state.spec.camera,null);assert.equal(state.selected,'traffic:raider');
});

test('while any shot has the camera the picture is clean, and only a shot with words or a picture of its own takes the clicks too',()=>{
  const {state,view,frame}=rig();state.ready=true;
  view.update([{...gate,camera:undefined}],true);state.now=2500;frame();
  assert.equal(state.classes.has('beat-shot'),true);assert.equal(state.classes.has('beat-cinematic'),false);assert.equal(state.spec.cinematic,true,'the gate sign goes with the panels');
  state.motion=false;frame();
  assert.equal(state.classes.has('beat-shot'),false,'story shots off: the camera stays with the pilot, and so do the panels');assert.equal(state.spec.cinematic,false);
  state.motion=true;frame();view.skip();frame();
  assert.equal(state.classes.has('beat-shot'),false);
});

test('the look pointer shows where a ship is that the pilot is not looking at, and never at a berth',()=>{
  const {state,view,frame}=rig();state.motion=false;
  const see=(x,y,rest)=>{state.focus={x,y,width:1280,height:720,...rest};frame();return state.shown();};
  view.update([gate],true);state.now=2500;
  assert.equal(see(3000,360),true);assert.equal(see(900,360,{behind:true}),true);assert.equal(see(1150,360),true,'on the screen, but off to the side');
  assert.equal(see(660,330),false,'he is looking at it');
  state.motion=true;assert.equal(see(1150,360),false,'the view has turned to it');
  state.motion=false;assert.equal(see(3000,360),true);assert.equal(view.lookAvailable(),true);
  view.update([gate],false);
  if(view.view().look)assert.equal(see(3000,360),false,'docked');
  assert.equal(view.lookAvailable(),false);
});

test('the lower bar says how to leave for as long as a shot has the camera, and only then',()=>{
  for(const camera of ['frame','impact']){
    const {state,view,frame}=rig();state.ready=true;
    view.update([{...gate,camera}],true);state.now=2500;frame();assert.equal(state.exit(),true,camera);
    view.skip();frame();assert.equal(state.exit(),false,camera+' left');
  }
  const plain=rig();plain.state.ready=true;plain.view.update([{...gate,camera:undefined}],true);plain.state.now=2500;plain.frame();
  assert.equal(plain.state.exit(),false,'any flight key ends an ordinary beat');
  const off=rig();off.state.ready=true;off.state.motion=false;off.view.update([{...gate,camera:'frame'}],true);off.state.now=2500;off.frame();
  assert.equal(off.state.exit(),false,'story shots off: nothing took the view');
});
