import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {createCoverView} from './cover-view.js';
import {createSearchLights,passingAim,BEAM_LENGTH,BEAM_RADIUS} from './search-lights-view.js';

const B={Engine,Color3,Vector3,Matrix,Quaternion,StandardMaterial,MeshBuilder,Mesh,VertexData,TransformNode};
const spec=over=>({entityId:'b',covered:true,within:120,below:true,keel:-20,half:[126,188],...over});
function scene(){
  const engine=new NullEngine(),s=new Scene(engine),roots=new Map();
  for(const [id,x,y,z] of [['b',0,0,0],['c1',220,45,-100],['c2',-220,45,-100],['me',300,-60,0]]){const root=new TransformNode(id,s);root.position.set(x,y,z);roots.set(id,root);}
  return {s,roots,resolve:id=>roots.get(id),meshes:name=>s.meshes.filter(mesh=>mesh.name===name)};
}
test('the belly of the ship that hides the pilot takes a colour of its own, and it goes with its ship and its material',()=>{
  const c=scene(),lit=[{from:new Vector3(150,-30,-200),aim:new Vector3(0,0,1)}],view=createCoverView(B,c.s,{resolve:c.resolve,beams:()=>lit}),before=c.s.materials.length;
  const hull=MeshBuilder.CreateBox('hull',{width:200,height:40,depth:300},c.s);hull.parent=c.roots.get('b');hull.position.y=5;
  const plume=MeshBuilder.CreateBox('drive plume',{size:900},c.s);plume.parent=c.roots.get('b');
  view.set(spec());for(let t=0;t<3;t+=.05)view.update(t);const [skin]=c.meshes('cover belly');assert.ok(skin);assert.equal(skin.parent,c.roots.get('b'));
  const box=skin.getBoundingInfo().boundingBox;assert.ok(box.maximum.z<152&&box.maximum.x<102,'the hull, not its exhaust');assert.ok(box.minimum.y<-15,'where the hull is');
  const tint=()=>skin.material._vectors3.tint,green=tint();assert.ok(green.y>green.z,'green while hidden');
  view.set(spec({covered:false}));for(let t=3;t<6;t+=.05)view.update(t);assert.ok(tint().z>tint().y,'blue in the open');
  view.set(null);view.update(7);assert.equal(skin.isEnabled(),false);
  view.dispose();assert.equal(c.meshes('cover belly').length,0);assert.equal(c.s.materials.length,before);
});
test('in a pass each scanner shines ahead along the ship’s hull, the far one over the pilot’s head and the near one past his wing; in the open the light finds the pilot; afterwards nothing is left',()=>{
  const c=scene(),lights=createSearchLights(B,c.s,{resolve:c.resolve,pilot:()=>c.roots.get('me')}),before=c.s.materials.length;
  const nodes=()=>c.s.transformNodes.filter(node=>node.name==='search light');
  const me=c.roots.get('me');me.position.set(20,-60,150);
  lights.set(spec());lights.update(1);assert.equal(nodes().length,0,'dark between passes');
  lights.set(spec({sweep:{by:['c1','c2'],left:4}}));lights.update(1.1);assert.equal(nodes().length,2);
  const ahead=node=>{node.computeWorldMatrix(true);return Vector3.TransformNormal(new Vector3(0,0,1),node.getWorldMatrix());};
  assert.equal(lights.beams().length,2);
  const [near,far]=nodes();for(const node of [near,far])assert.ok(ahead(node).x*node.position.x<0,'in toward the hull');
  assert.ok(ahead(far).z>.9,'along the hull');assert.ok(far.position.y+ahead(far).y*200>-60,'over a pilot at the depth to fly at');
  const spot=Vector3.Dot(me.position.subtract(near.position),ahead(near)),miss=near.position.add(ahead(near).scale(spot)).subtract(me.position).length(),wide=BEAM_RADIUS*spot/BEAM_LENGTH;
  assert.ok(miss>wide&&miss<wide+25,'its edge goes by a few metres from him: '+miss+', '+wide);
  assert.equal(passingAim({x:150,y:0,z:80},{x:0,y:-60,z:150}),null,'beside him it shines on the way it did');
  me.position.set(300,-60,0);me.computeWorldMatrix(true);
  lights.set(spec({covered:false,sweep:{by:['c1','c2'],left:3}}));for(let t=1.2;t<4;t+=.05)lights.update(t);
  for(const node of nodes()){const to=c.roots.get('me').position.subtract(node.position).normalize();assert.ok(Vector3.Dot(ahead(node),to)>.95,'on the pilot');}
  lights.set(null);lights.update(5);assert.equal(lights.beams().length,0);assert.equal(nodes().length,0);assert.equal(c.meshes('search light').length,0);assert.equal(c.s.materials.length,before);
});
