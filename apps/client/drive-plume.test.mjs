import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {driveSockets} from '../../packages/sim/drive-plume.mjs';

test('hazard nozzle centers and diameters match the fleet models after scaling',async()=>{
  const hooks=registerHooks({load(url,context,next){
    const module=next(url,context);
    if(url.endsWith('/fleet-paint.js')){
      // Resolve the Vite image glob to a blank tile. Paint does not affect sockets.
      const blankTile='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
      module.source=String(module.source).replace(/const art=import.meta.glob[^\n]*/,`const art=new Proxy({}, {get:()=> '${blankTile}'});`);
    }
    return module;
  }});
  const engine=new NullEngine(),scene=new Scene(engine);
  const originalDocument=globalThis.document;
  const blank=()=>{},image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  const gradient={addColorStop:blank};
  const canvasContext=new Proxy({createImageData:image,getImageData:(_x,_y,w,h)=>image(w,h)},
    {get:(target,key)=>target[key]??(key==='createRadialGradient'||key==='createLinearGradient'?()=>gradient:blank)});
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>canvasContext});
  globalThis.document={createElement:()=>engine.createCanvas(),removeEventListener:blank};
  try{
    const {createFleetHull}=await import('./fleet-hulls.js');
    const {createWhiteStar}=await import('./white-star.js');
    const {createCaravanFreighter}=await import('./caravan-freighter.js');
    const {createMinbariFlyer}=await import('./minbari-flyer.js');
    const fleet=['artemis','bulk-freighter','cargo','cargo-crate','dagkar','dark-ship','earth-wreck-disc','earth-wreck-engine','earth-wreck-hull','earthforce-one','gallery-breacher','gallery-carrier','gallery-scout','gquan','grid-satellite','hyperion','maximus','nova','octurion',
      'olympus','omega','omega-hybrid','salt-jackal','shadow-fighter','shadow-planet-killer','shadow-scout','shadow-vessel','shadow-wreck','sharlin',
      'sun-hawk','technomage','thentus','thunderbolt','tinashi','tloth','torotha','vorchan','vorlon-fighter','vorlon-planet-killer','vorlon-transport'];
    const custom={caravan:createCaravanFreighter,'white-star':createWhiteStar,flyer:createMinbariFlyer};
    for(const id of [...fleet,...Object.keys(custom)]){
      const root=custom[id]?custom[id](scene):createFleetHull(scene,id),[aft,bow]=driveSockets(id);
      const {driveSockets:actualAft=[],brakeSockets:actualBow=[]}=root.metadata??{};
      for(const [sockets,actual] of [[aft,actualAft],[bow,actualBow]]){
        assert.equal(sockets.length,actual.length,id);
        for(let i=0;i<sockets.length;i++){
          for(let k=0;k<4;k++)assert.ok(Math.abs(sockets[i][k]-actual[i][k])<1e-7,`${id} socket ${i} component ${k}`);
        }
      }
      root.dispose();
    }
  }finally{
    hooks.deregister();
    engine.dispose();
    if(originalDocument===undefined)delete globalThis.document;
    else globalThis.document=originalDocument;
  }
});
