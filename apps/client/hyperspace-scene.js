// Hyperspace scene (phase H1 of docs/reviews/hyperspace-travel-contract.md section 20): the red storm-space the ship is flown through
// between waypoint orbs, seen through the ordinary flight camera. Reusable: `createHyperspaceScene(scene)` adds its meshes to an existing Babylon scene on a
// private layer and renders them through its own camera, so the host scene only has to switch `scene.activeCamera` while it is
// active (flight view while in hyperspace, and later an ambush combat space that wants the same skin).
//
// Visual only. Everything is driven by the per-pilot hyperspace view the server publishes (see hyperView in packages/sim/hyperspace.mjs):
//   progressMilli/totalMilli/etaSeconds/node/state      always present
//   pos {x,y}, zone {id,haze,...}, speedMult,
//   features [{id,kind:'storm',...}], wing [{id,x,y,lu}], alert {kind:'ambush',inSeconds},
//   surge, skipsLeft, traits                              optional: absent means "on the beam, nothing special"
// Look: slow red/orange clouds, lightning that lights them, a faint amber beam,
// one glowing waypoint orb with the system's name on the beam at each system the route passes, storm cells, an orange vortex behind the start and a blue
// one ahead at the exit. The pilot's own ship model is posed by the host (it is already in the scene) and lit red from below.
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {createVortexSpirals} from './vortex-art.js';
import {createHyperspaceSky} from './hyperspace-sky.js';
import {laneScale,defaultMetresPerLu,maxSlew,clamp,ease,orbWindow,orbRadius,createLaneClock,laneRenderPosition} from './hyperspace-lane-math.mjs';
export {laneScale,defaultMetresPerLu,maxSlew,orbWindow,orbRadius,createLaneClock};
import {routeTurns,createBendMap,bendRules} from '../../packages/sim/hyperspace-bends.mjs';
import {arrange} from './galaxy-map.js';
import {createFleetHull} from './fleet-hulls.js';

import {HYPER_LAYER} from './render-layers.mjs';
export const hyperLayer = HYPER_LAYER;
// Scale of lane geometry: laneScale while the ship is flown on the lane, 1 (true metres) in an ambush, where real ships fight over it.
let scaleNow = laneScale;
let metresPerLaneUnit = defaultMetresPerLu * laneScale;
// How long the orange entry vortex stays behind the ship after the jump, and how long the camera takes to swing round from it.
export const entrySeconds = 2.8;
export const skipSeconds = 3.4;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashString(text) { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

function radialTexture(scene, name, stops, size = 128) {
  const texture = new DynamicTexture(name, {width: size, height: size}, scene, true);
  const ctx = texture.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  texture.update(); texture.hasAlpha = true;
  return texture;
}

function paintBolt(ctx, size, rand) {
  ctx.clearRect(0, 0, size, size);
  const path = [];
  let x = size * (.3 + .4 * rand()), y = 0;
  path.push([x, y]);
  while (y < size * .96) { y += size * (.04 + .06 * rand()); x += (rand() - .5) * size * .16; path.push([x, y]); }
  const branches = [];
  for (let i = 3; i < path.length - 2; i += 2 + Math.floor(rand() * 2)) {
    let [bx, by] = path[i]; const side = rand() < .5 ? -1 : 1, limb = [[bx, by]];
    for (let s = 0; s < 3 + Math.floor(rand() * 3); s++) { bx += side * size * (.03 + .05 * rand()); by += size * (.02 + .04 * rand()); limb.push([bx, by]); }
    branches.push(limb);
  }
  const stroke = (points, width, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke();
  };
  for (const [w, style, set] of [[26, 'rgba(255,90,40,.12)'], [12, 'rgba(255,150,80,.35)'], [5, 'rgba(255,214,170,.85)'], [2.2, 'rgba(255,255,250,1)']])
    for (const limb of [path, ...branches]) stroke(limb, limb === path ? w : w * .55, style);
}

export function createHyperspaceScene(scene, {quality = 'high', spirals} = {}) {
  const camera = new FreeCamera('hyperspace camera', new Vector3(0, 0, -50), scene);
  camera.minZ = .5; camera.maxZ = 6000; camera.fov = .92; camera.layerMask = hyperLayer;
  camera.inputs.clear();

  // Bolts and the screen flash follow this rig, which is moved onto whichever camera
  // is drawing: the private chase camera on the lane, or the host's flight camera during an ambush (backdrop mode).
  const skyRig = new TransformNode('hyperspace sky rig', scene);
  const root = new TransformNode('hyperspace root', scene);
  const laneRoot = new TransformNode('hyperspace lane', scene);
  laneRoot.parent = root;
  const meshes = [];
  const track = (mesh, {fog = false, transient = false} = {}) => {
    mesh.layerMask = hyperLayer; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
    if (mesh.material) mesh.material.fogEnabled = fog;
    if (!transient) meshes.push(mesh);
    return mesh;
  };
  const glowMaterial = (name, texture, {add = true, tint = [1, 1, 1]} = {}) => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.fogEnabled = false;
    if (texture) { m.diffuseTexture = texture; m.emissiveTexture = texture; m.useAlphaFromDiffuseTexture = true; }
    m.emissiveColor = new Color3(...tint);
    if (add) m.alphaMode = Engine.ALPHA_ADD;
    return m;
  };

  // --- lights: private to the hyper layer, so the host scene's lights and these never mix ------------------------------
  const lights = [];
  const addLight = light => { light.includeOnlyWithLayerMask = hyperLayer; light.setEnabled(false); lights.push(light); return light; };
  const under = addLight(new PointLight('hyperspace under-glow', new Vector3(0, -22, -6), scene));
  under.diffuse = Color3.FromHexString('#ff3a1c'); under.specular = Color3.FromHexString('#ff7048'); under.intensity = 2.2; under.range = 140;
  const rim = addLight(new DirectionalLight('hyperspace rim', new Vector3(-.25, -.3, -1), scene));
  rim.diffuse = Color3.FromHexString('#ff9a4a'); rim.specular = Color3.FromHexString('#ffb070'); rim.intensity = 1.1;
  const fill = addLight(new HemisphericLight('hyperspace fill', new Vector3(0, 1, 0), scene));
  fill.diffuse = Color3.FromHexString('#5a1a12'); fill.groundColor = Color3.FromHexString('#c8361a'); fill.specular = Color3.Black(); fill.intensity = .95;
  const flashLight = addLight(new PointLight('hyperspace lightning', new Vector3(0, 60, 40), scene));
  flashLight.diffuse = Color3.FromHexString('#ffd9c0'); flashLight.specular = Color3.FromHexString('#ffd9c0'); flashLight.intensity = 0; flashLight.range = 400;

  const sky = track(createHyperspaceSky(scene));

  // --- beam ----------------------------------------------------------------------------------------------------------------------
  const beamTexture = new DynamicTexture('hyper beam', {width: 8, height: 512}, scene, true);
  {
    const ctx = beamTexture.getContext();
    const g = ctx.createLinearGradient(0, 512, 0, 0); // v=0 at the bottom of the canvas = near end after UV flip
    g.addColorStop(0, 'rgba(255,170,70,.55)'); g.addColorStop(.18, 'rgba(255,160,64,.7)'); g.addColorStop(.7, 'rgba(255,140,50,.22)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 512); beamTexture.update(); beamTexture.hasAlpha = true;
  }
  const beamLength = 3600, beamBack = 8, beamSegments = 36, beamHalf = .2;
  const beam = track(new Mesh('hyper beam', scene));
  const beamPositions = new Float32Array(2 * 2 * (beamSegments + 1) * 3);
  {
    const data = new VertexData(), uvs = [], indices = [], normals = [];
    for (let cross = 0; cross < 2; cross++) for (let i = 0; i <= beamSegments; i++) { uvs.push(0, i / beamSegments, 1, i / beamSegments); normals.push(0, 1, 0, 0, 1, 0); }
    const stride = 2 * (beamSegments + 1);
    for (let cross = 0; cross < 2; cross++) for (let i = 0; i < beamSegments; i++) { const a = cross * stride + i * 2; indices.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    data.positions = beamPositions; data.indices = indices; data.uvs = uvs; data.normals = normals;
    data.applyToMesh(beam, true);
  }

  // --- the angled route (contract 20.13): the lane is drawn through a bend map; the sim stays straight --------------------------------
  const straight = createBendMap([], [], 1);
  let bend = straight, map = straight, bendKey = '', chartPositions = null, heading0 = 0, beamStraight = false;
  const chartOf = id => (chartPositions ??= arrange()).get(id);
  const rootPoint = {x: 0, y: 0, z: 0};
  // A point in the lane frame (already mapped by the bend map) in the root's coordinates.
  function toRoot(p, out = rootPoint) {
    const c = Math.cos(heading0), s = Math.sin(heading0);
    out.x = laneRoot.position.x + p.x * c - p.z * s; out.y = laneRoot.position.y + p.y; out.z = laneRoot.position.z + p.x * s + p.z * c;
    return out;
  }
  function updateBeam(zs) {
    const zA = zs - beamBack, zB = zs + beamLength, stride = (beamSegments + 1) * 6;
    for (let i = 0; i <= beamSegments; i++) {
      const z = zA + (zB - zA) * i / beamSegments, c = map.place(0, 0, z), h = map.heading(z);
      // The beam widens with distance so the bends can be read from afar.
      const half = beamHalf + Math.max(0, z - zs) * .0035, rx = Math.cos(h) * half, rz = -Math.sin(h) * half;
      const left = toRoot({x: c.x - rx, y: 0, z: c.z - rz}, {}), right = toRoot({x: c.x + rx, y: 0, z: c.z + rz}, {});
      const down = toRoot({x: c.x, y: -half, z: c.z}, {}), up = toRoot({x: c.x, y: half, z: c.z}, {});
      let k = i * 6;
      beamPositions[k++] = left.x; beamPositions[k++] = left.y; beamPositions[k++] = left.z; beamPositions[k++] = right.x; beamPositions[k++] = right.y; beamPositions[k++] = right.z;
      k = stride + i * 6;
      beamPositions[k++] = down.x; beamPositions[k++] = down.y; beamPositions[k++] = down.z; beamPositions[k++] = up.x; beamPositions[k++] = up.y; beamPositions[k++] = up.z;
    }
    beam.updateVerticesData('position', beamPositions); beam.refreshBoundingInfo?.(); beamStraight = false;
  }
  function straightenBeam() {
    const zA = -beamBack, zB = beamLength - beamBack, stride = (beamSegments + 1) * 6;
    for (let i = 0; i <= beamSegments; i++) {
      const z = zA + (zB - zA) * i / beamSegments;
      beamPositions.set([-beamHalf, 0, z, beamHalf, 0, z], i * 6); beamPositions.set([0, -beamHalf, z, 0, beamHalf, z], stride + i * 6);
    }
    beam.updateVerticesData('position', beamPositions); beamStraight = true;
  }
  function syncBend(view, wanted) {
    const ids = (view.route ?? []).map(stop => stop.id);
    const key = wanted ? view.instance + '|' + ids.join('>') + '|' + metresPerLaneUnit : 'off';
    if (key === bendKey) return;
    bendKey = key; featureSignature = '';
    for (const item of features.values()) item.dispose();
    features.clear();
    bend = straight;
    if (!wanted || ids.length < 3 || !view.nodesLu) return;
    const next = createBendMap(view.nodesLu.map(lu => lu * metresPerLaneUnit), routeTurns(ids, chartOf), bendRules.windowLu * metresPerLaneUnit);
    if (next.active) bend = next;
  }
  beam.material = glowMaterial('hyper beam', beamTexture, {tint: [.85, .6, .32]}); beam.parent = root;

  // --- waypoint orbs: one large glowing orb on the beam at each system the route passes, labelled with the system's name --------------
  const orbGlow = radialTexture(scene, 'hyper orb glow', [[0, 'rgba(255,246,228,1)'], [.3, 'rgba(255,196,120,.8)'], [.65, 'rgba(255,110,44,.32)'], [1, 'rgba(255,70,20,0)']], 128);
  const orbHaloMaterial = glowMaterial('hyper orb halo', orbGlow);
  const orbBodyMaterial = glowMaterial('hyper orb body', null, {tint: [1, .6, .26]}); orbBodyMaterial.alpha = .4;
  const orbs = new Map();
  let orbInstance = null;
  function labelTexture(text, size = 56) {
    const texture = new DynamicTexture('hyper orb label ' + text, {width: 512, height: 128}, scene, true);
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = '600 ' + size + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(40,6,2,.9)'; ctx.strokeText(text, 256, 64);
    ctx.fillStyle = '#ffe2c4'; ctx.fillText(text, 256, 64);
    texture.update(); texture.hasAlpha = true;
    return texture;
  }
  function makeOrb(index, name) {
    const node = new TransformNode('hyper orb ' + index, scene); node.parent = laneRoot;
    const body = track(MeshBuilder.CreateSphere('hyper orb body ' + index, {diameter: 2, segments: 24}, scene), {transient: true});
    body.material = orbBodyMaterial; body.parent = node;
    const halo = track(MeshBuilder.CreatePlane('hyper orb halo ' + index, {size: 1}, scene), {transient: true});
    halo.material = orbHaloMaterial; halo.billboardMode = Mesh.BILLBOARDMODE_ALL; halo.parent = node;
    const texture = labelTexture(name || 'Waypoint');
    const labelMaterial = glowMaterial('hyper orb label ' + index, texture);
    const label = track(MeshBuilder.CreatePlane('hyper orb label ' + index, {size: 1}, scene), {transient: true});
    label.material = labelMaterial; label.billboardMode = Mesh.BILLBOARDMODE_ALL; label.parent = node;
    node.setEnabled(false);
    return {node, body, halo, label, labelMaterial, texture, name};
  }
  function clearOrbs() {
    for (const orb of orbs.values()) { orb.labelMaterial.dispose(); orb.texture.dispose(); orb.label.dispose(); orb.halo.dispose(); orb.body.dispose(); orb.node.dispose(); }
    orbs.clear();
  }

  // --- storms (built on demand from the view's feature list) ----------------------------------------------------------------
  const stormTexture = radialTexture(scene, 'hyper storm', [[0, 'rgba(255,225,200,.5)'], [.35, 'rgba(255,120,60,.3)'], [.8, 'rgba(160,30,14,.14)'], [1, 'rgba(90,10,6,0)']], 128);
  const features = new Map();
  let featureSignature = '', lastFeatureList;
  function buildStorm(feature) {
    const sphere = track(MeshBuilder.CreatePlane('hyper storm ' + feature.id, {size: 1}, scene), {transient: true});
    const material = glowMaterial('hyper storm ' + feature.id, stormTexture);
    sphere.material = material; sphere.billboardMode = Mesh.BILLBOARDMODE_ALL; sphere.parent = laneRoot;
    const rand = rng(hashString(feature.id));
    return {kind: 'storm', mesh: sphere, material, rand, next: rand() * 1.2, pulse: 0, feature,
      place(next) {
        this.feature = next;
        const q = map.place((next.x ?? 0) * scaleNow, (next.y ?? 0) * scaleNow, (next.atLu ?? 0) * metresPerLaneUnit);
        sphere.position.set(q.x, q.y, q.z);
        sphere.scaling.setAll(Math.max(60, (next.radiusM ?? 200) * scaleNow * 2.4));
      },
      dispose() { material.dispose(); sphere.dispose(); }};
  }
  function syncFeatures(list) {
    if (list === lastFeatureList && featureSignature) return;
    lastFeatureList = list;
    const signature = JSON.stringify((list ?? []).map(f => [f.id, f.kind, f.atLu, f.x, f.y, f.radiusM]));
    if (signature === featureSignature) return;
    featureSignature = signature;
    const live = new Set();
    for (const feature of list ?? []) {
      if (!feature?.id || feature.kind !== 'storm') continue;
      live.add(feature.id);
      if (!features.has(feature.id)) features.set(feature.id, buildStorm(feature));
      features.get(feature.id).place(feature);
    }
    for (const [id, item] of features) if (!live.has(id)) { item.dispose(); features.delete(id); }
  }

  // --- nav beacons (owner 2026-12-04): a small marker where each beacon was launched, in the lane frame under laneRoot like the storms ------
  // The sim sends each beacon's lane position (view.nav.beacons: x, y metres off the beam, z along it). The marker is a small octahedron and a halo;
  // the pilot's own beacons are cyan, a wingmate's are pale. A rebuild (new set, new scale) disposes every marker first.
  const beaconMarks = new Map();
  let beaconSignature = '', lastBeaconList;
  const beaconGlow = radialTexture(scene, 'hyper beacon glow', [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']], 64);
  function clearBeacons() { for (const mark of beaconMarks.values()) mark.dispose(); beaconMarks.clear(); beaconSignature = ''; lastBeaconList = undefined; }
  function buildBeacon(beacon) {
    const tint = beacon.own ? [.35, .9, 1] : [.85, .9, 1];
    const body = track(MeshBuilder.CreatePolyhedron('hyper beacon ' + beacon.id, {type: 1, size: 1}, scene), {transient: true});
    body.material = glowMaterial('hyper beacon body ' + beacon.id, null, {tint}); body.material.alpha = .95; body.parent = laneRoot;
    const halo = track(MeshBuilder.CreatePlane('hyper beacon halo ' + beacon.id, {size: 1}, scene), {transient: true});
    halo.material = glowMaterial('hyper beacon halo ' + beacon.id, beaconGlow, {tint}); halo.billboardMode = Mesh.BILLBOARDMODE_ALL; halo.parent = laneRoot;
    // Loot sites have no 3D mark (owner 2026-12-05): the HUD's one green objective marker shows the transmission.
    return {body, halo, dispose() {
      body.material.dispose(); body.dispose(); halo.material.dispose(); halo.dispose();
    }};
  }
  function syncBeacons(list) {
    if (list === lastBeaconList && beaconSignature) return;
    lastBeaconList = list;
    const rows = (list ?? []).filter(b => b?.id && [b.x, b.y, b.z].every(Number.isFinite));
    const signature = scaleNow + '|' + metresPerLaneUnit + '|' + JSON.stringify(rows.map(b => [b.id, b.own, b.x, b.y, b.z]));
    if (signature === beaconSignature) return;
    beaconSignature = signature;
    const live = new Set();
    for (const beacon of rows) {
      live.add(beacon.id);
      let mark = beaconMarks.get(beacon.id);
      if (!mark) { mark = buildBeacon(beacon); beaconMarks.set(beacon.id, mark); }
      const q = map.place(beacon.x * scaleNow, beacon.y * scaleNow, beacon.z * scaleNow);
      const size = Math.max(22, 70 * scaleNow);
      mark.body.position.set(q.x, q.y, q.z); mark.body.scaling.setAll(size * .5);
      mark.halo.position.set(q.x, q.y, q.z); mark.halo.scaling.setAll(size * 5);
    }
    for (const [id, mark] of beaconMarks) if (!live.has(id)) { mark.dispose(); beaconMarks.delete(id); }
  }

  // --- wing markers, ambush vortices ---------------------------------------------------------------------------------------------
  const wingSource = track(MeshBuilder.CreateCylinder('hyper wingmate', {diameterTop: 0, diameterBottom: 8, height: 18, tessellation: 3}, scene));
  wingSource.rotation.x = Math.PI / 2; wingSource.bakeCurrentTransformIntoVertices();
  wingSource.material = glowMaterial('hyper wingmate', null, {tint: [1, .6, .3]}); wingSource.material.alpha = .7; wingSource.parent = root; wingSource.setEnabled(false);
  const wingMarks = new Map();

  // --- the two vortices ------------------------------------------------------------------------------------------------------------
  const spiral = spirals ?? createVortexSpirals(scene);
  const throatTexture = radialTexture(scene, 'hyper throat', [[0, 'rgba(0,0,0,1)'], [.45, 'rgba(0,0,0,.92)'], [1, 'rgba(0,0,0,0)']], 64);
  function vortex(kind, layers = 3, throatScale = 1) {
    const node = new TransformNode('hyper vortex ' + kind, scene); node.parent = laneRoot;
    const discs = [];
    const throat = track(MeshBuilder.CreateDisc('hyper vortex throat ' + kind, {radius: .5, tessellation: 48}, scene));
    throat.material = glowMaterial('hyper throat ' + kind, throatTexture, {add: false}); throat.parent = node; throat.position.z = .5;
    for (let i = 0; i < layers; i++) {
      const disc = track(MeshBuilder.CreateDisc('hyper vortex ' + kind + i, {radius: .5, tessellation: 48}, scene));
      const m = glowMaterial('hyper vortex ' + kind + i, spiral[kind]); m.alpha = i === 0 ? .8 : .4;
      disc.material = m; disc.parent = node; disc.position.z = -i * .05;
      discs.push({disc, scale: 1 - i * .22, spin: (i % 2 ? -1 : 1) * (1.2 + i * .7)});
    }
    const halo = track(MeshBuilder.CreatePlane('hyper vortex halo ' + kind, {size: 1}, scene));
    halo.material = glowMaterial('hyper vortex halo ' + kind, radialTexture(scene, 'hyper halo ' + kind, kind === 'orange'
      ? [[0, 'rgba(255,240,200,.9)'], [.25, 'rgba(255,150,50,.55)'], [1, 'rgba(255,90,20,0)']] : [[0, 'rgba(235,248,255,.9)'], [.25, 'rgba(110,180,255,.55)'], [1, 'rgba(60,110,255,0)']]));
    halo.billboardMode = Mesh.BILLBOARDMODE_ALL; halo.parent = node;
    node.setEnabled(false);
    throat.scaling.setAll(throatScale);
    return {node, discs, halo, throat, throatScale};
  }
  const entry = vortex('orange'), exit = vortex('blue');
  const ambushVortices = [vortex('orange', 2, .3), vortex('orange', 2, .3), vortex('orange', 2, .3)];
  // A blind exit (owner 2026-12-05): the same blue exit vortex, opened in true metres ahead of the ship, which is drawn into it (scene.js sets the spec).
  const blindVortex = vortex('blue'); blindVortex.node.parent = root;
  let blindSpec = null;
  function placeBlindVortex() {
    const spec = blindSpec, v = blindVortex, open = spec ? ease(clamp(spec.s / .8)) : 0;
    v.node.setEnabled(open > .01);
    if (!v.node.isEnabled()) return;
    v.node.position.set(spec.x - root.position.x, spec.y - root.position.y, spec.z - root.position.z);
    v.node.rotation.y = spec.yaw + Math.PI; v.node.rotation.x = -(spec.pitch ?? 0);
    v.node.scaling.setAll(30 + 380 * open);
    for (const layer of v.discs) { layer.disc.scaling.setAll(layer.scale); layer.disc.rotation.z = activeTime * layer.spin * -1; layer.disc.material.alpha = open * (layer === v.discs[0] ? 1 : .75); }
    v.halo.scaling.setAll(2.4); v.halo.material.alpha = open * .95; v.throat.material.alpha = clamp(open * 1.3) * .45;
  }

  // --- lightning bolts ----------------------------------------------------------------------------------------------------------------
  const boltSize = 512;
  const bolts = [0, 1].map(i => {
    const texture = new DynamicTexture('hyper bolt ' + i, {width: boltSize, height: boltSize}, scene, true);
    texture.hasAlpha = true;
    const mesh = track(MeshBuilder.CreatePlane('hyper bolt ' + i, {size: 1}, scene));
    const material = glowMaterial('hyper bolt ' + i, texture); mesh.material = material; mesh.parent = skyRig; mesh.setEnabled(false);
    return {texture, mesh, material, age: 99, life: .3};
  });

  // --- speed streaks (a clean beacon handoff) ------------------------------------------------------------------------
  const streakSource = track(MeshBuilder.CreateBox('hyper speed streak', {width: .22, height: .22, depth: 1}, scene));
  streakSource.material = glowMaterial('hyper speed streak', null, {tint: [1, .72, .4]}); streakSource.material.alpha = 0; streakSource.parent = root; streakSource.setEnabled(false);
  const streaks = [];
  let streaksLive = false;
  const streakRand = rng(4242);
  for (let i = 0; i < (quality === 'low' ? 24 : quality === 'medium' ? 40 : 64); i++) {
    const instance = streakSource.createInstance('streak ' + i); instance.layerMask = hyperLayer; instance.isPickable = false; instance.parent = root; instance.setEnabled(false);
    const a = streakRand() * Math.PI * 2, r = 14 + streakRand() * 80;
    streaks.push({instance, x: Math.cos(a) * r, y: Math.sin(a) * r * .7, u: streakRand(), len: 12 + streakRand() * 36});
  }

  // --- the skip: a dark distortion ahead -------------------------------------------------------------------------------------------------
  const darkTexture = new DynamicTexture('hyper skip distortion', {width: 256, height: 256}, scene, true);
  {
    const ctx = darkTexture.getContext();
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
    g.addColorStop(0, 'rgba(0,0,0,.98)'); g.addColorStop(.55, 'rgba(8,0,6,.82)'); g.addColorStop(1, 'rgba(8,0,6,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(92,24,62,.8)';
    for (let arm = 0; arm < 4; arm++) { ctx.beginPath(); for (let s = 0; s <= 40; s++) { const t = s / 40, a = arm * Math.PI / 2 + t * 4.2, r = 14 + t * 108; const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r; s ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); }
    darkTexture.update(); darkTexture.hasAlpha = true;
  }
  const darkMaterial = glowMaterial('hyper skip distortion', darkTexture, {add: false});
  const darkDisc = track(MeshBuilder.CreatePlane('hyper skip distortion', {size: 1}, scene));
  darkDisc.material = darkMaterial; darkDisc.parent = root; darkDisc.setEnabled(false);

  // --- a screen flash plane in front of the camera (exit whiteout, entry flare) ------------------------------------------------------
  const screenMaterial = glowMaterial('hyper screen flash', null, {tint: [1, 1, 1]}); screenMaterial.alpha = 0;
  const screen = track(MeshBuilder.CreatePlane('hyper screen flash', {size: 1}, scene));
  screen.material = screenMaterial; screen.parent = skyRig; screen.position.z = 1.2; screen.scaling.set(4, 3, 1); screen.setEnabled(false);

  // --- a Shadow sighting (contract 20.13): a vessel far off approaches the beam, opens its own dark jump point and leaves --------------
  // The vessel opens the same blue jump portal as the other jump points (vortex('blue')), not a gate and not a dark spiral. The vessel is the existing Shadow vessel model, built on demand.
  const shadowVortex = vortex('blue');
  let shadowHull = null, sight = null;
  const sightFrom = {x: 0, y: 0, z: 0}, sightTo = {x: 0, y: 0, z: 0};
  function hideSighting() {
    shadowVortex.node.setEnabled(false);
    if (shadowHull) shadowHull.setEnabled(false);
    sight = null;
  }
  function faceAlong(node, a, b, extra = 0) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    node.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz) + extra, 0);
  }
  // t: seconds into the show. The pilot reaches the spot at about 70 % of it, as the vessel is entering its vortex.
  function showSighting(t, s) {
    const T = s.duration, sc = scaleNow, z0 = s.atLu * metresPerLaneUnit;
    if (t >= T) { hideSighting(); return; }
    if (!shadowHull) {
      shadowHull = createFleetHull(scene, 'shadow-vessel', 'hyper shadow sighting');
      shadowHull.parent = laneRoot;
      for (const mesh of shadowHull.getChildMeshes()) { mesh.layerMask = hyperLayer; mesh.isPickable = false; if (mesh.material) mesh.material.fogEnabled = false; }
    }
    const station = {x: s.side * s.sideM * sc, y: 140 * sc, z: z0}, start = {x: s.side * s.startM * sc, y: 520 * sc, z: z0 - 1000 * sc};
    const dx = station.x - start.x, dy = station.y - start.y, dz = station.z - start.z, len = Math.hypot(dx, dy, dz), push = 600 * sc;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    const approach = ease(clamp(t / (T * .5))), enter = ease(clamp((t - T * .62) / (T * .26)));
    const lane = {x: start.x + dx * approach + ux * push * enter, y: start.y + dy * approach + uy * push * enter, z: start.z + dz * approach + uz * push * enter};
    const ahead = {x: lane.x + ux * 60 * sc, y: lane.y + uy * 60 * sc, z: lane.z + uz * 60 * sc};
    const p = map.place(lane.x, lane.y, lane.z), q = map.place(ahead.x, ahead.y, ahead.z);
    shadowHull.setEnabled(enter < .985);
    shadowHull.position.set(p.x, p.y, p.z); faceAlong(shadowHull, p, q);
    const scale = sc * 3.5 * (1 - .93 * enter);
    shadowHull.scaling.setAll(Math.max(.001, scale));
    const fadeIn = clamp(t / 1.4);
    for (const mesh of shadowHull.getChildMeshes()) mesh.visibility = fadeIn;
    // The jump point opens straight ahead of the vessel, square to its heading, and closes once it has gone through.
    const open = ease(clamp((t - T * .42) / (T * .14))) * (1 - ease(clamp((t - T * .86) / (T * .12))));
    const centre = {x: station.x + ux * (push + 70 * sc), y: station.y + uy * (push + 70 * sc), z: station.z + uz * (push + 70 * sc)};
    const c = map.place(centre.x, centre.y, centre.z), beyond = map.place(centre.x + ux * 60, centre.y + uy * 60, centre.z + uz * 60);
    shadowVortex.node.setEnabled(open > .01);
    if (open > .01) {
      shadowVortex.node.position.set(c.x, c.y, c.z); faceAlong(shadowVortex.node, c, beyond);
      shadowVortex.node.scaling.setAll((60 + 460 * open) * sc);
      for (const layer of shadowVortex.discs) { layer.disc.scaling.setAll(layer.scale); layer.disc.rotation.z = t * layer.spin; layer.disc.material.alpha = open * (layer === shadowVortex.discs[0] ? .8 : .4); }
      shadowVortex.halo.scaling.setAll(1.9); shadowVortex.halo.material.alpha = open * .55;
      shadowVortex.throat.material.alpha = clamp(open * 1.3);
    }
  }

  // --- state -----------------------------------------------------------------------------------------------------------------------
  const clock = createLaneClock();
  let active = false, activeTime = 0, skyPhase = 0, streakClock = 0, lightningClock = 2 + Math.random() * 2, flash = 0, boltIndex = 0;
  let shownX = 0, shownY = 0, lastX = 0, bank = 0, yawTrim = 0, swing = 1;
  let backdropOn = false, hostCam = null, hostMask = 0, arrivals = new Map();
  let skipAge = Infinity, lastNode = null, lastInstance, introFreeze = null;
  let maskedShip = null, maskedMeshCount = 0, maskedOriginals = new Map(), excludedLights = new Map(), lightCount = -1;
  let savedClear = null, savedFog = null, shownSurge = 0, shownAmbush = 0, hazeNow = 1;
  const frameStats = {lu: 0, orbs: 0, features: 0, sheets: 0, cloudParticles: 0, skyDraws: 0, lightning: 0, skipping: false, active: false};
  const look = new Vector3(), shipQuat = Quaternion.Identity();

  function maskShip(shipRoot) {
    const count = shipRoot ? shipRoot.getChildMeshes().length : 0;
    if (shipRoot === maskedShip && count === maskedMeshCount) return;
    unmaskShip();
    maskedShip = shipRoot; maskedMeshCount = count;
    if (!shipRoot) return;
    for (const mesh of shipRoot.getChildMeshes()) { maskedOriginals.set(mesh, mesh.layerMask); mesh.layerMask |= hyperLayer; }
  }
  function unmaskShip() {
    for (const [mesh, mask] of maskedOriginals) if (!mesh.isDisposed()) mesh.layerMask = mask;
    maskedOriginals = new Map(); maskedShip = null; maskedMeshCount = 0;
  }
  function excludeHostLights() {
    if (scene.lights.length === lightCount) return;
    lightCount = scene.lights.length;
    for (const light of scene.lights) {
      if (lights.includes(light) || excludedLights.has(light)) continue;
      excludedLights.set(light, light.excludeWithLayerMask); light.excludeWithLayerMask |= hyperLayer;
    }
  }
  function releaseHostLights() {
    for (const [light, mask] of excludedLights) light.excludeWithLayerMask = mask;
    excludedLights = new Map(); lightCount = -1;
  }

  function strike(reduced) {
    if (reduced) return;
    const bolt = bolts[boltIndex++ % bolts.length], rand = Math.random;
    paintBolt(bolt.texture.getContext(), boltSize, rand); bolt.texture.update();
    const depth = 500 + rand() * 1500, size = depth * (.55 + rand() * .5);
    bolt.mesh.position.set((rand() - .5) * depth * 1.2, (rand() - .15) * depth * .6 + depth * .08, depth);
    bolt.mesh.scaling.set(size, size, 1); bolt.mesh.rotation.z = (rand() - .5) * .5;
    bolt.age = 0; bolt.life = .26 + rand() * .2; bolt.mesh.setEnabled(true);
    flash = Math.max(flash, .75 + .25 * rand());
    frameStats.lightning++;
  }

  function placeVortex(v, laneZ, diameter, spinDirection, t, brightness, facing = 1) {
    v.node.setEnabled(brightness > .01 && diameter > 1);
    if (!v.node.isEnabled()) return;
    const q = map.place(0, 0, laneZ);
    v.node.position.set(q.x, q.y, q.z);
    v.node.rotation.y = map.heading(laneZ) + (facing > 0 ? 0 : Math.PI);
    v.node.scaling.setAll(diameter);
    for (const layer of v.discs) { layer.disc.scaling.setAll(layer.scale); layer.disc.rotation.z = t * layer.spin * spinDirection; layer.disc.material.alpha = brightness * (layer === v.discs[0] ? .8 : .4); }
    v.halo.scaling.setAll(1.9); v.halo.material.alpha = brightness * .55;
    v.throat.material.alpha = clamp(brightness * 1.3) * (v.throatScale < 1 ? .85 : 1);
  }

  const rigScale = new Vector3(), rigPosition = new Vector3(), rigQuat = Quaternion.Identity();
  function syncRig(cam) {
    cam.getWorldMatrix().decompose(rigScale, rigQuat, rigPosition);
    skyRig.position.copyFrom(rigPosition);
    skyRig.rotationQuaternion = skyRig.rotationQuaternion ?? Quaternion.Identity();
    skyRig.rotationQuaternion.copyFrom(rigQuat);
  }
  function setBackdrop(on, cam) {
    if (on === backdropOn && (!on || cam === hostCam)) return;
    if (backdropOn && hostCam) { hostCam.layerMask = hostMask; hostCam = null; }
    backdropOn = on;
    if (on) {
      hostCam = cam; hostMask = cam.layerMask;
      cam.layerMask = hostMask | hyperLayer;
      unmaskShip(); releaseHostLights(); arrivals.clear();
    }
    featureSignature = '';
    for (const item of features.values()) item.dispose();
    features.clear();
  }

  const api = {
    camera, root, hyperLayer, fovPush: 0,
    get active() { return active; },
    // Kept for the host's quality setting; the lane has nothing left to scale (the current ribbons were removed).
    setQuality() {},
    stats() { return {...frameStats, active}; },
    setActive(on, {shipRoot} = {}) {
      on = !!on;
      if (on === active) return;
      active = on;
      for (const light of lights) light.setEnabled(on);
      root.setEnabled(on);
      for (const mesh of meshes) mesh.setEnabled(on && !(mesh === wingSource || mesh === streakSource));
      if (on) {
        savedClear = scene.clearColor.clone(); scene.clearColor.set(.012, .002, .002, 1);
        savedFog = {mode: scene.fogMode, color: scene.fogColor.clone(), density: scene.fogDensity};
        scene.fogMode = 2; scene.fogColor.set(.16, .02, .015); scene.fogDensity = .00038;
        activeTime = 0; swing = 1; lastNode = null; skipAge = Infinity; flash = 0; shownSurge = 0; shownAmbush = 0; hazeNow = 1;
        skyPhase = 0;
        clock.reset(0);
        for (const [key] of wingMarks) removeWing(key);
        for (const item of [entry, exit, blindVortex, ...ambushVortices]) item.node.setEnabled(false);
        blindSpec = null;
        for (const b of bolts) b.mesh.setEnabled(false);
        for (const item of [wingSource, streakSource]) item.setEnabled(false);
        if (shipRoot) maskShip(shipRoot);
      } else {
        if (savedClear) scene.clearColor.copyFrom(savedClear);
        if (savedFog) { scene.fogMode = savedFog.mode; scene.fogColor.copyFrom(savedFog.color); scene.fogDensity = savedFog.density; }
        setBackdrop(false); unmaskShip(); releaseHostLights();
        clearOrbs(); orbInstance = null; hideSighting(); bendKey = ''; bend = map = straight;
        for (const item of features.values()) item.dispose();
        features.clear(); featureSignature = ''; lastFeatureList = null;
        frameStats.skyDraws = 0;
        if (streaksLive) { for (const streak of streaks) streak.instance.setEnabled(false); streaksLive = false; }
      }
    },
    // Start the skip visual now (the host calls this when it sends hyperSkip); a view with `skipping` or a node jump also starts it.
    skip() { if (!(skipAge < skipSeconds)) skipAge = 0; },
    // The blind-exit vortex: {x, y, z, yaw, pitch, t (0..1 of the transition)} in scene metres, or null to remove it.
    setBlindExit(spec) { blindSpec = spec; if (!spec) blindVortex.node.setEnabled(false); },
    // Play the entry again from its first frame (validation and the future "enter hyperspace" cue).
    // replayIntro() restarts it; replayIntro(t) holds it at t seconds; replayIntro(null) releases a hold and lets it finish.
    replayIntro(freezeAt) { if (freezeAt === null) { introFreeze = null; activeTime = 10; return; } activeTime = freezeAt ?? 0; swing = 1; clock.reset(0); introFreeze = freezeAt ?? null; },
    // Force a lightning strike that stays up for `hold` seconds (validation: a screenshot is slower than a bolt).
    strike(hold = 0) { strike(false); if (hold) { const bolt = bolts[(boltIndex - 1) % bolts.length]; bolt.life = hold; } },
    // One frame. frame: {dt, view, shipRoot, anchor:Vector3 (where the host has the ship), reduced:boolean, at:seconds}
    // backdrop: {camera, attackers:[{id,x,y,z}]} while an ambush is fought in the host's own flight view: the lane is drawn in true metres in the
    // combat frame behind the host's ships and effects, and the host keeps its own camera and ship poses.
    update({dt, view, shipRoot, anchor, travelZ, reduced = false, at = performance.now() / 1000, backdrop = null}) {
      if (!active || !view) return;
      setBackdrop(!!backdrop, backdrop?.camera);
      const fight = !!backdrop;
      // An ambush is fought in this space; otherwise the ship is just flown along the lane (same camera, same ship, no attackers).
      const ambushing = fight && !!view.combat?.active;
      const wantedK = fight ? 1 : laneScale;
      if (wantedK !== scaleNow) { scaleNow = wantedK; featureSignature = ''; for (const item of features.values()) item.dispose(); features.clear(); }
      dt = clamp(dt, 0, .1);
      activeTime = introFreeze ?? activeTime + dt;
      if (view.instance !== lastInstance) { lastInstance = view.instance; activeTime = 0; swing = 1; lastNode = view.node; }
      if (lastNode !== null && view.node >= lastNode + 2 && !(skipAge < skipSeconds)) skipAge = 0;
      lastNode = view.node;
      if (view.skipping && !(skipAge < skipSeconds)) skipAge = 0;
      const skipping = skipAge < skipSeconds;
      if (skipping) skipAge += dt;
      const skipT = skipping ? skipAge / skipSeconds : 0;
      // 0..1 how dark the skip makes the world: fades in fast, holds, returns.
      const dark = skipping ? ease(clamp(skipT / .18)) * (1 - ease(clamp((skipT - .72) / .28))) : 0;

      const wantedScale = (Number.isFinite(view.metresPerLu) && view.metresPerLu > 0 ? view.metresPerLu : defaultMetresPerLu) * scaleNow;
      if (wantedScale !== metresPerLaneUnit) { metresPerLaneUnit = wantedScale; featureSignature = ''; for (const item of features.values()) item.dispose(); features.clear(); }
      const clockPosition = clock.step(view, at, dt);
      const {laneZ: zShip, worldZ: visualShipZ, shiftZ} = laneRenderPosition(view, clockPosition.lu, metresPerLaneUnit, travelZ, fight);
      const lu = zShip / metresPerLaneUnit, rate = clockPosition.rate;
      const speedMult = Number.isFinite(view.speedMult) ? view.speedMult : 1;
      syncBend(view, !ambushing);
      map = bend;
      root.position.copyFrom(anchor);
      if (!fight) { excludeHostLights(); maskShip(shipRoot); }

      // Ship offset from the beam; the camera follows most of it.
      const posScale = fight ? 1 : laneScale;
      const targetX = (Number.isFinite(view.pos?.x) ? view.pos.x : 0) * posScale, targetY = (Number.isFinite(view.pos?.y) ? view.pos.y : 0) * posScale;
      const slew = maxSlew * dt * (reduced ? .6 : 1);
      if (fight) { shownX = targetX; shownY = targetY; }
      else { shownX += clamp((targetX - shownX) * (1 - Math.exp(-4 * dt)), -slew, slew); shownY += clamp((targetY - shownY) * (1 - Math.exp(-4 * dt)), -slew, slew); }
      const lateral = dt > 0 ? (shownX - lastX) / dt : 0; lastX = shownX;
      bank += (clamp(-lateral / 70, -1, 1) * .5 - bank) * (1 - Math.exp(-4 * dt));
      yawTrim += (clamp(lateral / 120, -1, 1) * .22 - yawTrim) * (1 - Math.exp(-4 * dt));
      // Lane placement. Straight: the lane slides under the ship along z. Bent: the lane frame is turned so the beam's tangent at the
      // ship points down +z and the ship sits on its own lane position, so the autopilot (which holds the beam) follows every bend.
      if (map.active) {
        heading0 = map.heading(zShip);
        const at = map.place(shownX, shownY, zShip), c = Math.cos(heading0), s = Math.sin(heading0);
        laneRoot.rotation.y = -heading0;
        laneRoot.position.set(shownX - (at.x * c - at.z * s), shownY - at.y, visualShipZ - (at.x * s + at.z * c));
      } else {
        heading0 = 0; laneRoot.rotation.y = 0;
        laneRoot.position.set(0, 0, shiftZ);
      }
      if (shipRoot && !fight) {
        shipRoot.position.set(anchor.x + shownX, anchor.y + shownY, anchor.z + (skipping ? 18 * Math.sin(Math.PI * skipT) : 0));
        Quaternion.RotationYawPitchRollToRef(yawTrim, 0, bank, shipQuat);
        shipRoot.rotationQuaternion = shipQuat.clone();
      }
      const shipX = anchor.x + shownX, shipY = anchor.y + shownY, shipZ = anchor.z + visualShipZ;

      // Camera: behind and a little above, swinging round from the entry vortex in the first moments of the ride.
      const swingDuration = reduced ? 0 : entrySeconds;
      swing = swingDuration ? 1 - ease(clamp(activeTime / swingDuration)) : 0;
      const yaw = Math.PI * swing, sin = Math.sin(yaw), cos = Math.cos(yaw);
      const back = 40 + 8 * clamp(rate * 20), rise = 7.5;
      if (!fight) {
        camera.position.set(shipX - sin * back, shipY + rise, shipZ - cos * back);
        look.set(shipX + sin * 60, shipY + 3.5, shipZ + cos * 60);
        camera.setTarget(look);
        camera.rotation.z = -bank * .35;
      }
      const surge = Number.isFinite(view.surge) ? view.surge : 0;
      shownSurge += ((surge > 0 ? 1 : 0) - shownSurge) * (1 - Math.exp(-6 * dt));
      const fovTarget = .92 + (reduced ? 0 : .09 * shownSurge + .05 * Math.sin(Math.PI * skipT) * (skipping ? 1 : 0));
      if (!fight) camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-(fovTarget < camera.fov ? 10 : 5) * dt));
      api.fovPush = reduced ? 0 : .06 * shownSurge;
      // Haze follows the zone (owner 2026-12-04): thicker the further the ship is from the beam, so the beam and the lane fade out of sight.
      const hazeTarget = Number.isFinite(view.zone?.haze) ? view.zone.haze : 1;
      hazeNow += (hazeTarget - hazeNow) * (1 - Math.exp(-1.6 * dt));
      scene.fogDensity = .00038 * hazeNow;
      api.haze = hazeNow;

      const debug = globalThis.b5HyperDbg;
      const showSky = !debug?.noSky && !debug?.noSheets && !debug?.noHorizon;
      sky.setEnabled(showSky);
      if (showSky) {
        skyPhase += dt * (reduced ? .22 : 1 + (skipping ? Math.sin(Math.PI * skipT) : 0));
        sky.material.setFloat('phase', skyPhase);
        sky.material.setFloat('flash', debug?.noFlash ? 0 : flash);
        sky.material.setFloat('dark', Math.max(dark, Math.min(.7, (hazeNow - 1) * .29))); // the nebula dims with the haze: the fog alone cannot touch the sky
      }
      frameStats.skyDraws = showSky ? 1 : 0;

      // Lightning (a pulse of cloud light only, when motion is reduced).
      lightningClock -= dt;
      if (lightningClock <= 0) {
        lightningClock = 1.8 + Math.random() * 4.5;
        if (!debug?.noFlash) {
          if (reduced) flash = Math.max(flash, .16); else { strike(false); if (Math.random() < .35) setTimeout(() => active && !globalThis.b5HyperDbg?.noFlash && strike(false), 90 + Math.random() * 120); }
        }
      }
      flash *= Math.exp(-(reduced ? 2.2 : 6.5) * dt);
      for (const b of bolts) {
        if (b.age > b.life) { if (b.mesh.isEnabled()) b.mesh.setEnabled(false); continue; }
        b.age += dt;
        const k = b.age / b.life, flick = k < .25 ? 1 : (Math.sin(b.age * 70) > -.2 ? 1 - k : .25 * (1 - k));
        b.material.alpha = clamp(flick);
        b.mesh.rotation.y = 0;
      }
      flashLight.intensity = debug?.noFlash ? 0 : flash * 2.5;
      flashLight.position.set(shipX, shipY + 70, shipZ + 30);
      under.position.set(shipX, shipY - 22, shipZ - 6); under.intensity = 2.2 * (1 - .75 * dark);
      rim.intensity = 1.1 * (1 - .7 * dark);

      // Beam and waypoint orbs.
      beam.material.alpha = (1 - ease(clamp(dark * 1.4))) * (blindSpec ? 1 - ease(clamp(blindSpec.s / .5)) : 1);
      beam.setEnabled(beam.material.alpha > .01);
      if (beam.isEnabled()) {
        beam.position.z = map.active ? 0 : visualShipZ;
        if (map.active) updateBeam(zShip); else if (!beamStraight) straightenBeam();
      }
      const exitIndex = view.exit?.index ?? view.hops ?? 0;
      const orbKey = view.instance + '|' + (view.route ?? []).map(stop => stop.id).join('>');
      if (orbKey !== orbInstance) { clearOrbs(); orbInstance = orbKey; }
      const shown = new Set(orbWindow(view.nodesLu ?? [], lu, exitIndex));
      let nearest = Infinity;
      // Every orb carries its system's name (owner 2026-12-05: unlabelled orbs read as mystery lights); each label is capped to a fraction of its
      // distance, so the far ones are small, and it fades out as the orb comes close.
      for (const [index, orb] of orbs) if (!shown.has(index)) orb.node.setEnabled(false);
      for (const index of shown) {
        let orb = orbs.get(index);
        if (!orb) { orb = makeOrb(index, view.route?.[index]?.name); orbs.set(index, orb); }
        const z = view.nodesLu[index] * metresPerLaneUnit, ahead = z - lu * metresPerLaneUnit;
        const radius = orbRadius(ahead, 60);
        nearest = Math.min(nearest, Math.abs(ahead) / radius);
        orb.node.setEnabled(true); { const q = map.place(0, 0, z); orb.node.position.set(q.x, q.y, q.z); }
        const pulse = reduced ? .8 : .72 + .28 * Math.sin(activeTime * 2.4 + index * 1.9);
        orb.body.scaling.setAll(radius * .5 * (1 + (reduced ? 0 : .04 * Math.sin(activeTime * 3 + index))));
        orb.halo.scaling.setAll(radius * 3.3); orb.halo.visibility = globalThis.b5HyperDbg?.noHalo ? 0 : clamp(pulse * (1 - .85 * dark));
        // The label is capped to a fraction of its distance and fades out well before the orb is close, so it never covers the HUD.
        const labelWidth = Math.min(radius * 5.6, Math.abs(ahead) * .26);
        orb.label.position.y = radius * 2.1; orb.label.scaling.set(labelWidth, labelWidth / 4, 1);
        orb.labelMaterial.alpha = clamp((Math.abs(ahead) - 500 * scaleNow) / (700 * scaleNow)) * (1 - .9 * dark);
      }
      orbBodyMaterial.alpha = .4 * (1 - dark) * (1 - .75 * clamp(1 - nearest / 2.5));
      orbHaloMaterial.alpha = 1;

      // Storms.
      syncFeatures(view.features);
      // Only the pilot's nav beacons are drawn here; sites are the HUD's green transmission marker.
      syncBeacons(view.nav?.beacons ?? []);
      for (const item of features.values()) {
        item.next -= dt;
        if (item.next <= 0 && !reduced) { item.next = .25 + item.rand() * 1.5; item.pulse = 1; }
        item.pulse *= Math.exp(-9 * dt);
        const shimmer = reduced ? 0 : .08 * Math.sin(activeTime * 1.7 + item.feature.atLu * 9);
        item.material.alpha = clamp(.38 + .6 * item.pulse + shimmer) * (1 - .6 * dark);
        item.mesh.rotation.z = reduced ? 0 : activeTime * .08;
        if (item.pulse > .93 && !reduced) {
          const distance = (item.feature.atLu - lu) * metresPerLaneUnit;
          if (distance > 80 && distance < 1800 && lightningClock > .6) { lightningClock = .35; flash = Math.max(flash, .5); }
        }
      }

      // Wingmates.
      const seen = new Set();
      for (const mate of view.wing ?? []) {
        if (!mate?.id || !Number.isFinite(mate.lu)) continue;
        seen.add(mate.id);
        let mark = wingMarks.get(mate.id);
        if (!mark) { mark = wingSource.createInstance('wing ' + mate.id); mark.layerMask = hyperLayer; mark.isPickable = false; mark.parent = laneRoot; wingMarks.set(mate.id, mark); }
        const q = map.place((mate.x ?? 0) * scaleNow, (mate.y ?? 0) * scaleNow, mate.lu * metresPerLaneUnit); mark.position.set(q.x, q.y, q.z);
      }
      for (const key of [...wingMarks.keys()]) if (!seen.has(key)) removeWing(key);

      // Entry vortex: behind the ship at the start of the lane, collapsing as it recedes.
      const sinceEntry = activeTime;
      const entryLive = !ambushing && lu < .6 && sinceEntry < entrySeconds + 3.2;
      const collapseT = clamp((sinceEntry - .5) / 2.6);
      placeVortex(entry, -6, entryLive ? 420 * (1 - ease(collapseT)) + 12 : 0, 1, activeTime, entryLive ? 1 - ease(clamp((collapseT - .5) * 2)) : 0, -1);
      // The route exit stays anchored while the ship stops or flies backwards.
      // Emergency dropouts can exit at an earlier system, from the pilot's current position.
      const eta = Number.isFinite(view.etaSeconds) ? view.etaSeconds : Infinity;
      const plannedExit = view.nodesLu?.[exitIndex];
      const emergencyExit = view.controlMode && Number.isFinite(plannedExit) && plannedExit < lu && view.state === 'exiting';
      const exitLu = view.controlMode && Number.isFinite(plannedExit)
        ? (emergencyExit ? lu + 150 / metresPerLaneUnit : plannedExit)
        : lu + Math.max(0, eta) * Math.max(rate, 1e-4);
      const exitDistance = (exitLu - lu) * metresPerLaneUnit;
      const openness = ambushing || eta === Infinity ? 0 : ease(clamp(1 - Math.abs(exitDistance) / 2100));
      placeVortex(exit, exitLu * metresPerLaneUnit, 40 + 480 * openness, -1, activeTime, openness, 1);
      // Whiteout as the ship reaches the exit.
      placeBlindVortex();
      const blindWhite = blindSpec ? ease(clamp((blindSpec.s - (blindSpec.total - .45)) / .4)) : 0;
      const whiteout = Math.max(blindWhite, ambushing || eta === Infinity ? 0 : ease(clamp(1 - eta / 1.1)));
      const entryFlare = reduced || ambushing ? 0 : Math.max(0, 1 - activeTime / .45) * .8;
      const level = Math.max(whiteout * (reduced ? .4 : 1), entryFlare);
      screen.setEnabled(level > .01);
      screenMaterial.alpha = level;
      screenMaterial.emissiveColor.set(whiteout > entryFlare ? .72 : 1, whiteout > entryFlare ? .88 : .72, whiteout > entryFlare ? 1 : .36);
      if (level > .01 || bolts.some(bolt => bolt.mesh.isEnabled())) syncRig(fight ? backdrop.camera : camera);

      // Ambush warning: small orange vortices opening ahead on the beam.
      const alert = view.alert?.kind === 'ambush' ? view.alert : null;
      const wanted = alert ? ease(clamp(1 - (alert.inSeconds ?? 5) / 5)) : 0;
      shownAmbush += (wanted - shownAmbush) * (1 - Math.exp(-8 * dt));
      // In a fight, a vortex opens and closes where each attacker first appears (the first ~2.6 s after contact).
      if (ambushing) {
        for (const a of (backdrop.attackers ?? [])) if (arrivals.size < ambushVortices.length && !arrivals.has(a.id)) arrivals.set(a.id, {x: a.x, y: a.y, z: a.z, age: 0});
        for (const arrival of arrivals.values()) arrival.age += dt;
      }
      ambushVortices.forEach((v, i) => {
        if (ambushing) {
          const arrival = [...arrivals.values()][i];
          const open = arrival && arrival.age < 2.6 ? Math.sin(Math.PI * clamp(arrival.age / 2.6)) ** .7 : 0;
          if (arrival && open > .02) {
            placeVortex(v, 0, 14 + 90 * open, 1, activeTime * (1 + i * .3), open, -1);
            v.node.position.set(arrival.x - laneRoot.position.x, arrival.y - laneRoot.position.y, arrival.z - laneRoot.position.z);
          } else v.node.setEnabled(false);
          return;
        }
        const open = shownAmbush;
        placeVortex(v, lu * metresPerLaneUnit + 540 + i * 130, 12 + 70 * open, 1, activeTime * (1 + i * .3), open > .02 ? open : 0, -1);
        if (v.node.isEnabled()) { const q = map.place(i ? 44 : -38, 0, lu * metresPerLaneUnit + 540 + i * 130); v.node.position.set(q.x, q.y, q.z); }
      });

      // Speed streaks while a handoff surge is on.
      const streakLevel = reduced || ambushing ? 0 : clamp(shownSurge * .9 + Math.sin(Math.PI * skipT) * (skipping ? .8 : 0));
      const showStreaks = streakLevel > .02;
      if (streaksLive !== showStreaks) {
        streaksLive = showStreaks;
        for (const streak of streaks) streak.instance.setEnabled(showStreaks);
      }
      if (showStreaks) {
        streakSource.material.alpha = streakLevel * .75;
        streakClock += dt * (160 + 220 * streakLevel);
        for (const s of streaks) {
          const u = (s.u + streakClock / 520) % 1, z = 210 - u * 340;
          if (fight) { const cam = backdrop.camera.position; s.instance.position.set(cam.x + s.x, cam.y + s.y, cam.z + z); }
          else s.instance.position.set(shownX + s.x, shownY + s.y, z);
          s.instance.scaling.set(1, 1, s.len * (.6 + streakLevel));
        }
      }

      // Skip: the dark distortion opens ahead, swallows the ship, then the beam comes back further along.
      darkDisc.setEnabled(skipping && dark > .02);
      if (darkDisc.isEnabled()) {
        const grow = ease(clamp(skipT / .4)) * (1 - ease(clamp((skipT - .55) / .3)) * .85);
        if (fight) { const cam = backdrop.camera.position; darkDisc.position.set(cam.x, cam.y + 3, cam.z + 150 - 110 * ease(clamp(skipT / .6))); }
        else darkDisc.position.set(shownX, shownY + 3, 150 - 110 * ease(clamp(skipT / .6)));
        darkDisc.scaling.setAll(60 + 300 * grow); darkDisc.rotation.z = skipT * 9; darkMaterial.alpha = dark;
      }

      // A Shadow sighting, drawn from the instance's show clock (the server's age, advanced locally between snapshots).
      const sighting = !ambushing ? view.sighting : null;
      if (sighting && Number.isFinite(sighting.atLu)) {
        const id = sighting.atLu + '|' + sighting.side;
        if (!sight || sight.id !== id) sight = {id, t: sighting.age ?? 0};
        else { sight.t += dt; if (Math.abs(sight.t - (sighting.age ?? 0)) > 1.5) sight.t = sighting.age ?? 0; }
        const tNow = sight.t;
        showSighting(tNow, sighting);
        frameStats.sighting = tNow;
      } else if (sight || shadowVortex.node.isEnabled()) { hideSighting(); frameStats.sighting = null; }

      frameStats.swing = swing; frameStats.activeTime = activeTime; frameStats.reduced = reduced; frameStats.fight = fight; frameStats.lu = lu; frameStats.orbs = shown.size; frameStats.features = features.size; frameStats.skipping = skipping;
      frameStats.bend = map.active; frameStats.heading = heading0;
      frameStats.flash = flash; frameStats.bolts = bolts.filter(b => b.mesh.isEnabled()).length; frameStats.dark = dark;
      frameStats.entryShown = entry.node.isEnabled(); frameStats.exitShown = exit.node.isEnabled(); frameStats.shipX = shownX; frameStats.shipY = shownY;
    },
    dispose() {
      api.setActive(false);
      clearBeacons();
      for (const item of features.values()) item.dispose();
      for (const mesh of meshes) if (!mesh.isDisposed()) mesh.dispose(false, true);
      for (const light of lights) light.dispose();
      shadowHull?.dispose(); camera.dispose(); skyRig.dispose(); root.dispose();
    },
  };
  function removeWing(key) { wingMarks.get(key)?.dispose(); wingMarks.delete(key); }
  root.setEnabled(false);
  for (const mesh of meshes) mesh.setEnabled(false);
  return api;
}
