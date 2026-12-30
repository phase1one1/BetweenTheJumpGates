import {gateFunnelDepth,gateMouthScale,gateRailStretch,gateTilt,gateChargeSweep,gateSweepPosition,gateDiameterRatio} from '../../packages/sim/jump-timing.mjs';
import {vortexPalettes,createVortexSpirals} from './vortex-art.js';
import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {switchLight} from './light-switch.js';
import {holdStill} from './still-world.js';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';
const railEnd = 57;

const palettes = vortexPalettes;
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);

export function createJumpgateFactory(B, scene, mat) {
  const framework = mat('gate · titanium truss', '#3a4958');
  const trim = mat('gate · swept silver vanes', '#546b7c', '#0a131d', '#121b25');
  const terminal = mat('gate · field machinery', '#273642');
  const idle = mat('gate · idle status lamp', '#a25a3a', '#874525');
  function light(name, tint) {
    const material = mat(name, tint, tint);
    material.disableLighting = true;
    return material;
  }
  const head = light('gate · chase head', '#fff3dd');
  const tail = light('gate · chase trail', '#e7552a');
  const hot = light('gate · energized terminal', '#ffe1d3');

  function box(name, parent, material, width, height, depth, x, y, z) {
    const mesh = B.MeshBuilder.CreateBox(name, {width, height, depth}, scene);
    mesh.parent = parent;
    mesh.material = material;
    mesh.position.set(x, y, z);
    mesh.isPickable = false;
    return mesh;
  }

  function fin(parent, direction, z) {
    const vertices = [];
    // Paired narrow swept vanes follow each truss bay. Their tips rake back along the boom.
    for (const y of [1.8, 2.65]) {
      vertices.push(
        direction * 1.8, y, z + 3.7,
        direction * 9.7, y + 1.8, z - 4.9,
        direction * 7.5, y + 1.8, z - 5.5,
        direction * 2.3, y, z - 1.2,
      );
    }
    const indices = [0,1,2,0,2,3, 4,6,5,4,7,6, 0,4,5,0,5,1, 1,5,6,1,6,2, 2,6,7,2,7,3, 3,7,4,3,4,0];
    if (direction < 0) indices.reverse();
    const normals = [];
    B.VertexData.ComputeNormals(vertices, indices, normals);
    const data = new B.VertexData();
    data.positions = vertices;
    data.indices = indices;
    data.normals = normals;
    const mesh = new B.Mesh('gate swept vane', scene);
    data.applyToMesh(mesh);
    mesh.parent = parent;
    mesh.material = trim;
    mesh.isPickable = false;
    return mesh;
  }

  function fieldTexture(name, size, shade) {
    const texture = new B.DynamicTexture(name,{width:size,height:size},scene,true);
    const ctx = texture.getContext();
    const pixels = ctx.createImageData(size,size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = 2 * (x + 0.5) / size - 1, dy = 2 * (y + 0.5) / size - 1;
        const i = 4 * (y * size + x);
        shade(pixels.data, i, Math.hypot(dx, dy), Math.atan2(dy, dx));
      }
    }
    ctx.putImageData(pixels,0,0);
    texture.update();
    texture.hasAlpha = true;
    return texture;
  }

  const vortexTextures = createVortexSpirals(scene);

  const throat = fieldTexture('gate · opaque throat', 64, (rgba,i,r) => {
    rgba[i] = 1; rgba[i + 1] = 3; rgba[i + 2] = 8;
    rgba[i + 3] = 255 * ease(clamp((1-r) / .52));
  });
  const lerpC = (a,b,k) => [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  const streamOf = (kind) => { const p = palettes[kind]; return fieldTexture('gate · turbulent plasma '+kind, 256, (rgba,i,r,angle) => {
    const fold = .24 * Math.sin(angle * 2 - r * 7) + .08 * Math.sin(angle * 7 + r * 23);
    const sweep = angle + 1.73 * Math.log(Math.max(.2,r)) + fold;
    const cloud = Math.pow(.5 + .5 * Math.sin(5 * sweep + r * 15),2.5);
    const vapor = .72 + .28 * Math.sin(angle * 3 - r * 35);
    const nearEdge = ease(clamp((1 - r + .04 * Math.sin(angle * 3)) / .24));
    const c = lerpC(p.stream,p.streamHi,cloud);
    rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2];
    rgba[i + 3] = 117 * cloud * vapor * ease(clamp((r - .31) / .43)) * nearEdge;
  }); };
  const filamentOf = (kind) => { const p = palettes[kind]; return fieldTexture('gate · near ion wisps '+kind, 256, (rgba,i,r,angle) => {
    const phase = angle + 1.4 * Math.log(Math.max(.24,r)) + .16 * Math.sin(angle * 4 + r * 13);
    const breaks = Math.pow(.5 + .5 * Math.sin(angle * 4 + r * 28),2);
    const wisp = Math.pow(.5 + .5 * Math.sin(11 * phase + Math.sin(angle * 6 - r * 17)),4);
    rgba[i] = p.filament[0]; rgba[i + 1] = p.filament[1]; rgba[i + 2] = p.filament[2];
    rgba[i + 3] = 90 * wisp * breaks * ease(clamp((r - .43) / .32)) * ease(clamp((1 - r) / .2));
  }); };
  const flashOf = (kind) => { const p = palettes[kind]; return fieldTexture('gate · ignition bloom '+kind, 64, (rgba,i,r) => {
    const core = Math.max(0,1 - 2 * r), c = lerpC(p.flashEdge,p.flashCore,core);
    rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2];
    rgba[i + 3] = 255 * Math.pow(Math.max(0,1-r),2);
  }); };
  function glow(name, texture) {
    const material = light(name,'#ffffff');
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.useAlphaFromDiffuseTexture = true;
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    return material;
  }
  const throatMaterial = glow('gate · dark throat', throat);
  const sets = {};
  for (const kind of Object.keys(palettes)) {
    const field = glow('gate · rotating funnel '+kind, vortexTextures[kind]);
    field.alphaMode = B.Engine.ALPHA_ADD;
    field.alpha = .78;
    const streamMaterial = glow('gate · streaming ions '+kind, streamOf(kind));
    streamMaterial.alphaMode = B.Engine.ALPHA_ADD;
    const filamentMaterial = glow('gate · near filaments '+kind, filamentOf(kind));
    filamentMaterial.alphaMode = B.Engine.ALPHA_ADD;
    sets[kind] = {field, stream: streamMaterial, filament: filamentMaterial, flash: glow('gate · ignition '+kind, flashOf(kind))};
  }

  // All gates are alike: the one of the system just left serves in the next.
  let spare = null;
  return function makeGate(id) {
    const gate = spare ?? buildGate();
    spare = null;
    gate.root.name = 'jumpgate '+id;
    gate.root.setEnabled(true);
    return gate;
  };
  function buildGate() {
    const root = new B.TransformNode('jumpgate', scene);
    const booms = [],frames = [];
    const staticMeshes = new Map();
    function retain(mesh) {
      if (!staticMeshes.has(mesh.material)) staticMeshes.set(mesh.material,[]);
      staticMeshes.get(mesh.material).push(mesh);
      return mesh;
    }
    for (let i = 0; i < 4; i++) {
      const angle = (i + .5) * Math.PI / 2;
      const boom = new B.TransformNode('jumpgate pylon '+(i+1),scene);
      boom.parent = root;
      const slope=gateTilt*gateRailStretch/gateMouthScale;
      boom.scaling.set(1.18,1.18,Math.hypot(1,slope));
      boom.position.set(Math.cos(angle)*46,Math.sin(angle)*46,0);
      boom.rotationQuaternion=B.Quaternion.RotationAxis(new B.Vector3(0,0,1),angle-Math.PI/2)
        .multiply(B.Quaternion.RotationAxis(new B.Vector3(1,0,0),Math.atan(slope)));
      for (const x of [-2.35,2.35]) {
        retain(box('longeron',boom,framework,1.15,2.7,118,x,0,0));
        retain(box('inner current bus',boom,framework,.7,.7,115,x,-2.15,0));
      }
      for (let bay = 0; bay < 10; bay++) {
        const z = -51.3 + 11.4 * bay;
        retain(box('truss cross bracket',boom,framework,5.7,3.5,.95,0,0,z));
        if (bay < 9) {
          const brace = retain(box('truss diagonal',boom,framework,.52,.7,12.4,0,.85,z+5.7));
          brace.rotation.y = (bay%2 ? -1 : 1) * .38;
        }
        retain(fin(boom,-1,z)); retain(fin(boom,1,z));
        if (bay%3 === 0) retain(box('standby lamp',boom,idle,2.7,.42,.9,0,-2.9,z));
      }
      for (const z of [-50,50]) retain(box('field terminal housing',boom,terminal,7.4,5.5,10,0,.65,z));
      const first = box('traveling impulse',boom,head,4.5,.5,3.1,0,-2.7,0);
      const second = box('traveling impulse wake',boom,tail,4,.4,5.5,0,-2.72,0);
      const strike = box('terminal ignition',boom,hot,5,1.8,3.6,0,-2.5,0);
      const bloom = B.MeshBuilder.CreatePlane('terminal ignition bloom',{size:26},scene);
      bloom.parent = boom;
      bloom.position.y = -2;
      bloom.material = sets.orange.flash;
      bloom.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
      bloom.isPickable = false;
      first.setEnabled(false); second.setEnabled(false);
      strike.setEnabled(false); bloom.setEnabled(false);
      booms.push({first,second,strike,bloom});
    }
    for (const [material, meshes] of staticMeshes) {
      for (const mesh of meshes) mesh.computeWorldMatrix(true);
      const batch = B.Mesh.MergeMeshes(meshes,true,true,undefined,false,false);
      if (batch) {
        batch.name = material.name;
        batch.parent = root;
        batch.isPickable = false;
        frames.push(batch);
      }
    }

    function disc(name, radius, material, order) {
      const mesh = B.MeshBuilder.CreateDisc(name,{radius,tessellation:64,sideOrientation:B.Mesh.DOUBLESIDE},scene);
      mesh.parent = root;
      mesh.material = material;
      mesh.alphaIndex = order;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      return mesh;
    }
    const core = disc('gate throat',18,throatMaterial,0);
    // Polar UVs carry the spiral photograph down the curved wall into the throat.
    const field=new B.Mesh('jump vortex tunnel',scene);
    const positions=[],uvs=[],indices=[];
    for(let row=0;row<=32;row++)for(let col=0;col<=72;col++){
      const t=row/32,a=col/72*Math.PI*2,r=.12+.88*t;
      positions.push(43*r*Math.cos(a),43*r*Math.sin(a),gateFunnelDepth-108*t*t);
      uvs.push(.5+.5*r*Math.cos(a),.5+.5*r*Math.sin(a));
      const i=row*73+col;
      if(row && col)indices.push(i-74,i-1,i,i-74,i,i-73);
    }
    const geom=new B.VertexData();geom.positions=positions;geom.indices=indices;geom.uvs=uvs;
    geom.applyToMesh(field);field.material=sets.orange.field;field.parent=root;field.isPickable=false;field.setEnabled(false);
    const shear = disc('gate aperture flow',44,sets.orange.stream,2);
    const wisps = disc('gate mouth wisps',46,sets.orange.filament,3);
    root.scaling.set(gateMouthScale,gateMouthScale,gateRailStretch);
    const spill=new PointLight('gate field spill',new B.Vector3(0,8,-18),scene);
    spill.parent=root;spill.diffuse=Color3.FromHexString(palettes.orange.spill);
    spill.specular=Color3.FromHexString(palettes.orange.spillSpecular);spill.intensity=0;spill.setEnabled(false);
    // Dispose with its owner even when a system change removes a gate.
    root.onDisposeObservable.addOnce(()=>spill.dispose());
    // The frame never moves within the gate: its matrices are set again only when the gate itself is placed elsewhere.
    let still;
    let openSpread = 0;
    let active = false, opened = false, igniting = false, kindShown = 'orange';
    // Collapse after the vortex has done its work: a client-only coda (the sim drops the activity the moment the last ship is through).
    let collapse = null, lastSpread = 1, lastOpenTime = 0, lastKind = 'orange';
    const collapseSeconds = .85, reducedCollapseSeconds = .3;
    function setKind(kind) {
      if (kind === kindShown) return;
      kindShown = kind;
      const set = sets[kind], palette = palettes[kind];
      field.material = set.field; shear.material = set.stream; wisps.material = set.filament;
      for (const {bloom} of booms) bloom.material = set.flash;
      spill.diffuse = Color3.FromHexString(palette.spill);
      spill.specular = Color3.FromHexString(palette.spillSpecular);
    }
    function showVortex(open) {
      if (open !== opened) {
        opened = open;
        core.setEnabled(open); field.setEnabled(open); shear.setEnabled(open); wisps.setEnabled(open);
      }
    }
    const mouthFactor = 2 * gateDiameterRatio / (1 + gateDiameterRatio);
    function pose(spread, openTime, spin) {
      openSpread = spread;
      core.scaling.setAll(spread);
      field.scaling.set(spread * mouthFactor, spread * mouthFactor, spread);
      shear.scaling.setAll(spread * mouthFactor * (1 + Math.sin(openTime * 7) * .026));
      wisps.scaling.setAll(spread * mouthFactor * (1 + Math.sin(openTime * 11) * .018));
      // Entry swirls inward, exit swirls outward (canon, from memory: yellow in / blue out).
      const direction = -spin;
      field.rotation.z = openTime * 1.75 * direction;
      shear.rotation.z = openTime * 2.67 * direction;
      wisps.rotation.z = (.31 + openTime * 3.25) * direction;
      core.position.z = gateFunnelDepth;
      field.position.z = gateFunnelDepth * (1 - spread);
      shear.position.z = gateFunnelDepth - 108 * spread;
      wisps.position.z = shear.position.z - 2;
    }
    function rails(z, cycle, strikeScale, reach) {
      for (const {first,second,strike,bloom} of booms) {
        first.position.z = z;
        second.position.z = Math.max(-railEnd, Math.min(railEnd, z + 5 * reach));
        if (igniting) {
          strike.position.z = z;
          bloom.position.z = strike.position.z;
          bloom.scaling.setAll(strikeScale * (.45 + .95 * Math.pow(.5 + .5 * Math.cos(cycle * 2 * Math.PI), 3)));
        }
      }
    }
    const gate = {
      root,
      /** The gate is no longer needed: shut it at once and keep it for the next system. */
      release() {
        if (spare || root.isDisposed()) {root.dispose(); return;}
        collapse = null; active = igniting = false;
        showVortex(false); setKind('orange');
        for (const boom of booms) for (const part of Object.values(boom)) part.setEnabled(false);
        switchLight(spill,false); spill.intensity = 0;
        root.setEnabled(false);
        spare = gate;
      },
      // The open funnel's mouth in world space for the star lens, or null while the gate is shut.
      mouth() {
        if (!opened) return null;
        const yaw = root.rotation.y, p = root.position;
        return {x: p.x + Math.sin(yaw) * gateClipZ, y: p.y, z: p.z + Math.cos(yaw) * gateClipZ,
          radius: 44 * root.scaling.x * mouthFactor * openSpread, open: openSpread};
      },
      // activity: the sim's {phase:'charging'|'open', elapsed}. extra: {kind:'orange'|'blue', prime:0..1 while the gate wakes for an
      // armed jump, reduced:boolean}. Phases of one jump as the player sees them:
      //  prime   (client, while the ship flies to its slot)  energy pulses crawl along the four arms, terminals warm up
      //  charge  (sim 'charging', .9 s)                      pulses race arm to arm, terminals ignite, the funnel unfolds
      //  open    (sim 'open', 2.2 s)                         full funnel, ions spiral, the ship flies in (or out)
      //  collapse(client, after the activity ends)           the funnel winds up, shrinks and snaps shut with a last flash
      animate(activity, extra = {}) {
        (still ??= holdStill(root, frames)).sync();
        const kind = extra.kind === 'blue' ? 'blue' : 'orange';
        const reduced = !!extra.reduced;
        const now = performance.now() / 1000;
        const charging = activity?.phase === 'charging';
        const isOpen = activity?.phase === 'open';
        const priming = !activity && extra.prime > 0.01;
        if (activity || priming) setKind(kind);
        const palette = palettes[kindShown];
        if (activity) {
          collapse = null;
          lastKind = kindShown;
        } else if (opened && !collapse && !priming) {
          collapse = {start: now};
          globalThis.b5GateAudio?.collapse?.({kind: kindShown, reduced}); // audio hook: flight-audio.js registers it
        }
        let collapseT = -1;
        if (collapse) {
          collapseT = (now - collapse.start) / (reduced ? reducedCollapseSeconds : collapseSeconds);
          if (collapseT >= 1) collapse = null;
        }
        const collapsing = collapse && collapseT >= 0 && collapseT < 1;
        const energized = charging || isOpen || collapsing;
        switchLight(spill,!!(energized || priming));
        spill.range = 170 * root.scaling.x;
        spill.intensity = priming ? .25 + 1.4 * extra.prime :
          charging ? 1.8 + 1.8 * clamp(activity.elapsed / gateChargeSweep) :
          isOpen ? 3.6 : collapsing ? 3.6 * (1 - ease(collapseT)) : 0;
        const wantPulses = charging || priming;
        if (wantPulses !== active) {
          active = wantPulses;
          for (const {first,second} of booms) { first.setEnabled(active); second.setEnabled(active); }
        }
        const ignition = charging || priming || (isOpen && activity.elapsed < .24) || (collapsing && collapseT < .3);
        if (ignition !== igniting) {
          igniting = ignition;
          for (const {strike,bloom} of booms) { strike.setEnabled(igniting); bloom.setEnabled(igniting); }
        }
        if (priming) {
          // Slow crawl that quickens as the ship closes on its slot; terminals pulse small and warm.
          const rate = .35 + .95 * extra.prime;
          const cycle = (now * rate) % 1;
          const z = -(cycle * 2 - 1) * railEnd;
          rails(z, now * rate * 3, .12 + .38 * extra.prime, 1);
          showVortex(false);
          return;
        }
        if (collapsing) {
          showVortex(true);
          const t = collapseT, spread = Math.max(.001, lastSpread * (1 - ease(t)));
          // The funnel winds up as it closes; one last flash at the terminals in the first third.
          pose(spread, lastOpenTime + t * (reduced ? 1 : 3.2), palette.spin);
          rails(railEnd * (1 - 2 * Math.min(1, t * 2.5)), t * 6, 1.1 * (1 - t), 1);
          return;
        }
        showVortex(charging || isOpen);
        if (!activity) return;
        const cycle = charging ? gateSweepPosition(clamp(activity.elapsed / gateChargeSweep)) : 1;
        const z = -(cycle * 2 - 1) * railEnd;
        rails(z, charging ? cycle * 10 : activity.elapsed * 6, 1, 1);
        const openTime = charging ? activity.elapsed : gateChargeSweep + activity.elapsed;
        const spread = .045 + .955 * ease(cycle);
        lastSpread = spread; lastOpenTime = openTime;
        pose(spread, openTime, palette.spin);
      },
    };
    return gate;
  }
}
