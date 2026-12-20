import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {
  maximusChord, maximusHull, maximusTurrets, maximusWingGun,
  maximusWingGunMuzzle, maximusWingHalfThickness, maximusWingPoint,
} from '../../packages/sim/maximus.mjs';

// Owner-approved Centauri refit based on the AoG BW-259 miniature and the four
// orthographic design studies. Authored in tactical metres, with the bow on +Z.
const SIDES = [-1, 1];
const UP = [0, 1, 0];
const FORE = [0, 0, 1];
const AFT = [0, 0, -1];
const TAU = Math.PI * 2;
const TILE = 15;
const mix = (a, b, t) => a + (b - a) * t;
const minus = (a, b) => a.map((v, i) => v - b[i]);
const plusScaled = (a, b, scale) => a.map((v, i) => v + b[i] * scale);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const blendPoint = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

const finishes = new WeakMap();
function enamel(scene, label, hue) {
  return canvasTexture(scene, label, 512, 512, (ctx, w, h) => {
    const tone = shade => `rgb(${hue.map(value => value + shade).join(',')})`;
    ctx.fillStyle = tone(-12);
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const y = row * 64;
      for (let col = -1; col < 4; col++) {
        const x = col * 128 + (row % 2) * 64;
        const shade = (row * 53 + (col + 1) * 13) % 9 - 3;
        const sheen = ctx.createLinearGradient(x, y, x + 115, y + 64);
        sheen.addColorStop(0, tone(shade + 2));
        sheen.addColorStop(1, tone(shade - 4));
        ctx.fillStyle = sheen;
        ctx.fillRect(x + 1, y + 1, 127, 63);
        ctx.fillStyle = 'rgba(193,153,179,.13)';
        ctx.fillRect(x + 3, y + 2, 120, 1);
        ctx.fillStyle = 'rgba(29,20,32,.11)';
        ctx.fillRect(x + 7, y + 7, 2, 7);
        ctx.fillRect(x + 11, y + 7, 1, 5);
      }
    }
  }, true);
}

function maximusFinishes(scene) {
  if (finishes.has(scene)) return finishes.get(scene);
  const bronze = canvasTexture(scene, 'Maximus brushed gold', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#af804b';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const grain = (19 * y + y * y) % 23;
      ctx.fillStyle = grain > 9 ? 'rgba(239,191,117,.13)' : 'rgba(52,30,34,.12)';
      ctx.fillRect(0, y, w, 1);
    }
  }, true);
  const mat = (name, color, sheen, power, texture) => {
    const material = new StandardMaterial('Maximus ' + name, scene);
    material.diffuseColor = Color3.FromHexString(color);
    material.specularColor = new Color3(sheen, sheen * .87, sheen * .76);
    material.specularPower = power;
    if (texture) material.diffuseTexture = texture;
    return material;
  };
  const emit = (name, color, strength) => {
    const material = mat(name, '#000000', 0, 24);
    material.emissiveColor = Color3.FromHexString(color).scale(strength);
    material.disableLighting = true;
    return material;
  };
  const materials = {
    plum: mat('plum enamel', '#ffffff', .105, 38, enamel(scene, 'Maximus violet panels', [103, 59, 101])),
    shoulder: mat('plum armour', '#ffffff', .14, 42, enamel(scene, 'Maximus shadow panels', [72, 43, 72])),
    keel: mat('aubergine keel', '#23172c', .08, 30),
    gold: mat('brushed gold', '#ffffff', .17, 42, bronze),
    bronze: mat('aged bronze', '#563c27', .15, 36),
    recess: mat('insets', '#15111d', .07, 25),
    alloy: mat('titanium', '#352e3c', .18, 38),
    windows: emit('deck lights', '#ffd3a0', .63),
    ion: emit('drive rings', '#758fff', .79),
    core: emit('drive cores', '#bfdcff', .97),
  };
  finishes.set(scene, materials);
  return materials;
}

// Build separate smooth patches or creased plates into one mesh per finish.
function createBatches(root, materials, middle = false) {
  const buckets = new Map();
  function bucket(finish) {
    if (!buckets.has(finish)) buckets.set(finish, {positions: [], uvs: [], indices: []});
    return buckets.get(finish);
  }
  function surface(finish, rows, outward, uv) {
    const {positions, uvs, indices} = bucket(finish);
    const base = positions.length / 3;
    const columns = rows[0].length;
    const axis = outward.map(Math.abs);
    const project = axis[1] >= axis[0] && axis[1] >= axis[2] ? [0, 2] : axis[0] >= axis[2] ? [2, 1] : [0, 1];
    rows.forEach((row, i) => row.forEach((p, j) => {
      positions.push(...p);
      uvs.push(...(uv ? uv(i, j, p) : project.map(n => p[n] / TILE)));
    }));
    function triangle(a, b, c) {
      const ab = minus(rows[b[0]][b[1]], rows[a[0]][a[1]]);
      const ac = minus(rows[c[0]][c[1]], rows[a[0]][a[1]]);
      const alignment = dot(cross(ab, ac), outward);
      if (Math.abs(alignment) < 1e-10) return;
      const ids = [a, b, c].map(([i, j]) => base + i * columns + j);
      indices.push(...(alignment > 0 ? [ids[0], ids[2], ids[1]] : ids));
    }
    for (let i = 1; i < rows.length; i++) {
      for (let j = 1; j < columns; j++) {
        triangle([i - 1, j - 1], [i - 1, j], [i, j]);
        triangle([i - 1, j - 1], [i, j], [i, j - 1]);
      }
    }
  }
  const quad = (finish, a, b, c, d, outward) => surface(finish, [[a, b], [d, c]], outward);
  function fan(finish, points, center, outward) {
    const loop = [...points, points[0]];
    surface(finish, [loop, loop.map(() => center)], outward);
  }
  // All cross sections are counterclockwise in the xy plane.
  function loft(rings, finishByEdge, cap = 'keel') {
    if (middle) rings = rings.filter((_, i) => i % 2 === 0 || i === rings.length - 1);
    for (let j = 0; j < rings[0].length; j++) {
      const next = (j + 1) % rings[0].length;
      const [dx, dy] = minus(rings[0][next], rings[0][j]);
      surface(finishByEdge[j], rings.map(r => [r[j], r[next]]), [dy, -dx, 0]);
    }
    for (const [ring, face] of [[rings[0], AFT], [rings.at(-1), FORE]]) {
      const center = ring.reduce((sum, point) => plusScaled(sum, point, 1 / ring.length), [0, 0, 0]);
      fan(cap, ring, center, face);
    }
  }
  // Annular profiles with independent materials. The profile can turn back
  // inside the rim to model a visible bore (or extend to zero radius to cap it).
  function turned(finish, center, axis, profile, sides = 14) {
    if (middle) {
      sides = Math.min(sides, 6);
      if (profile.length > 3) profile = [profile[0], profile[Math.floor(profile.length / 2)], profile.at(-1)];
    }
    const {positions, uvs, indices} = bucket(finish);
    const across = cross(axis, [1, 0, 0]);
    const spokes = Array.from({length: sides}, (_, j) => {
      const angle = TAU * j / sides;
      return plusScaled([Math.cos(angle), 0, 0], across, Math.sin(angle));
    });
    for (let i = 1; i < profile.length; i++) {
      const [start, end] = [profile[i - 1], profile[i]];
      const base = positions.length / 3;
      for (const [distance, radius] of [start, end]) {
        const origin = plusScaled(center, axis, distance);
        for (const spoke of spokes) {
          positions.push(...plusScaled(origin, spoke, radius));
          uvs.push((center[0] + distance + radius * spoke[0]) / TILE, (center[1] + distance + radius * (spoke[1] + spoke[2])) / TILE);
        }
      }
      for (let j = 0; j < sides; j++) {
        const a = base + j, b = base + (j + 1) % sides;
        if (start[1] > 0) indices.push(a, b + sides, b);
        if (end[1] > 0) indices.push(a, a + sides, b + sides);
      }
    }
  }
  function build() {
    for (const [finish, {positions, uvs, indices}] of buckets) {
      const data = new VertexData();
      data.positions = positions;
      data.uvs = uvs;
      data.indices = indices;
      data.normals = [];
      VertexData.ComputeNormals(positions, indices, data.normals);
      const mesh = new Mesh(root.name + ' ' + materials[finish].name, root.getScene());
      data.applyToMesh(mesh);
      mesh.material = materials[finish];
      mesh.isPickable = false;
      mesh.parent = root;
    }
  }
  return {surface, quad, loft, turned, build, middle};
}

// Cross sections of the main hull from the lower port keel, around the
// starboard shoulder and over the spine. The bow becomes a shallow spear tip.
const HULL = [
  // z, half width, keel y, seam y, shoulder y, deck y
  [-31.7, 5.9, -2.6, -.9, .5, 2.1],
  [-29.7, 7.1, -3.2, -.8, 1.35, 2.85],
  [-26.8, 9.1, -3.55, -.7, 1.75, 3.2],
  [-22, 10.95, -3.85, -.65, 2.0, 3.65],
  [-13, 11.55, -4.0, -.6, 2.25, 3.9],
  [-2, 11.65, -4.05, -.55, 2.4, 4.1],
  [8.5, 11.2, -3.85, -.5, 2.35, 4.05],
  [13, 10.8, -3.65, -.48, 2.25, 3.95],
  [16.8, 8.8, -3.5, -.4, 2.14, 3.8],
  [20, 7.85, -3.4, -.37, 1.97, 3.5],
  [24, 7.52, -3.25, -.34, 1.72, 3.07],
  [27, 6.7, -2.95, -.35, 1.46, 2.7],
  [30, 5.15, -2.5, -.42, 1.06, 2.0],
  [32.7, 3.3, -1.95, -.6, .56, 1.16],
  [34.75, 1, -1.22, -.77, -.17, .18],
  [35.16, .38, -1.0, -.79, -.61, -.46],
];

function hullFrame([z, width, keel, seam, shoulder, deck]) {
  return [
    [-.56, keel], [.56, keel], [.79, mix(keel, seam, .22)], [.965, mix(keel, seam, .71)],
    [1, seam], [.985, mix(seam, shoulder, .23)], [.88, shoulder], [.67, mix(shoulder, deck, .77)],
    [.33, deck], [-.33, deck], [-.67, mix(shoulder, deck, .77)], [-.88, shoulder],
    [-.985, mix(seam, shoulder, .23)], [-1, seam], [-.965, mix(keel, seam, .71)], [-.79, mix(keel, seam, .22)],
  ].map(([x, y]) => [x * width, y, z]);
}

function sculptHull({loft, surface, quad, turned, middle}) {
  const hullRings = HULL.map(hullFrame);
  loft(hullRings, [
    'keel', 'shoulder', 'plum', 'shoulder', 'recess', 'plum', 'shoulder', 'plum',
    'plum', 'plum', 'shoulder', 'plum', 'recess', 'shoulder', 'plum', 'shoulder',
  ], 'shoulder');

  // The upper armour follows the deck taper into the prow and the aft step.
  const spine = [
    // z, visible half width, deck y, ridge y
    [-29.4, 1.55, 2.65, 3.12], [-26.7, 2.6, 3.12, 4.04], [-21.6, 3.24, 3.52, 4.88],
    [-13, 3.75, 3.78, 5.24], [-4.4, 3.9, 3.95, 5.32], [6, 3.77, 3.92, 5.3],
    [14.7, 3.55, 3.78, 5.14], [19.9, 3.34, 3.38, 4.81], [23.6, 2.78, 3.05, 4.14],
    [26.6, 2.08, 2.63, 3.43], [29.4, 1.42, 2.09, 2.62], [31.4, .56, 1.29, 1.77],
  ];
  const armour = spine.map(([z, w, base, roof]) => [
    [-w, base - .22, z], [w, base - .22, z], [w, base + .25, z], [w * .82, mix(base, roof, .7), z],
    [w * .52, roof, z], [-w * .52, roof, z], [-w * .82, mix(base, roof, .7), z], [-w, base + .25, z],
  ]);
  loft(armour, ['recess', 'recess', 'shoulder', 'plum', 'shoulder', 'plum', 'shoulder', 'recess'], 'shoulder');

  // Fine bronze rails follow the armour at the shoulders. Put the glass into
  // those same sloped faces in short groups to give the frigate a deck scale.
  for (const s of SIDES) {
    const [lowerEdge, upperEdge] = s > 0 ? [2, 3] : [7, 6];
    const sidePoint = (row, height) => plusScaled(blendPoint(row[lowerEdge], row[upperEdge], height), [s, .35, 0], .018);
    surface('gold', armour.slice(1, -1).map(row => [sidePoint(row, .12), sidePoint(row, .23)]), [s, .5, 0]);
    for (const [left, first, count] of (middle ? [] : [[2, .16, 4], [4, .17, 5], [6, .15, 4], [7, .12, 4], [8, .12, 3]])) {
      const rowAt = t => armour[left].map((point, i) => blendPoint(point, armour[left + 1][i], t));
      const a = rowAt(first), b = rowAt(first + count * .12);
      quad('recess', sidePoint(a, .38), sidePoint(b, .38), sidePoint(b, .79), sidePoint(a, .79), [s, .5, 0]);
      for (let i = 0; i < count; i++) {
        const lo = rowAt(first + .03 + i * .12), hi = rowAt(first + .09 + i * .12);
        const pane = (row, h) => plusScaled(sidePoint(row, h), [s, .35, 0], .014);
        quad('windows', pane(lo, .45), pane(hi, .45), pane(hi, .68), pane(lo, .68), [s, .5, 0]);
      }
    }

    const shoulder = hullRings.slice(2, 10).map(ring => {
      const [a, b] = s > 0 ? [ring[6], ring[7]] : [ring[11], ring[10]];
      return [a, b];
    });
    const seamPoint = ([a, b], t) => plusScaled(blendPoint(a, b, t), [s, 1, 0], .019);
    surface('recess', shoulder.map(pair => [seamPoint(pair, .37), seamPoint(pair, .53)]), [s, 1, 0]);
    surface('bronze', shoulder.map(pair => [seamPoint(pair, .30), seamPoint(pair, .37)]), [s, 1, 0]);

    // Floating the plate a few centimetres preserves the curved bevel while a
    // thin shadow break divides the upper and lower plates of the prow.
    const chine = hullRings.slice(7, -1).map(ring => {
      const [a, b] = s > 0 ? [ring[5], ring[6]] : [ring[12], ring[11]];
      const location = t => plusScaled(blendPoint(a, b, t), [s, .2, 0], .022);
      return [location(.08), location(.23)];
    });
    surface('gold', chine, [s, .5, 0]);
    const gun = [s * 3.4, .1, 25.3];
    turned('shoulder', gun, FORE, [[0, 1.43], [3.5, 1.62], [5.62, 1.4], [6.12, 1.09]]);
    turned('bronze', gun, FORE, [[5.9, 1.14], [6.22, 1.08], [6.42, .85]]);
    turned('alloy', gun, FORE, [[6.31, .82], [9.51, .82], [9.87, .72]]);
    turned('recess', gun, FORE, [[9.87, .72], [9.87, .50], [9.56, .46], [9.56, 0]]);
  }
}

function fairWings({surface, quad, turned, middle}) {
  // The brass field wraps both faces. Its dark shoulder seams and the aft
  // edge band share the skin vertices, so the inlays read as armour sections.
  const fields = [
    ['plum', [0, .032, .08, .14, .2, .26, .312]],
    ['recess', [.312, .32]],
    ['bronze', [.32, .332]],
    ['gold', [.332, .386, .444, .5, .55]],
    ['bronze', [.55, .562]],
    ['recess', [.562, .57]],
    ['plum', [.57, .63, .69, .75, .81, .86, .91, .945, .97, .987, 1]],
  ];
  const chordSamples = middle ? [0, .53, 1] : [0, .035, .085, .16, .27, .39, .53, .67, .8, .9, .96, .986];
  const ribSpans = middle ? [] : [.046, .09, .14, .19, .244, .285, .343, .394, .447, .498, .538, .599, .66, .716, .774, .829, .876, .924];
  for (const s of SIDES) {
    const frame = span => {
      const [x, y, angle] = maximusWingPoint(span);
      const [front, back] = maximusChord(span);
      return {
        x: s * x, y, front, back, normal: [s * Math.sin(angle), Math.cos(angle), 0],
        thickness: maximusWingHalfThickness(span) * (1 + .55 * (1 - span)),
        fullness: .46 - .16 * span,
      };
    };
    const skin = (f, chord, side) => {
      const taper = Math.min(1, (f.front - f.back) / .9);
      const contour = f.fullness + (1 - f.fullness) * Math.pow(Math.sin(Math.PI * chord), .60);
      const crown = mix(.3, contour, taper);
      return plusScaled([f.x, f.y, mix(f.front, f.back, chord)], f.normal, f.thickness * crown * side);
    };
    const wingUV = (i, j, p) => [Math.abs(p[0]) / TILE, p[2] / TILE];
    const inset = (f, side) => skin(f, .047, side * .58);
    for (const [finish, spans] of fields) {
      const frames = (middle ? spans.filter((_, i) => i % 3 === 0 || i === spans.length - 1) : spans).map(frame);
      for (const sign of SIDES) {
        const outward = [s * sign * .45, sign, 0];
        const shell = finish === 'plum' && sign < 0 ? 'shoulder' : finish;
        surface(shell, frames.map(f => chordSamples.map(c => skin(f, c, sign))), outward, wingUV);
        if (middle) continue;
        surface('bronze', frames.map(f => [.986, 1].map(c => skin(f, c, sign))), outward, wingUV);
        const bevel = f => blendPoint(skin(f, 0, sign), inset(f, sign), .16);
        surface('bronze', frames.map(f => [skin(f, 0, sign), bevel(f)]), FORE);
        surface('shoulder', frames.map(f => [bevel(f), inset(f, sign)]), FORE);
      }
      surface('bronze', frames.map(f => SIDES.map(sign => skin(f, 1, sign))), AFT);
      const leadingEdge = middle ? (f, sign) => skin(f, 0, sign) : inset;
      surface('recess', frames.map(f => SIDES.map(sign => leadingEdge(f, sign))), FORE);
    }

    // Ribs cross the recessed leading face, between the two thin shell lips.
    for (const span of ribSpans) {
      const width = mix(.0105, .0038, span);
      const a = frame(span - width), b = frame(span + width);
      const outer = (f, sign) => plusScaled(skin(f, 0, .9 * sign), FORE, .025);
      const inside = (f, sign) => plusScaled(inset(f, sign), FORE, .04);
      quad('shoulder', outer(a, -1), inside(a, -1), inside(a, 1), outer(a, 1), [-s, 0, .3]);
      quad('shoulder', inside(b, -1), outer(b, -1), outer(b, 1), inside(b, 1), [s, 0, .3]);
      quad('alloy', outer(a, -1), outer(b, -1), outer(b, 1), outer(a, 1), FORE);
    }

    // Grow the gun shroud back into the ribbed face and keep its original muzzle.
    const [mx, my, mz] = maximusWingGunMuzzle;
    const gun = [s * mx, my, mz - maximusWingGun.length - 3.3];
    turned('keel', gun, FORE, [[0, .8], [2, 1.22], [3.7, 1.16], [5.0, .74]], 12);
    turned('bronze', gun, FORE, [[4.8, .78], [5.08, .78], [5.32, .54]], 12);
    turned('alloy', gun, FORE, [[5.27, .52], [8.03, .52], [8.3, .45]], 12);
    turned('recess', gun, FORE, [[8.3, .45], [8.3, .3], [8.04, .26], [8.04, 0]], 12);
  }
}

function addTurrets({turned}) {
  for (let i = 0; i < maximusTurrets.length; i++) {
    const [z, seatY, radius] = maximusTurrets[i];
    const foot = [0, seatY - 3.65, z], direction = i === 0 ? AFT : FORE;
    turned('shoulder', foot, UP, [[0, 2.83], [.79, 2.89], [2.03, 1.49]], 12);
    turned('bronze', foot, UP, [[2.03, 1.49], [2.25, 1.79], [2.49, 2.18]], 16);
    turned('recess', foot, UP, [[2.49, 2.18], [2.64, 2.25]], 16);
    turned('gold', foot, UP, [[2.64, 2.25], [2.91, 2.37], [3.95, 2.24], [4.54, 1.94], [5.10, 1.54], [5.45, .68], [5.45, 0]], 16);
    for (const s of SIDES) {
      const gun = [s * .54, seatY - .44, z + direction[2] * radius];
      turned('bronze', gun, direction, [[0, .5], [.64, .46], [.78, .32]], 10);
      turned('alloy', gun, direction, [[.76, .32], [2.1, .3]], 10);
      turned('recess', gun, direction, [[2.1, .3], [2.1, 0]], 10);
    }
  }
}

function addTail({loft, turned, surface, quad, middle}) {
  const {pod} = maximusHull;
  const driveSockets = [];

  // A louvered service panel spans the short transom between the two drives.
  const grille = [
    [-3.12, -1.9], [3.12, -1.9], [4.25, -1.04], [4.25, .09],
    [3.45, .88], [-3.45, .88], [-4.25, .09], [-4.25, -1.04],
  ];
  const surround = [[-31.45, 1.08], [-31.94, 1.08], [-32.15, .93]].map(([z, scale]) => {
    return grille.map(([x, y]) => [x * scale, y * scale, z]);
  }).reverse();
  loft(surround, ['shoulder', 'bronze', 'shoulder', 'bronze', 'shoulder', 'bronze', 'shoulder', 'bronze'], 'recess');
  for (const y of [-1.36, -.85, -.33, .19]) {
    quad('alloy', [-3.15, y, -32.176], [3.15, y, -32.176], [3.15, y + .075, -32.2], [-3.15, y + .075, -32.2], AFT);
  }

  for (const s of SIDES) {
    const centerX = (pod.chamfer[0] + pod.outer) / 2;
    const centerY = (pod.bottom + pod.top) / 2;
    const podStations = [
      [pod.back + 1.83, centerX, 2.16, centerY - 2.05, centerY + 2.12],
      [pod.back + 2.64, centerX - .1, 2.43, centerY - 2.42, centerY + 2.48],
      [-29.2, centerX - .18, 2.59, centerY - 2.63, centerY + 2.8],
      [-26.2, 10.7, 2.66, centerY - 2.65, centerY + 2.92],
      [-23.5, 10.1, 2.41, centerY - 2.37, centerY + 2.70],
      [-20.1, 9.78, 1.9, centerY - 2.11, centerY + 2.52],
    ];
    const housing = podStations.map(([z, x, w, bottom, top]) => [
      [-.74, bottom], [.64, bottom], [1, mix(bottom, top, .26)], [1, mix(bottom, top, .54)],
      [.76, mix(bottom, top, .88)], [.43, top], [-.61, top], [-.95, mix(bottom, top, .69)],
      [-1, mix(bottom, top, .49)],
    ].map(([u, y]) => [s * x + u * w, y, z]));
    loft(housing, ['keel', 'shoulder', 'recess', 'plum', 'shoulder', 'plum', 'shoulder', 'plum', 'shoulder']);

    const drive = [s * centerX, centerY, pod.back + 1.83];
    turned('shoulder', drive, AFT, [[0, 1.97], [.5, 1.95], [1.36, 1.87]], 18);
    turned('bronze', drive, AFT, [[1.36, 1.87], [1.81, 1.81], [2.02, 1.66], [2.02, 1.46]], 18);
    turned('recess', drive, AFT, [[2.02, 1.46], [1.42, 1.30], [.69, 1.23], [.49, 0]], 18);
    turned('ion', drive, AFT, [[1.58, 1.35], [1.58, 1.25]], 18);
    turned('ion', drive, AFT, [[.76, 1.17], [.76, .79]], 18);
    turned('core', drive, AFT, [[.77, .79], [.79, .59], [.82, 0]], 18);
    for (let i = 0; !middle && i < 12; i++) {
      const end = (angle, r, z) => [drive[0] + r * Math.cos(angle), drive[1] + r * Math.sin(angle), drive[2] - z];
      const a = i * TAU / 12, b = a + .095;
      quad('alloy', end(a, 1.36, 1.78), end(b, 1.36, 1.78), end(b, 1.11, .98), end(a, 1.11, .98), AFT);
    }
    driveSockets.push([drive[0], drive[1], pod.back - .2, 1.4]);

    // Paired dorsal and ventral fins curve forward from the drive shoulders.
    // The brass radiator insets are split by dished seams along the sweep.
    for (const sign of SIDES) {
      const fin = (t, c, face) => {
        const forward = mix(-24.2, -21.7, t) - .85 * Math.sin(Math.PI * t);
        const aft = mix(pod.back + 1.25, -21.93, t ** 1.65);
        const half = mix(1.03, .125, t) * (.76 + .24 * Math.sin(Math.PI * c));
        const x = s * (centerX - .16 + .6 * t) + half * face;
        const y = sign > 0 ? 1.13 + 8.04 * t : -1.91 - 10.3 * t;
        return [x, y, mix(forward, aft, c)];
      };
      const plates = [[0, .025, 'bronze']];
      const plateCount = middle ? 3 : 9;
      const plateSpan = middle ? .303 : .101;
      for (let i = 0; i < plateCount; i++) {
        const a = .025 + i * plateSpan, b = .025 + (i + 1) * plateSpan;
        plates.push([a, b - .015, i % 3 === 2 ? 'bronze' : 'gold'], [b - .015, b, 'recess']);
      }
      plates.push([.934, 1, 'bronze']);
      const rowsOf = ([a, b]) => middle ? [a, b] : [a, (a + b) / 2, b];
      const strips = [0, ...plates.flatMap(plate => rowsOf(plate).slice(1))];
      for (const face of SIDES) {
        for (const [finish, chord] of [['shoulder', [0, .125]], ['plum', [.86, .95, 1]]]) {
          surface(finish, strips.map(t => chord.map(c => fin(t, c, face))), [face, 0, 0]);
        }
        for (const plate of plates) {
          const rows = rowsOf(plate).map(t => [.125, .5, .86].map(c => fin(t, c, face)));
          surface(plate[2], rows, [face, 0, 0]);
        }
      }
      for (const [chord, normal] of [[0, FORE], [1, AFT]]) {
        surface('plum', strips.map(t => SIDES.map(face => fin(t, chord, face))), normal);
      }
      surface('shoulder', [[0, 1].map(c => fin(1, c, -1)), [0, 1].map(c => fin(1, c, 1))], [0, sign, 0]);
    }
  }
  return driveSockets;
}

function addManeuverPorts({quad, turned}) {
  const {bow, pod} = maximusHull;
  for (const s of SIDES) {
    for (const [x, y, z] of [[bow.w + .12, .12, 24], [pod.outer + .12, -.66, -30.5]]) {
      // Small louvered fairings under the lateral effect origins.
      const point = (u, v, push) => [s * (x + push - Math.abs(u) * .11), y + v, z + u];
      quad('bronze', point(-1.38, -.39, -.14), point(1.38, -.39, -.14), point(1.21, .4, -.16), point(-1.21, .4, -.16), [s, 0, 0]);
      quad('recess', point(-1.05, -.25, .022), point(1.05, -.25, .022), point(.91, .26, .022), point(-.91, .26, .022), [s, 0, 0]);
      for (const u of [-.60, 0, .60]) {
        quad('alloy', point(u - .038, -.24, .04), point(u + .038, -.24, .04), point(u + .038, .24, .04), point(u - .038, .24, .04), [s, 0, 0]);
      }
    }
    turned('recess', [s * 3.4, .1, bow.front + .06], FORE, [[0, .46], [.04, .44], [.04, .32], [-.21, .27], [-.21, 0]], 12);
  }
}

function buildMaximus(scene, name, middle) {
  const root = new TransformNode(name, scene);
  const batches = createBatches(root, maximusFinishes(scene), middle);
  sculptHull(batches);
  fairWings(batches);
  addTurrets(batches);
  const driveSockets = addTail(batches);
  if (!middle) addManeuverPorts(batches);
  const {bow, pod} = maximusHull;
  const brakeSockets = SIDES.map(s => [s * 3.4, .1, bow.front + .3, 1]);
  const maneuverBanks = SIDES.flatMap(s => [[s * (bow.w + .3), .2, 24, 1], [s * (pod.outer + .3), -.7, -30.5, 1]]);
  batches.build();
  root.metadata = {driveSockets, maneuverBanks, brakeSockets};
  return root;
}

export function createMaximus(scene, name) {
  const root = buildMaximus(scene, name, false);
  // Preserve the plated wings and fins as the ship drops below 23 px at 720p.
  root.metadata.shipLod = {
    midCoverage: .032,
    createMiddle: () => buildMaximus(scene, 'Maximus middle source', true),
  };
  return root;
}
