import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {createTargetModel} from './target-model.js';
import {ECLIPSE_LIGHT_LAYER,SCENE_LAYERS,TARGET_MODEL_LAYER} from './render-layers.mjs';

function fixture(t){
  const engine=new NullEngine(),scene=new Scene(engine);
  const mainCamera=new FreeCamera('flight',Vector3.Zero(),scene);
  const root=new TransformNode('ship',scene);
  root.position.z=20;
  const item={key:'ship',group:'ships',entity:{id:'ship'}};
  const roots={ships:new Map([['ship',root]])};
  function child(name){
    const mesh=MeshBuilder.CreateBox(name,{},scene);
    mesh.parent=root;mesh.computeWorldMatrix(true);
    return mesh;
  }
  const box=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  const widthWrites=[],holeWrites=[];
  const browser={innerWidth:1280};
  let inlineWidth='',panelTop=420;
  const modelRect=()=>{const width=parseInt(inlineWidth,10) || (browser.innerWidth>650 ? 300 : 130);return box(950,200,width,width*3/4);};
  const panel={getClientRects:()=>[box(1000,panelTop,280,150)]};
  const makeHost=id=>({id,clientLeft:1,clientTop:1,
    getBoundingClientRect:()=>box(940,175,330,63+modelRect().height),
    style:{setProperty:(name,value)=>holeWrites.push([id,name,value])}});
  const card=makeHost('targetCard'),law=makeHost('flightLaw');
  let host=card;
  const canvas={closest:()=>host,getClientRects:()=>[modelRect()],parentElement:{getBoundingClientRect:()=>box(940,190,320,180)},
    style:{get width(){return inlineWidth;},set width(width){inlineWidth=width;widthWrites.push(width);}}};
  t.mock.method(engine,'getRenderingCanvasClientRect',()=>box(0,0,browser.innerWidth,720));
  globalThis.window=browser;
  globalThis.document={querySelector:()=>panel};
  const view=createTargetModel(scene,canvas,()=>({selected:item}),roots,mainCamera);
  const frame=(now,pilot=Vector3.ZeroReadOnly)=>view.frame(now,pilot,Vector3.UpReadOnly,false);
  t.after(()=>{delete globalThis.window;delete globalThis.document;view.dispose();scene.dispose();engine.dispose();});
  return {child,root,item,roots,scene,frame,browser,modelRect,widthWrites,holeWrites,movePanel:top=>{panelTop=top;},board:()=>{host=law;}};
}

test('target framing uses current ship transforms across selection changes and late hull parts',t=>{
  const {child,root,item,roots,scene,frame}=fixture(t);
  child('hull');
  // Simulate a contact moved by the snapshot before the next scene render.
  root.position.z=1300;
  frame(0);
  const camera=scene.activeCameras[1];
  assert.ok(camera.orthoTop<3,`stale bounds made the target tiny: ${camera.orthoTop}`);
  const initial=camera.orthoTop;
  root.rotation.y=1.2;root.position.z=1500;
  frame(110);
  assert.equal(camera.orthoTop,initial);
  const other=new TransformNode('other',scene);
  other.position.z=603;
  const part=MeshBuilder.CreateBox('other hull',{size:10},scene);part.parent=other;
  roots.ships.set('other',other);item.entity.id='other';
  frame(120);
  assert.ok(camera.orthoTop>8 && camera.orthoTop<10);
  item.entity.id='ship';
  const late=child('late hull');late.position.x=10;
  frame(130);
  assert.ok(camera.orthoTop>10 && camera.orthoTop<12);
  const later=child('another hull');later.position.x=20;
  frame(240);
  assert.ok(camera.orthoTop>20 && camera.orthoTop<22);
});

test('target card fits without repeated writes and realigns on resize, panel movement and boarding',t=>{
  const {child,scene,frame,browser,modelRect,widthWrites,holeWrites,movePanel,board}=fixture(t);
  child('hull');
  frame(0);
  assert.deepEqual(widthWrites,['232px']);
  assert.equal(holeWrites.length,4);
  const camera=scene.activeCameras[1],start=camera.position.clone();
  frame(110,new Vector3(8,0,0));
  assert.deepEqual(widthWrites,['232px']);
  assert.equal(holeWrites.length,4);
  assert.notDeepEqual(camera.position.asArray(),start.asArray());
  assert.equal(camera.viewport.width,modelRect().width/browser.innerWidth);

  movePanel(460);
  frame(260); // a panel that moved is seen within the quarter second
  assert.deepEqual(widthWrites,['232px','','285px']);
  assert.equal(camera.viewport.height,modelRect().height/720);
  browser.innerWidth=640;
  frame(370);
  assert.equal(widthWrites.at(-1),'');
  assert.equal(camera.viewport.width,130/640);
  assert.deepEqual(holeWrites.at(-2),['targetCard','--hw','130px']);

  browser.innerWidth=1280;
  board();
  frame(480);
  assert.deepEqual(widthWrites,['232px','','285px','']);
  assert.equal(camera.viewport.width,300/1280);
  assert.ok(holeWrites.some(([id,key,value])=>id==='targetCard' && key==='--hw' && value==='0px'));
  assert.deepEqual(holeWrites.at(-2),['flightLaw','--hw','300px']);
});

test('target card waits for late children and preserves their eclipse-light bit',t=>{
  const {child,scene,frame}=fixture(t);
  frame(0);
  assert.equal(scene.activeCameras.length,0);
  const mesh=child('hull');
  mesh.layerMask=SCENE_LAYERS|ECLIPSE_LIGHT_LAYER;
  frame(17);
  assert.equal(scene.activeCameras.length,2);
  assert.equal(mesh.layerMask,SCENE_LAYERS|ECLIPSE_LIGHT_LAYER|TARGET_MODEL_LAYER);
  mesh.isVisible=false;
  frame(120);
  assert.equal(mesh.layerMask,SCENE_LAYERS|ECLIPSE_LIGHT_LAYER);
});
