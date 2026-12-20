// Narrow serialized node-name check for the fixed WIP v003 fixture only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {muzzleReference} from '../reference/transform-v1.mjs';
const root=new URL('../../',import.meta.url),read=p=>readFile(new URL(p,root));
const hull=JSON.parse(await read('content/fixtures/g1/ship.meridian.json'));
const glb=await read('assets/runtime/human/meridian_light_freighter.blockout.v003.glb');
assert.equal(glb.toString('ascii',0,4),'glTF');assert.equal(glb.readUInt32LE(8),glb.length);assert.equal(glb.toString('ascii',16,20),'JSON');
const size=glb.readUInt32LE(12);assert.ok(size>0&&20+size<=glb.length);
const document=JSON.parse(glb.toString('utf8',20,20+size));
function review(mounts,nodes){
  return mounts.flatMap(({id,socket})=>{
    const count=nodes.filter(node=>node.name===socket).length;
    return count===1?[]:[{mount:id,socket,count}];
  });
}
function activeHierarchy(doc,mounts){
  if(!Array.isArray(doc.nodes)||!Array.isArray(doc.scenes)||!Number.isInteger(doc.scene))return false;
  const roots=doc.scenes[doc.scene]?.nodes;if(!Array.isArray(roots))return false;
  const rootIndices=roots.filter(i=>Number.isInteger(i)&&doc.nodes[i]?.name==='meridian_root');
  if(rootIndices.length!==1)return false;
  const root=rootIndices[0],seen=new Set(),stack=[...roots];
  while(stack.length){
    const i=stack.pop();if(!Number.isInteger(i)||!doc.nodes[i]||seen.has(i))return false;
    seen.add(i);const children=doc.nodes[i].children??[];
    if(!Array.isArray(children))return false;
    stack.push(...children);
  }
  const children=doc.nodes[root].children??[];
  return mounts.every(({socket})=>{
    const matches=doc.nodes.flatMap((node,i)=>node.name===socket?[i]:[]);
    return matches.length===1&&seen.has(matches[0])&&children.filter(i=>i===matches[0]).length===1;
  });
}
function fixtureTransforms(doc){
  if(!activeHierarchy(doc,hull.mounts))return false;
  const identity={translationM:[0,0,0],rotationXyzw:[0,0,0,1]};
  const rightProbe={translationM:[0,0,0],rotationXyzw:[0,Math.SQRT1_2,0,Math.SQRT1_2]};
  const convert=node=>{
    if(node.matrix!==undefined||(node.scale!==undefined&&JSON.stringify(node.scale)!=='[1,1,1]'))throw Error('Unsupported fixture transform');
    return {translationM:node.translation??[0,0,0],rotationXyzw:node.rotation??[0,0,0,1]};
  };
  const expected={mount_nose_a:[0,-1,-15],mount_rack_a:[4.5,-1,-4]};
  try{
    const rootIndex=doc.scenes[doc.scene].nodes.find(i=>doc.nodes[i]?.name==='meridian_root');
    const rootTransform=convert(doc.nodes[rootIndex]);
    const [x,y,z,w]=rootTransform.rotationXyzw;
    if(rootTransform.translationM.length!==3||!rootTransform.translationM.every(v=>Number.isFinite(v)&&Math.abs(v)<1e-9)||rootTransform.rotationXyzw.length!==4||![x,y,z,w].every(Number.isFinite)||Math.abs(x)>=1e-9||Math.abs(y)>=1e-9||Math.abs(z)>=1e-9||Math.abs(Math.abs(w)-1)>=1e-9)return false;
    return Object.entries(expected).every(([name,position])=>{
      const socket=convert(doc.nodes.find(node=>node.name===name));
      const result=muzzleReference(identity,rootTransform,socket,identity);
      const right=muzzleReference(identity,rootTransform,socket,rightProbe);
      return result.positionM.every((v,i)=>Math.abs(v-position[i])<1e-9)&&result.direction.every((v,i)=>Math.abs(v-[0,0,-1][i])<1e-9)&&right.direction.every((v,i)=>Math.abs(v-[-1,0,0][i])<1e-9);
    });
  }catch{return false;}
}
test('every selected example mount names exactly one node in the fixed v003 hull GLB',()=>{
  assert.deepEqual(hull.mounts.map(x=>x.socket),['mount_nose_a','mount_rack_a']);
  assert.deepEqual(review(hull.mounts,document.nodes),[]);
});
test('missing or ambiguous asset-scoped socket names are detected',()=>{
  const missing=document.nodes.filter(node=>node.name!=='mount_nose_a');
  assert.deepEqual(review(hull.mounts,missing),[{mount:'nose_a',socket:'mount_nose_a',count:0}]);
  const duplicated=[...document.nodes,{name:'mount_rack_a'}];
  assert.deepEqual(review(hull.mounts,duplicated),[{mount:'rack_a',socket:'mount_rack_a',count:2}]);
});
test('selected sockets are unique direct children of the active scene hull root',()=>{
  assert.equal(activeHierarchy(document,hull.mounts),true);
});
test('inactive, reparented and cyclic socket hierarchies fail',()=>{
  let changed=structuredClone(document),root=changed.nodes.find(n=>n.name==='meridian_root'),socket=changed.nodes.findIndex(n=>n.name==='mount_nose_a');
  root.children=root.children.filter(i=>i!==socket);
  assert.equal(review(hull.mounts,changed.nodes).length,0);assert.equal(activeHierarchy(changed,hull.mounts),false);
  changed=structuredClone(document);root=changed.nodes.find(n=>n.name==='meridian_root');
  root.children=root.children.filter(i=>i!==socket);changed.nodes.find(n=>n.name==='central_hull').children=[socket];
  assert.equal(activeHierarchy(changed,hull.mounts),false);
  changed=structuredClone(document);changed.nodes[socket].children=[0];assert.equal(activeHierarchy(changed,hull.mounts),false);
});
test('v003 root and socket composition matches fixed positions and -Z direction',()=>{
  assert.equal(fixtureTransforms(document),true);
});
test('shifted root, rotated socket or unsupported scale cannot pass the fixture transform check',()=>{
  let changed=structuredClone(document);changed.nodes.find(n=>n.name==='meridian_root').translation=[1,0,0];assert.equal(fixtureTransforms(changed),false);
  changed=structuredClone(document);changed.nodes.find(n=>n.name==='mount_nose_a').rotation=[0,1,0,0];assert.equal(fixtureTransforms(changed),false);
  changed=structuredClone(document);changed.nodes.find(n=>n.name==='mount_rack_a').scale=[2,1,1];assert.equal(fixtureTransforms(changed),false);
  changed=structuredClone(document);changed.nodes.find(n=>n.name==='meridian_root').matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];assert.equal(fixtureTransforms(changed),false);
});
test('root transform comes from the active scene, not an earlier inactive duplicate',()=>{
  const changed=structuredClone(document);
  for(const node of changed.nodes)if(node.children)node.children=node.children.map(i=>i+1);
  for(const scene of changed.scenes)if(scene.nodes)scene.nodes=scene.nodes.map(i=>i+1);
  changed.nodes.unshift({name:'meridian_root',translation:[9,0,0]});
  assert.equal(fixtureTransforms(changed),true);
  changed.nodes[0].translation=[0,0,0];
  changed.nodes[changed.scenes[changed.scene].nodes[0]].translation=[1,0,0];
  assert.equal(fixtureTransforms(changed),false);
});
test('roll around forward is rejected even though forward direction is unchanged',()=>{
  const changed=structuredClone(document);
  changed.nodes.find(n=>n.name==='mount_nose_a').rotation=[0,0,1,0];
  assert.equal(fixtureTransforms(changed),false);
});
test('root identity cannot be hidden by opposite socket offsets',()=>{
  const changed=structuredClone(document),root=changed.nodes.find(n=>n.name==='meridian_root');
  root.translation=[1,0,0];
  for(const name of ['mount_nose_a','mount_rack_a'])changed.nodes.find(n=>n.name===name).translation[0]-=1;
  assert.equal(fixtureTransforms(changed),false);
});
