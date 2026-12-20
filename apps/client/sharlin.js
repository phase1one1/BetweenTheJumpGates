import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {sharlinCrest, sharlinVentral} from '../../packages/sim/sharlin-layout.mjs';

const finishes = new WeakMap();
const sides = [-1, 1];

function sharlinFinishes(scene) {
  if (finishes.has(scene)) return finishes.get(scene);
  const ceramic = new StandardMaterial('Sharlin banded ceramic', scene);
  const shadow = new StandardMaterial('Sharlin indigo recess', scene);
  const ports = new StandardMaterial('Sharlin port lights', scene);
  const textureSize = 256;
  const texture = new DynamicTexture('Sharlin ceramic pattern', textureSize, scene, true);
  const context = texture.getContext();
  const pixels = context.createImageData(textureSize, textureSize);
  for (let y = 0; y < textureSize; y++) {
    for (let x = 0; x < textureSize; x++) {
      const u = x / textureSize * Math.PI * 2;
      const v = y / textureSize * Math.PI * 2;
      const sweep = v * 3 + .67 * Math.sin(u) + .31 * Math.sin(2 * u + v)
        + .22 * Math.sin(4 * u - 2 * v) + .23 * Math.cos(v * 2);
      const stripe = (.5 + .5 * Math.sin(sweep)) ** 3;
      const grain = 2.5 * Math.sin(17 * u + 11 * v) + 1.5 * Math.sin(29 * u - 21 * v);
      const shade = 8 * Math.cos(u * 2 - v) + grain;
      const index = (y * textureSize + x) * 4;
      pixels.data.set([94 + shade - 29 * stripe, 117 + shade - 48 * stripe,
        161 + shade - 23 * stripe, 255], index);
    }
  }
  context.putImageData(pixels, 0, 0);
  texture.update(false);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  ceramic.diffuseTexture = texture;
  ceramic.specularColor = Color3.FromHexString('#293047');
  ceramic.specularPower = 34;
  ceramic.backFaceCulling = false;
  shadow.diffuseColor = Color3.FromHexString('#323152');
  shadow.specularColor = Color3.FromHexString('#202435');
  ports.diffuseColor = Color3.FromHexString('#98abc8');
  ports.emissiveColor = Color3.FromHexString('#59667c');
  const result = {ceramic, shadow, ports};
  finishes.set(scene, result);
  return result;
}

// Half-ships share the same longitudinal stations. Each row is z, then half-width
// and height at the upper, middle and lower armored lips. +Z is the gun face.
const mantle = [
  [-19, 18, 22, 24, 6, 17, -22],
  [-17, 30, 22, 35, 6, 26, -23],
  [-12, 34, 22, 41, 6, 29, -24],
  [0, 34, 22, 42, 6, 29, -24],
  [15, 32, 20, 39, 5, 28, -23],
  [28, 27, 16, 33, 3, 25, -22],
  [41, 20, 10, 25, 0, 21, -21],
  [52, 13, 4, 17, -4, 16, -19],
  [60, 8, -1, 12, -7, 12, -16],
  [64, 6, -4, 9, -9, 9, -14],
];

function slope(before, after) {
  return before * after > 0 ? 2 * before * after / (before + after) : 0;
}

// Interpolate the hand-authored sections while retaining extrema at the lobes.
function sample(profile, distance) {
  const right = profile.findIndex(row => row[0] >= distance);
  if (right < 0) return profile.at(-1);
  if (right === 0) return profile[0];
  const a = profile[right - 1], b = profile[right];
  const previous = profile[right - 2] ?? a, next = profile[right + 1] ?? b;
  const span = b[0] - a[0];
  const t = (distance - a[0]) / span;
  return a.map((value, i) => {
    if (i === 0) return distance;
    const secant = (b[i] - value) / span;
    const start = previous === a ? secant : slope((value - previous[i]) / (a[0] - previous[0]), secant);
    const end = next === b ? secant : slope(secant, (next[i] - b[i]) / (next[0] - b[0]));
    return (1 - t) ** 2 * ((1 + 2 * t) * value + span * t * start)
      + t ** 2 * ((3 - 2 * t) * b[i] + span * (t - 1) * end);
  });
}

function rounded(profile) {
  return profile.flatMap((row, i) => i === 0 ? [row]
    : [sample(profile, (profile[i - 1][0] + row[0]) / 2), row]);
}

// Round the lip shoulders so they retain a thick, convex edge at the flank.
function softenLip(mesh, sections, faces) {
  const positions = mesh.getVerticesData('position');
  for (const [i, [, width, height, center]] of sections.entries()) {
    for (let k = 0; k <= faces; k++) {
      const j = (i * (faces + 1) + k) * 3;
      const x = positions[j] / width, y = (positions[j + 1] - center) / height;
      positions[j] = width * Math.sign(x) * Math.abs(x) ** .55;
      positions[j + 1] = center + height * Math.sign(y) * Math.abs(y) ** .65;
    }
  }
  const normals = [];
  VertexData.ComputeNormals(positions, mesh.getIndices(), normals);
  mesh.setVerticesData('position', positions);
  mesh.setVerticesData('normal', normals);
}

function sculptMantle(paint) {
  paint('caudal leaf and axial keel', rounded([
    [-86, .25, .25, 0], [-77, 2, 1.5, 0], [-65, 4.8, 4.5, 0],
    [-51, 8.5, 11, -.8], [-37, 12.5, 20, -.8], [-26, 14.5, 24, -.8],
    [-15, 14.3, 23, -.8], [0, 14, 21, -.9], [37, 13, 15, -3],
    [57, 9, 9.5, -5], [63, 6.3, 5.3, -6], [66, 1.65, 1.6, -4],
  ]), 'ceramic', 'z', 1, 18);

  const lips = rounded(mantle);
  for (const [tier, label, height] of [[1, 'upper', 5.8], [3, 'middle', 6.7], [5, 'lower', 5.5]]) {
    const armor = lips.map((row, i) => [row[0], row[tier], height * (i === 0 ? .48 : 1) * (1 - .57 * i / (lips.length - 1)), row[tier + 1]]);
    const faces = 20;
    const mesh = paint(label + ' scalloped armor lip', armor, 'ceramic', 'z', 1, faces);
    softenLip(mesh, armor, faces);
  }
  paint('shadowed gill chamber', lips.map(([z, , upper, width, , lowerWidth, lower]) =>
    [z, width * .53, (upper - lower) * .47, (upper + lower) / 2, 0]), 'shadow', 'z', 1, 16);

  // Each rib connects two lips and curls into the chamber. The deep lower
  // recess carries the heavier ribs and wider spaces of the two flank rows.
  for (const side of sides) {
    for (let i = 0; i < 13; i++) {
      const z = -15 + i * 5.9;
      const [, topWidth, top, midWidth, mid, lowerWidth, lower] = sample(mantle, z);
      const thickness = 1.16 - i * .022;
      for (const [y0, y1, w0, w1, inset] of [
        [lower, mid, lowerWidth * .9, midWidth * .82, .84],
        [mid, top, midWidth * .91, topWidth * .88, .87],
      ]) {
        const waist = (w0 + w1) * .5 * inset;
        paint('scalloped transverse gill', [
          [y0, thickness, 2, side * w0, z - .65],
          [y0 + (y1 - y0) * .28, thickness * .78, 1.55, side * (w0 + waist) / 2, z + .45],
          [y0 + (y1 - y0) * .6, thickness * .74, 1.45, side * waist, z + .72],
          [y1, thickness, 2, side * w1, z - .65],
        ], 'ceramic', 'y', 1, 6);
      }
    }
    // The aft cheeks curl around the opening by the tail root.
    paint('caudal arch', rounded([
      [-23, 6, 3.6, side * 20, -14], [-18, 7.5, 4.5, side * 24, -22],
      [-10, 6, 4, side * 27, -28], [-2, 5, 3.8, side * 28, -28],
      [6, 7, 4.5, side * 27, -22], [11, 6, 3.8, side * 25, -15],
    ]), 'ceramic', 'y', 1, 12);
  }
}

function sculptFin(paint, profile, sign, side) {
  const blade = rounded(profile).map(([y, aft, fore, thickness, x = 0]) =>
    [y, (fore - aft) / 2, thickness, x * side, (fore + aft) / 2]);
  paint(sign > 0 ? 'dorsal crescent' : 'canted ventral crescent', blade, 'ceramic', 'y', sign, 16);

  // Vent apertures follow the thick aft shoulder. These small louvres contrast
  // with the large ceramic stripes and break up the fin at close range.
  for (const face of (sign > 0 ? sides : [side])) {
    for (let i = 0; i < 8; i++) {
      const y = 29 + i * 4.15;
      const [, aft, fore, thickness, x = 0] = sample(profile, y);
      const z = aft + (fore - aft) * .215;
      const jacket = side * x + face * thickness * .817;
      const depth = (fore - aft) * .066;
      paint('fin vent recess', [[y - 1.15, depth, .2, jacket, z - .35],
        [y + 1.15, depth, .17, jacket, z + .35]], 'shadow', 'y', sign, 6);
    }
    for (let row = 0; row < 4; row++) {
      const y = 30 + row * 2.45;
      const [, aft, fore, thickness, x = 0] = sample(profile, y);
      const chord = fore - aft;
      for (let col = 0; col < 4 - row; col++) {
        const position = .44 + col * .071 + row * .018;
        const z = aft + chord * position;
        const hull = Math.sqrt(1 - (2 * position - 1) ** 2) * thickness;
        const wall = side * x + face * (hull + .13);
        paint('fin observation port', [[y - .24, .75, .12, wall, z],
          [y + .24, .69, .12, wall, z]], 'ports', 'y', sign, 4);
      }
    }
  }
}

export function buildSharlin(scene, {skin, drive, portBanks}) {
  const materials = sharlinFinishes(scene);
  function paint(label, sections, finish, axis, side, faces) {
    const mesh = skin(label, sections, 'armor', axis, side, faces);
    mesh.material = materials[finish];
    return mesh;
  }
  sculptMantle(paint);
  sculptFin(paint, sharlinCrest, 1, 0);

  for (const side of sides) {
    sculptFin(paint, sharlinVentral, -1, side);
    for (const level of sides) {
      const x = side * 5.3, y = level * 10;
      paint('neutron emitter fairing', [[52, 2.3, 2.1, y - 1.9, x * 1.05],
        [58, 2.6, 2.5, y - .7, x], [65, 2.15, 2, y, x], [71, 1.42, 1.24, y, x]],
      'ceramic', 'z', 1, 12);
      paint('recessed neutron emitter', [[69.5, 1.3, 1.14, y, x], [73, 1.14, 1, y, x],
        [74, .82, .77, y, x]], 'shadow', 'z', 1, 12);
    }
    paint('bow array lance', [[62, .95, .82, 0, side * 4.2], [74, .64, .57, -.45, side * 4],
      [83.5, .48, .42, -.85, side * 3.8], [86, .16, .15, -.85, side * 3.8]], 'shadow', 'z', 1, 10);
    paint('caudal drive fairing', [[-51.7, 2.25, 2.05, -6, side * 8], [-49, 2.3, 2.45, -5.7, side * 7.8],
      [-44, 1.4, 1.6, -5.3, side * 7.5], [-41, .35, .5, -5.1, side * 7.2]], 'ceramic', 'z', 1, 12);
    drive(side * 8, -6, -52, 2);
  }
  paint('heavy neutron opening', [[61, 2.1, 1.5, -2.67], [66.67, 1.12, 1.05, -2.67]],
    'shadow', 'z', 1, 12);
  paint('axial neutron emitter', [[64, 2.6, 1.9], [71, 1.5, 1.26], [73, .94, .83]],
    'shadow', 'z', 1, 12);
  portBanks(24, 0, 12);
}

export function sharlinDischargePaths() {
  const heights = [87, 73, 57, 43, 30, 21];
  const surfaces = [[sharlinCrest, 1, -1, 0], [sharlinCrest, 1, 1, 0],
    [sharlinVentral, -1, -1, -1], [sharlinVentral, -1, 1, 1]];
  return surfaces.map(([profile, sign, face, side]) => heights.map(height => {
    const [y, aft, fore, thickness, x = 0] = sample(profile, height);
    return [side * x + face * thickness, sign * y, (aft + fore) / 2];
  }));
}
