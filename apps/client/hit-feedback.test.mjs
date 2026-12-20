import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {createHitFeedback} from './hit-feedback.js';
import {createShieldShells} from './shield-shell.js';

function markers(){
  const all={};
  const parent={append(...nodes){for(const node of nodes)all[node.className]=node;}};
  const doc={body:parent,createElement:()=>({
    style:{},setAttribute(){},plays:[],
    getAnimations(){return this.plays.filter(a=>a.playState==='running');},
    animate(frames,options){
      const animation={frames,options,currentTime:0,playState:'running',cancel(){this.playState='idle';}};
      this.plays.push(animation);
      return animation;
    }
  })};
  const ui=createHitFeedback({reticle:parent,doc});
  let tick=0;
  function sync(...impacts){return ui.sync({tick:++tick,impacts},'me');}
  sync();
  return {ui,sync,marker:all['hit-marker'],ring:all['shield-break-marker'],kill:all['kill-marker']};
}

const contact=(id,layer,options={})=>({id,layer,targetId:'ship',ownerId:'me',weaponId:'lumen',...options});
test('only a confirmed own shield break cues the ring, including spill into armour',()=>{
  const {marker,ring,kill,sync}=markers();
  const colours=new Set();
  for(const layer of ['shield','armor','hull']){
    sync(contact(layer,layer));
    colours.add(marker.style.color);
  }
  assert.equal(colours.size,3);
  sync(contact(1,'shield',{ownerId:'ally',shieldBreak:true}),contact(2,'shield',{ownerId:'npc',targetId:'me',shieldBreak:true}));
  assert.equal(ring.plays.length,0);
  const breakHit=contact(3,'armor',{shieldBreak:true});
  sync(breakHit);sync(breakHit);
  assert.equal(ring.plays.length,1);
  sync(contact(4,'destruction',{targetId:'missile-4'}));
  assert.equal(kill.plays.length,0);
  sync(contact(5,'destruction'));
  assert.equal(kill.plays.length,1);
});

test('confirmed sustained hits extend a single pulse, then expire when contact stops',()=>{
  const {ui,marker,sync}=markers();
  const beam={weaponId:'rangerNeutron'};
  sync(contact(1,'shield',beam));
  const pulse=marker.plays[0];
  pulse.currentTime=300;
  sync(contact(2,'hull',beam));
  assert.equal(marker.plays.length,1);
  assert.ok(pulse.currentTime<300 && pulse.currentTime>0);
  assert.equal(pulse.frames.at(-1).opacity,0);
  sync(contact(3,'hull'));
  assert.equal(pulse.playState,'idle');
  ui.reset();
  assert.equal(marker.getAnimations().length,0);
  sync(contact(4,'hull',beam));
  assert.equal(marker.plays.length,2,'old contacts in first snapshot after a jump are silent');
});

test('shield collapse reuses one fitted shell and releases it even when its parent dies',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const shells=createShieldShells(scene);
  function ship(){
    const root=new TransformNode('ship',scene);
    MeshBuilder.CreateBox('hull',{size:10},scene).parent=root;
    return root;
  }
  const point={localPoint:[0,0,5]},root=ship();
  const flash=h=>shells.trigger(h,weapons.lumen,point);
  const collapse=h=>shells.trigger(h,weapons.lumen,{...point,shieldBreak:true});
  assert.ok(flash(root));
  const mesh=root.getChildMeshes().find(m=>m.name.startsWith('shield shell'));
  assert.ok(mesh.isEnabled());
  assert.ok(collapse(root));
  assert.equal(shells.live,1);
  shells.frame(.51);
  assert.ok(mesh.isEnabled());
  shells.frame(.4);
  assert.equal(shells.live,0);
  assert.equal(mesh.parent,null);
  assert.ok(flash(root));
  shells.frame(.51);
  assert.equal(shells.live,0,'normal flash restores shorter lifetime');
  const count=scene.meshes.length;
  collapse(root);
  root.dispose();
  shells.frame(.1);
  const next=ship();
  assert.ok(flash(next));
  assert.ok(next.getChildMeshes().some(m=>m.name.startsWith('shield shell') && m.isEnabled()));
  assert.equal(scene.meshes.length,count);
  shells.clear();
  assert.equal(shells.live,0);
});
