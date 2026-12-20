import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build,preview} from 'vite';
import {chromium} from '@playwright/test';
import {shipSales} from '../../packages/sim/flight-content.mjs';

// Capture the same meshes, finishes and hardpoints used by the space renderer.
const plan=process.argv.includes('--mounts');
const selected=process.argv.find(arg=>arg.startsWith('--hull='))?.slice(7);
const staging=plan?'.toolchain/mount-art-render':'.toolchain/shipyard-art-render';
const height=plan?720:400;
await mkdir(staging,{recursive:true});
await writeFile(staging+'/index.html','<!doctype html><canvas width="720" height="400"></canvas><script type="module" src="./render.js"></script>');
await writeFile(staging+'/render.js',`
  import {Engine} from '@babylonjs/core/Engines/engine.js';
  import {Scene} from '@babylonjs/core/scene.js';
  import {Camera} from '@babylonjs/core/Cameras/camera.js';
  import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
  import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
  import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
  import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
  import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
  import {createShuttleFactory} from '/apps/client/shuttle.js';
  import {createShipEffects} from '/apps/client/ship-effects.js';

  const canvas=document.querySelector('canvas');
  const engine=new Engine(canvas,true,{alpha:true,preserveDrawingBuffer:true,adaptToDeviceRatio:false});
  engine.setSize(720,${height});
  const scene=new Scene(engine);
  scene.clearColor=new Color4(0,0,0,0);
  const camera=new FreeCamera('catalog camera',Vector3.Zero(),scene);
  camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ=.1;
  const lighting=new HemisphericLight('hangar bounce',new Vector3(.1,1,.5),scene);
  lighting.intensity=1.03;lighting.groundColor=new Color3(.21,.34,.43);
  const key=new DirectionalLight('overhead',new Vector3(-.45,-.72,-.3),scene);
  key.intensity=1.42;key.diffuse=new Color3(1,.92,.81);
  const rim=new DirectionalLight('rim',new Vector3(.65,-.14,.65),scene);
  rim.intensity=.54;rim.diffuse=new Color3(.6,.81,1);
  const hull=createShuttleFactory(scene);
  const mount=createShipEffects(scene);
  const direction=new Vector3(1.05,.61,1.4).normalize();
  const right=Vector3.Cross(Vector3.Up(),direction).normalize();
  const up=Vector3.Cross(direction,right).normalize();
  engine.runRenderLoop(()=>scene.render());
  window.renderHull=async(hullId,loadoutId)=>{
    const root=hull(hullId,hullId);
    const owned=root.metadata?.ownedMaterials && new Set(root.getChildMeshes().map(mesh=>mesh.material).filter(Boolean));
    const {min,max}=root.getHierarchyBoundingVectors();
    const center=min.add(max).scale(.5);
    const half=max.subtract(min).scale(.5);
    const projected=axis=>Math.abs(axis.x)*half.x+Math.abs(axis.y)*half.y+Math.abs(axis.z)*half.z;
    const aspect=720/${height};
    const top=${plan}?1.14*Math.max(half.z,half.x):1.12*Math.max(projected(up),projected(right)/aspect);
    if(${plan}){
      camera.position.copyFrom(center.add(new Vector3(0,half.length()*4,0)));
      camera.rotationQuaternion=Quaternion.RotationAxis(Vector3.Right(),Math.PI/2);
    }else{
      camera.position.copyFrom(center.add(direction.scale(half.length()*4)));
      camera.setTarget(center);
    }
    camera.orthoTop=top;camera.orthoBottom=-top;
    camera.orthoLeft=-top*aspect;camera.orthoRight=top*aspect;
    if(!${plan})mount(root,hullId,loadoutId);
    await scene.whenReadyAsync();
    await new Promise(done=>scene.onAfterRenderObservable.addOnce(done));
    const pixels=canvas.toDataURL('image/webp',.92);
    root.dispose();
    for(const material of owned || [])material.dispose();
    return {pixels,frame:[center.x,center.z,top,half.x,half.z].map(n=>Number(n.toFixed(4)))};
  };
`);
const outDir=resolve(staging,'dist');
await build({configFile:false,logLevel:'error',build:{outDir,rollupOptions:{input:resolve(staging,'index.html')}}});
const app=await preview({configFile:false,build:{outDir},preview:{host:'127.0.0.1',port:5193,strictPort:true}});
let browser;
try {
  browser=await chromium.launch({args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:720,height:400}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:5193/'+staging+'/index.html',{waitUntil:'commit'});
  await page.waitForFunction(()=>typeof window.renderHull==='function');
  const directory=resolve(plan?'apps/client/mount-art':'apps/client/shipyard-art');
  const frames=plan&&selected?JSON.parse(await readFile(resolve(directory,'frames.json'),'utf8')):{};
  await mkdir(directory,{recursive:true});
  for(const {hullId,loadoutId} of shipSales.filter(sale=>!selected || sale.hullId===selected)) {
    const {pixels:url,frame}=await page.evaluate(([id,fit])=>window.renderHull(id,fit),[hullId,loadoutId]);
    frames[hullId]=frame;
    assert.match(url,/^data:image\/webp;base64,/);
    const bytes=Buffer.from(url.split(',')[1],'base64');
    assert.ok(bytes.length>2000,hullId+' produced a blank render');
    await writeFile(resolve(directory,hullId+'.webp'),bytes);
    console.log('Rendered '+hullId);
  }
  if(plan)await writeFile(resolve(directory,'frames.json'),JSON.stringify(frames,null,2)+'\n');
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  app.httpServer?.closeAllConnections();
  await new Promise(done=>app.httpServer.close(done));
}
