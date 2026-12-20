import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Explicit review associations only. These do not register or resolve content IDs.
const candidates = {
  hull: ['meridian_light_freighter.blockout.v005.glb','37cf023beffc13ad216d5f28b6925e382e64fead108b6319f54217b2bf741bf8',['mount_nose_a','mount_rack_a']],
  drive: ['drive_mk1.blockout.v001.glb','e81af7c932530c7d1898f01bb5768039fbe20d3f43a639ef4dd0d3b3505e3cb2',['install_origin','engine_01']],
  reactor: ['fusion_reactor_mk1.blockout.v001.glb','5c3d2f528171423bd82bac73d03bd4bc10b0f436da4f2e3d1d4a0d10ef9f0ac7',['install_origin','bus_interface_01']],
  cannon: ['light_pulse_cannon.blockout.v001.glb','bb2ffee7eefb078d75d3319b2b93ebbee1227497ff7ed349f85e4e9ae747e7cf',['mount_interface','muzzle_01']],
  scanner: ['cargo_scanner.blockout.v002.glb','013670def4123b5944b22870bed809104d991c05d49fbe2ec44294491d67906c',['install_origin','sensor_aperture_01']],
};
const readJson = async name => JSON.parse(await readFile(new URL(`../../content/fixtures/g1/${name}`,import.meta.url)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function names(buffer) {
  assert.equal(buffer.toString('ascii',0,4),'glTF'); assert.equal(buffer.readUInt32LE(8),buffer.length);
  const size=buffer.readUInt32LE(12); assert.equal(buffer.toString('ascii',16,20),'JSON'); assert.ok(size>0 && 20+size<=buffer.length);
  return JSON.parse(buffer.toString('utf8',20,20+size)).nodes.map(n=>n.name);
}
test('candidate versions and locally named anchors agree with reviewed WIP files',async()=>{
  const hull = await readJson('ship.meridian.json'), drive = await readJson('outfit.drive.json'), reactor = await readJson('outfit.reactor.json'), loadout=await readJson('loadout.meridian.json');
  assert.equal(hull.assetId,'asset.ship.human.meridian');
  assert.equal(drive.assetId,'asset.outfit.human.drive_mk1'); assert.equal(reactor.assetId,'asset.outfit.human.reactor_mk1');
  assert.deepEqual(hull.mounts.map(m=>m.socket),candidates.hull[2]);
  assert.ok(loadout.installed.some(x=>x.outfitId==='outfit.human.light_pulse_cannon'));
  assert.ok(loadout.installed.some(x=>x.outfitId==='outfit.human.cargo_scanner'));
  for(const [key,[file,digest,required]] of Object.entries(candidates)){
    const bytes=await readFile(new URL(`../../assets/runtime/human/${file}`,import.meta.url));
    assert.equal(hash(bytes),digest,`${key}: WIP revision changed`);
    const nodeNames=names(bytes);
    for(const name of required) assert.equal(nodeNames.filter(n=>n===name).length,1,`${key}: ${name}`);
    const changed=Buffer.from(bytes);changed[changed.length-1]^=1;assert.notEqual(hash(changed),digest);
  }
});
