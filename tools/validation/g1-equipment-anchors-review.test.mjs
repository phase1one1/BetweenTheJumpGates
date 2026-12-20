import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root = new URL('../../',import.meta.url);
const ledger = JSON.parse(await readFile(new URL('./g1-wip-source-bindings.draft.json',import.meta.url)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const readJson = async path => JSON.parse(await readFile(new URL(path,root)));
const configs = [
  {candidate:'cannon_v001',source:'assets/source/human/light-pulse/generate.mjs',runtime:'assets/runtime/human/light_pulse_cannon.blockout.v001.glb',root:'weapon_root',anchors:{mount_interface:[0,0,0],muzzle_01:[0,0,-3.6]}},
  {candidate:'scanner_v002',source:'assets/source/human/cargo-scanner/generate-v002.mjs',runtime:'assets/runtime/human/cargo_scanner.blockout.v002.glb',root:'scanner_root',anchors:{install_origin:[0,0,0],sensor_aperture_01:[0,0,-0.7]}},
];
function inspect(doc, config) {
  const roots=doc.nodes.filter(n=>n.name===config.root);assert.equal(roots.length,1);
  const root=roots[0];for(const prop of ['translation','rotation','scale','matrix']) assert.equal(root[prop],undefined);
  for(const [name,position] of Object.entries(config.anchors)) {
    const indexes=doc.nodes.flatMap((n,i)=>n.name===name?[i]:[]);assert.equal(indexes.length,1);
    const node=doc.nodes[indexes[0]];assert.ok(root.children.includes(indexes[0]));assert.deepEqual(node.translation,position);
    for(const prop of ['rotation','scale','matrix','mesh','children']) assert.equal(node[prop],undefined);
  }
}
test('G1 loadout uses candidate names while WIP source, GLB and local anchor hierarchy match reviewed bytes',async()=>{
  const loadout=await readJson('content/fixtures/g1/loadout.meridian.json');
  assert.ok(loadout.installed.some(x=>x.mountId==='nose_a' && x.outfitId==='outfit.human.light_pulse_cannon'));
  assert.ok(loadout.installed.some(x=>x.slotId==='utility_a' && x.outfitId==='outfit.human.cargo_scanner'));
  for(const config of configs) {
    const entries=ledger.entries.filter(x=>x.candidate===config.candidate);assert.equal(entries.length,1);
    const entry=entries[0];assert.equal(entry.source,config.source);assert.equal(entry.runtime,config.runtime);
    assert.equal(hash(await readFile(new URL(config.source,root))),entry.sourceSha256);
    const bytes=await readFile(new URL(config.runtime,root));assert.equal(hash(bytes),entry.runtimeSha256);
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);assert.equal(bytes.toString('ascii',16,20),'JSON');
    const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));inspect(doc,config);
    const moved=structuredClone(doc);moved.nodes.find(n=>n.name===Object.keys(config.anchors)[1]).translation[2]+=1;assert.throws(()=>inspect(moved,config));
    const duplicated=structuredClone(doc);duplicated.nodes.push({...duplicated.nodes.find(n=>n.name===Object.keys(config.anchors)[0])});assert.throws(()=>inspect(duplicated,config));
    const detached=structuredClone(doc);detached.nodes.find(n=>n.name===config.root).children=[];assert.throws(()=>inspect(detached,config));
  }
});
