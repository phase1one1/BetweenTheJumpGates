import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {loft, rod, shell} from './hull-kit.js';
import {sunHawkFinishes} from './sun-hawk-finishes.js';
import {stepped} from './build-queue.js';
import {sunHawkKeel, sunHawkNacelle, sunHawkPod, sunHawkProngs} from '../../packages/sim/sun-hawk.mjs';

// Original procedural Drazi Sun-Hawk. The two owner-supplied model studies
// inform the split beak, elevated bridge, open drive collar and swept wings.
// Positions are in hull metres, +Z bow and +Y dorsal.
const sides = [-1, 1], tau = 2 * Math.PI;
const {x: NX, y: NY, front: NF, back: NB, r: NR} = sunHawkNacelle;
const {x: PX, y: PY, front: PF, back: PB, r: PR} = sunHawkPod;
const lerp = (a, b, t) => a + (b - a) * t;

function hullParts(scene) {
  const groups = new Map(), surfaces = new Map();
  const add = (role, mesh) => {
    if (!groups.has(role)) groups.set(role, []);
    groups.get(role).push(mesh);
  };
  return {
    profile: (role, name, shape, options) => add(role, loft(scene, name, shape, options)),
    strut: (role, name, a, b, r0, r1, n) => add(role, rod(scene, name, a, b, r0, r1, n)),
    surface(role) {
      if (!surfaces.has(role)) surfaces.set(role, shell());
      return surfaces.get(role);
    },
    *finish(root) {
      const materials = sunHawkFinishes(scene);
      for (const [role, surface] of surfaces) add(role, surface.mesh(scene, role));
      for (const [role, meshes] of groups) {
        yield;
        const mesh = meshes.length === 1 ? meshes[0] : Mesh.MergeMeshes(meshes, true, true);
        mesh.name = root.name + ' ' + role;
        mesh.material = materials[role];
        mesh.parent = root;
        mesh.isPickable = true;
      }
    },
  };
}

function sectionAt(profile, z) {
  const upper = profile.findIndex(row => row[0] <= z);
  if (upper === 0) return profile[0];
  if (upper < 0) return profile.at(-1);
  const a = profile[upper - 1], b = profile[upper], t = (z - a[0]) / (b[0] - a[0]);
  return [z, lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3] ?? 0, b[3] ?? 0, t),
    lerp(a[4] ?? 0, b[4] ?? 0, t)];
}

// [Z, start angle, end angle, offset from skin]. The ends of each plate
// narrow independently so they flow around the profile instead of forming rings.
function sweep(paint, role, profile, tracks, steps = 4) {
  const surface = paint.surface(role);
  const position = ([z, lo, hi, lift], t) => {
    const [, w, h, y = 0, x = 0] = sectionAt(profile, z);
    const angle = lerp(lo, hi, t);
    return [x + (w + lift) * Math.sin(angle), y + (h + lift) * Math.cos(angle), z];
  };
  const uv = ([z, lo, hi], t) => [lerp(lo, hi, t) / tau, (50 - z) / 29];
  for (let i = 1; i < tracks.length; i++) {
    const a = tracks[i - 1], b = tracks[i];
    for (let j = 0; j < steps; j++) {
      const s = j / steps, t = (j + 1) / steps, m = lerp(a[1], a[2], (s + t) / 2);
      surface.quad(position(a, s), position(a, t), position(b, t), position(b, s),
        [Math.sin(m), Math.cos(m), 0], [uv(a, s), uv(a, t), uv(b, t), uv(b, s)]);
    }
  }
}

function forebody(paint) {
  const body = [
    [47.68, .77, .65, -.35], [46.98, 1.30, 1.07, -.35], [45.8, 2.03, 1.78, -.39],
    [42.5, 3.18, 2.79, -.42], [39.6, 4.31, 3.70, -.51], [36.1, 5.56, 4.76, -.52],
    [32.4, 6.57, 5.78, -.57], [28.4, 7.28, 6.37, -.64], [23.8, 7.83, 6.71, -.49],
    [19.2, 7.49, 6.35, -.39], [15.8, 7.05, 6.08, -.25], [13.3, 6.61, 5.81, -.10],
  ];
  paint.profile('steel', 'sculpted forward pressure hull', body, {sides: 32, vLength: 29});
  paint.profile('red', 'forged beak barrel', body.slice(0, 6).map(([z, w, h, y]) =>
    [z, w + .139, h + .17, y]), {sides: 32, vLength: 19});
  // Two tapered teeth leave a slot for the nose gun at the old muzzle origin.
  for (const side of sides) {
    paint.profile('crimson', 'split beak tooth', [
      [50, .11, .12, -.20, side * 1.19], [49.62, .45, .15, -.20, side * 1.12],
      [48.82, .42, .20, -.25, side * .91], [47.65, .47, .24, -.22, side * .73],
      [46.25, .61, .30, -.11, side * 1.00], [44.7, .48, .29, .09, side * 1.10],
    ], {sides: 10, phase: .5, vLength: 12});
    const mirrored = tracks => tracks.map(([z, lo, hi, lift]) => [z, side * lo, side * hi, lift]);
    sweep(paint, 'crimson', body, mirrored([
      [47.6, .41, .75, .22], [45.8, .28, .56, .38], [42.5, .22, .44, .52],
      [39.6, .21, .36, .59], [36.1, .19, .34, .64], [32.4, .14, .32, .58],
      [28.4, .16, .22, .23],
    ]), 3);
    sweep(paint, 'red', body, mirrored([
      [47.6, 1.01, 1.31, .26], [45.8, 1.01, 1.38, .30], [42.5, 1.02, 1.26, .45],
      [39.6, .97, 1.17, .52], [36.1, .94, 1.11, .53], [32.4, .91, 1.10, .43],
      [28.4, .96, 1.01, .14],
    ]), 3);
    sweep(paint, 'dark', body, mirrored([
      [36.1, 1.23, 1.77, .16], [32.4, 1.06, 2.11, .28], [28.4, .93, 2.23, .37],
      [23.8, .91, 2.28, .46], [19.2, .99, 2.23, .39], [15.8, 1.19, 2.08, .19],
      [13.3, 1.42, 1.82, .13],
    ]), 7);
    sweep(paint, 'plate', body, mirrored([
      [36.1, 1.31, 1.69, .25], [32.4, 1.12, 2.03, .42], [28.4, .99, 2.12, .59],
      [23.8, .98, 2.17, .70], [19.2, 1.06, 2.17, .56], [15.8, 1.28, 2.00, .28],
      [13.3, 1.48, 1.76, .18],
    ]), 7);
    sweep(paint, 'steel', body, mirrored([
      [36.1, 2.43, 2.79, .15], [32.4, 2.35, 2.91, .31], [28.4, 2.21, 2.94, .45],
      [23.8, 2.24, 2.95, .48], [19.2, 2.32, 2.99, .31], [15.8, 2.57, 2.87, .18],
    ]), 5);
  }
  paint.profile('dark', 'nose gun inset', [[49.40, .25, .21, -.39], [47.52, .57, .40, -.39]],
    {sides: 8});
}

function bridge(paint) {
  const command = [
    [37.1, .53, .25, 4.13], [36.05, 1.48, .85, 4.86], [34.12, 2.62, 1.67, 5.76],
    [31.12, 3.39, 2.05, 6.75], [27.1, 3.52, 2.03, 7.38],
    [22.1, 3.15, 1.39, 7.24], [18.4, 2.26, .87, 6.73], [16.4, .83, .21, 6.36],
  ];
  paint.profile('plate', 'raised command carapace', command, {sides: 24, vLength: 13});
  sweep(paint, 'canopy', command, [
    [36.0, -.64, .64, .11], [34.12, -1.09, 1.09, .105],
    [31.12, -.98, .98, .10], [29.72, -.67, .67, .113],
  ], 12);
  for (const side of sides) {
    const bank = (a, b) => [side * a, side * b];
    sweep(paint, 'cyan', command, [
      [35.28, ...bank(.065, .73), .194], [34.12, ...bank(.055, .88), .205],
      [33.22, ...bank(.13, .76), .184],
    ], 5);
    sweep(paint, 'cyan', command, [
      [33.75, ...bank(.92, 1.01), .172], [32.21, ...bank(.86, 1.035), .185],
      [31.55, ...bank(.93, 1.04), .165],
    ], 2);
    sweep(paint, 'dark', command, [
      [30.75, ...bank(.97, 1.35), .177], [27.1, ...bank(.96, 1.32), .266],
      [23.4, ...bank(1.05, 1.27), .172],
    ], 3);
  }
  sweep(paint, 'dark', command, [
    [27.7, -.29, .29, .112], [24.6, -.53, .53, .16], [20.8, -.26, .26, .145],
  ], 5);
}

function furnace(paint, x, y, z, width, height, direction) {
  const n = 12, surface = paint.surface('ember'), rim = paint.surface('dark');
  const at = (a, radius, depth) =>
    [x + Math.sin(a) * width * radius, y + Math.cos(a) * height * radius, z + depth * direction];
  const face = [0, 0, direction];
  for (let i = 0; i < n; i++) {
    const a = i / n * tau, b = (i + 1) / n * tau, m = (a + b) * .5;
    rim.quad(at(a, 1.20, -.41), at(b, 1.20, -.41), at(b, 1.15, .05), at(a, 1.15, .05),
      [Math.sin(m), Math.cos(m), 0]);
    rim.quad(at(a, 1.15, .05), at(b, 1.15, .05), at(b, .83, -.26), at(a, .83, -.26), face);
    surface.tri([x, y, z - .27 * direction], at(a, .86, -.27), at(b, .86, -.27), face,
      [.5, .5], [.5 + .48 * Math.sin(a), .5 + .48 * Math.cos(a)], [.5 + .48 * Math.sin(b), .5 + .48 * Math.cos(b)]);
  }
}

function collarRib(paint, rim, angle) {
  const sections = [
    [3.45, -.10, .052, -.064], [1.60, -.094, .065, .086], [0, -.045, .115, .163],
    [-1.42, .028, .189, .170], [-3.64, .088, .233, -.058],
  ];
  const at = (row, t, depth) => {
    const [z, lo, hi, height] = row, [, w, h] = sectionAt(rim, z);
    const a = angle + lerp(lo, hi, t);
    return [(w + height + depth) * Math.sin(a), (h + height + depth) * Math.cos(a), z];
  };
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    const out = [Math.sin(angle), Math.cos(angle), 0];
    const uv = [[0, a[0] / 11], [.5, a[0] / 11], [.5, b[0] / 11], [0, b[0] / 11]];
    paint.surface('crimson').quad(at(a, 0, -.12), at(a, .39, 0), at(b, .39, 0), at(b, 0, -.12), out, uv);
    paint.surface('red').quad(at(a, .39, 0), at(a, 1, -.12), at(b, 1, -.12), at(b, .39, 0), out, uv);
    const across = [Math.cos(angle), -Math.sin(angle), 0];
    paint.surface('red').quad(at(a, 1, -.12), at(a, 1, -.47), at(b, 1, -.47), at(b, 1, -.12), across);
    paint.surface('red').quad(at(a, 0, -.12), at(a, 0, -.47), at(b, 0, -.47), at(b, 0, -.12),
      [-across[0], -across[1], 0]);
  }
}

function aftReactor(paint, aft) {
  const from = -25.35, to = -45.18;
  const stations = [[from, -.018, .188], [-27.6, .011, .155], [-30.1, .047, .126],
    [-34.8, .095, .169], [-38.5, .141, .163], [-41.9, .166, .192], [to, .182, .214]];
  // Lower the core into the cage so the curved strakes have visible depth.
  const profile = [[-24.55, 6.71, 6.03, -.13], [-27.6, 6.55, 5.93, -.09],
    [-30.1, 6.92, 6.22, -.04], [-34.8, 6.85, 6.24, 0], [-38.5, 6.43, 5.85, 0],
    [-41.9, 5.11, 4.53, 0], [-44.45, 3.53, 3.11, 0], [-45.99, 1.98, 1.93, 0]];
  paint.profile('reactor', 'recessed reactor core', profile, {sides: 36, vLength: 21.44});

  const ribs = 8;
  for (let rib = 0; rib < ribs; rib++) {
    const axis = rib * tau / ribs;
    const track = (row, t, lift) => {
      const [z, curve, width] = row, [, w, h, y] = sectionAt(aft, z);
      const angle = axis + curve + t * width;
      return [(w + lift) * Math.sin(angle), y + (h + lift) * Math.cos(angle), z];
    };
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1], b = stations[i], angle = axis + (a[1] + b[1]) * .5;
      const out = [Math.sin(angle), Math.cos(angle), 0], side = [Math.cos(angle), -Math.sin(angle), 0];
      const uv = [[0, a[0] / 14], [.63, a[0] / 14], [.63, b[0] / 14], [0, b[0] / 14]];
      paint.surface('steel').quad(track(a, -1, -.04), track(a, -.45, .24),
        track(b, -.45, .24), track(b, -1, -.04), out, uv);
      paint.surface('plate').quad(track(a, -.45, .24), track(a, .46, .27),
        track(b, .46, .27), track(b, -.45, .24), out, uv);
      paint.surface('steel').quad(track(a, .46, .27), track(a, 1, -.11),
        track(b, 1, -.11), track(b, .46, .27), out, uv);
      paint.surface('dark').quad(track(a, 1, -.11), track(a, .74, -1.02),
        track(b, .74, -1.02), track(b, 1, -.11), side, uv);
      paint.surface('dark').quad(track(a, -1, -.04), track(a, -.73, -1.02),
        track(b, -.73, -1.02), track(b, -1, -.04), [-side[0], -side[1], 0], uv);
    }
  }
  paint.profile('dark', 'aft retainer', [
    [-44.65, 4.04, 3.55], [-45.0, 3.83, 3.39], [-45.64, 2.93, 2.68], [-46.09, 2.10, 2.01],
  ], {sides: 24, vLength: 14});
}

function aftAssembly(paint) {
  const waist = [
    [17.1, 7.19, 6.22, -.23], [15.5, 7.14, 6.15, -.18], [13.7, 6.88, 5.93, -.10],
    [10.9, 6.59, 5.73, -.03], [8.2, 6.41, 5.70, 0], [6.7, 6.54, 5.84, 0],
  ];
  paint.profile('bronze', 'heat-stained midship band', waist, {sides: 32, vLength: 21});
  const band = 16;
  for (let i = 0; i < band; i++) {
    const a = i * tau / band;
    sweep(paint, 'red', waist, [[15.9, a - .09, a + .082, .138],
      [13.7, a - .118, a + .071, .173], [10.9, a - .098, a + .091, .195], [8.55, a - .065, a + .059, .141]], 2);
    sweep(paint, 'dark', waist, [[13.9, a - .083, a + .067, .202],
      [12.6, a - .09, a + .080, .220]], 2);
  }
  paint.profile('plate', 'forward transition ferrule', [
    [8.7, 6.50, 5.81], [7.88, 6.72, 6.02], [5.35, 7.06, 6.55], [3.98, 7.14, 6.67],
  ], {sides: 30, vLength: 17});
  paint.profile('dark', 'recessed collar conduit', [
    [4.7, 5.99, 5.87], [2.45, 5.52, 5.29], [-1.7, 5.67, 5.22], [-4.6, 6.51, 6.30],
  ], {sides: 26, vLength: 13});
  const rim = [
    [4.55, 7.11, 6.69], [3.41, 7.64, 7.22], [2.80, 7.43, 7.03],
    [1.60, 7.49, 7.10], [0, 7.85, 7.37], [-1.42, 8.12, 7.56],
    [-2.74, 8.36, 7.86], [-3.76, 8.47, 7.99], [-4.19, 8.18, 7.86],
  ];
  paint.profile('red', 'leading red collar ring', rim.slice(0, 3), {sides: 30, vLength: 16});
  paint.profile('red', 'trailing red collar ring', rim.slice(-3), {sides: 30, vLength: 16});
  // The gaps between the ribs expose the smaller conduit behind them.
  for (let i = 0; i < 17; i++) {
    collarRib(paint, rim, i * tau / 17);
  }
  const aft = [
    [-3.79, 8.28, 7.85, 0], [-5.85, 8.96, 8.43, -.08], [-9.30, 9.72, 8.93, -.16],
    [-14.15, 9.83, 8.87, -.24], [-19.8, 9.19, 8.34, -.23], [-24.4, 8.57, 7.73, -.15],
    [-26.9, 8.18, 7.47, -.11], [-30.1, 8.33, 7.61, -.04], [-34.8, 8.11, 7.32, 0],
    [-38.5, 7.32, 6.73, 0], [-41.9, 5.91, 5.32, 0], [-44.45, 4.14, 3.60, 0],
    [-45.99, 2.19, 2.16, 0],
  ];
  paint.profile('steel', 'enclosed forward reactor shoulder', aft.slice(0, 6), {sides: 36, vLength: 26});
  const belt = (z, lift) => {
    const [, x, y, cy] = sectionAt(aft, z);
    return [z, x + lift, y + lift, cy];
  };
  paint.profile('dark', 'structural cage root', [belt(-23.97, .13), belt(-24.74, .27),
    belt(-25.57, .25), belt(-26.37, .06)], {sides: 36, vLength: 14});
  for (const side of sides) {
    const lane = (a, b) => [side * a, side * b];
    sweep(paint, 'plate', aft, [
      [-4.0, ...lane(.17, .84), .06], [-5.85, ...lane(.12, .92), .39], [-9.3, ...lane(.14, .88), .48],
      [-14.15, ...lane(.19, .93), .52], [-19.8, ...lane(.18, .98), .47],
      [-24.2, ...lane(.28, .92), .25], [-24.5, ...lane(.34, .85), .14],
    ], 7);
  }
  aftReactor(paint, aft);
  furnace(paint, 0, 0, -46.55, 1.69, 1.59, -1);
}

// Chordwise bevels follow each swept section. The dark lower plate and the
// forged upper plate meet inside the drive housing at the gull break.
function wing(paint, side, stations) {
  const profile = [[0, -.055], [.072, .52], [.22, .89], [.48, 1], [.78, .47], [.96, .11],
    [1, -.06], [.77, -.43], [.37, -.73], [.10, -.54]];
  const at = ([x, y, front, rear, height], [f, h]) => [side * x, y + h * height, lerp(front, rear, f)];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    for (let j = 0; j < profile.length; j++) {
      const p = profile[j], q = profile[(j + 1) % profile.length];
      const normal = [0, j < 6 ? 1 : -1, j === 0 || j === 9 ? 1 : 0];
      const material = j === 0 || j >= 7 ? 'dark' : j === 1 || j === 5 ? 'steel' : 'plate';
      const uv = [[a[0] / 20, p[0] * .94], [b[0] / 20, p[0] * .94],
        [b[0] / 20, q[0] * .94], [a[0] / 20, q[0] * .94]];
      paint.surface(material).quad(at(a, p), at(b, p), at(b, q), at(a, q), normal, uv);
    }
  }
  const last = stations.at(-1);
  paint.surface('dark').faces([profile.map(p => at(last, p))],
    [side * (last[0] - 1), last[1], (last[2] + last[3]) / 2]);
}

function sweptWings(paint) {
  for (const side of sides) {
    wing(paint, side, [
      [5.55, -.56, 23.6, -3.5, 2.15], [8.7, .47, 22.5, -2.43, 2.16],
      [12.20, 1.71, 25.5, .78, 1.87], [14.20, 2.56, 27.55, 12.91, 1.62],
      [16.0, 3.01, 29.3, 13.20, 1.51], [20.65, 2.89, 30.1, 13.42, 1.43],
      [24.4, 2.12, 30.93, 15.33, 1.33],
      [29.2, 1.1, 32.24, 19.49, 1.18],
    ]);
    wing(paint, side, [
      [30.55, 1.1, 32.3, 15.42, 1.42], [33.30, -.26, 28.1, 14.2, 1.02],
      [36.53, -2.41, 21.3, 12.38, .56], [39, -4.30, 12.49, 11.08, .12],
    ]);
  }
}

function wingDrives(paint) {
  for (const side of sides) {
    const x = side * PX;
    const pod = (z, w, h, y = 0, dx = 0) => [z, PR * w, PR * h, PY + y, x + side * dx];
    const drive = [pod(PF + .48, .89, .76), pod(PF - .47, 1.02, .90), pod(PF - 2.66, 1.10, 1),
      pod(PF - 7.1, 1.17, 1.03), pod(PB + 7.58, 1.15, .94), pod(PB + 3.97, 1.05, .87),
      pod(PB + 1.5, .83, .72), pod(PB + .14, .68, .62)];
    paint.profile('steel', 'integrated shoulder engine', drive, {sides: 26, vLength: 20});
    sweep(paint, 'dark', drive, [
      [PF -.25, -.48, .48, .15], [PF - 2.66, -.58, .58, .20], [PF - 7.10, -.63, .63, .23],
      [PB + 7.58, -.60, .60, .25], [PB + 3.97, -.57, .57, .23], [PB + 1.52, -.40, .40, .15],
    ], 6);
    sweep(paint, 'crimson', drive, [
      [PF - 1.10, -.32, .32, .225], [PF - 2.66, -.48, .48, .27], [PF - 7.10, -.51, .51, .31],
      [PB + 7.58, -.50, .50, .33], [PB + 3.97, -.45, .45, .29], [PB + 2.0, -.24, .24, .23],
    ], 6);
    for (const sign of sides) {
      sweep(paint, 'plate', drive, [
        [PF - 1.55, sign * .84, sign * 1.34, .13], [PF - 2.66, sign * .76, sign * 1.49, .44],
        [PF - 7.1, sign * .72, sign * 1.47, .42], [PB + 7.58, sign * .77, sign * 1.53, .43],
        [PB + 3.97, sign * .88, sign * 1.44, .36], [PB + 2.15, sign * 1.04, sign * 1.28, .14],
      ], 5);
      for (const z of [PF - 6, PF - 10.4, PB + 8.75, PB + 5.05]) {
        sweep(paint, 'dark', drive, [[z, sign * .60, sign * .82, .420], [z -.62, sign * .60, sign * .84, .441]], 2);
      }
      furnace(paint, x + sign * .95, PY, PF + .92, .78, .98, 1);
      furnace(paint, x + sign * .63, PY, PB - 1.04, .58, .65, -1);
    }
  }
}

function artillery(paint) {
  for (const side of sides) {
    const x = side * NX;
    const gun = (z, w, h, y = 0, dx = 0) => [z, NR * w, NR * h, NY + y, x + side * dx];
    const casework = [gun(NF + .40, .74, .78), gun(NF -.49, 1.07, .90), gun(NF - 3.17, 1.11, 1.01),
      gun(NF - 6.7, 1.09, 1.12), gun(NB + 7.57, 1.07, 1.07), gun(NB + 4.12, .94, .87),
      gun(NB + 1.05, .80, .70)];
    paint.profile('dark', 'gun nacelle pressure casing', casework, {sides: 24, vLength: 18});
    sweep(paint, 'plate', casework, [
      [NF - 1.53, -.36, .36, .12], [NF - 3.17, -.72, .72, .29], [NF - 6.70, -.88, .88, .54],
      [NB + 7.57, -.81, .81, .52], [NB + 6.11, -.76, .76, .36], [NB + 4.42, -.48, .48, .16],
    ], 8);
    paint.profile('steel', 'rear nacelle throat', [
      gun(NB + 3.9, .92, .90), gun(NB + 2.64, .83, .76), gun(NB + .45, .72, .67),
      gun(NB - 1.23, .61, .61), gun(NB - 2.1, .53, .49),
    ], {sides: 20, vLength: 14});
    sweep(paint, 'steel', casework, [
      [NF - 1.15, 1.00, 2.27, .18], [NF - 3.17, .95, 2.36, .44],
      [NF - 6.70, .90, 2.41, .66], [NB + 7.57, 1.01, 2.32, .57],
      [NB + 4.12, 1.21, 2.20, .36], [NB + 2.2, 1.39, 1.99, .14],
    ].map(([z, lo, hi, lift]) => [z, side * lo, side * hi, lift]), 7);
    for (const j of sides) {
      const cx = x + j * 1.03;
      paint.profile('dark', 'raised dorsal cooler', [
        [NF - 6.12, .30, .20, NY + 2.90, cx], [NF - 7.55, .43, .36, NY + 3.04, cx],
        [NB + 7.95, .41, .35, NY + 3.03, cx], [NB + 6.67, .29, .18, NY + 2.94, cx],
      ], {sides: 8, phase: .5, vLength: 11});
    }
    furnace(paint, x, NY, NB - 2.56, .89, .89, -1);
  }
  for (const {base, tip} of sunHawkProngs) {
    const at = t => base.map((v, i) => lerp(v, tip[i], t));
    paint.strut('steel', 'cannon cradle', at(-.25), at(.24), 1.04, .87, 9);
    paint.strut('dark', 'cannon receiver', at(.13), at(.47), .86, .70, 9);
    paint.strut('plate', 'forward cannon sleeve', at(.31), at(.62), .63, .57, 8);
    paint.strut('dark', 'plasma barrel', at(.54), at(.95), .47, .36, 8);
    paint.strut('steel', 'plasma muzzle collar', at(.88), tip, .51, .42, 8);
  }
}

function keel(paint) {
  const {top, foot, pod, podLength, podR} = sunHawkKeel;
  const front = pod[2] + podLength / 2, rear = pod[2] - podLength / 2, y = pod[1];
  const strut = [
    [[1.37, top[1] + .77, top[2] + 3.75], [1.14, top[1] + .72, top[2] - 6.62],
      [.74, foot[1], foot[2] - 5.15], [.88, foot[1] - .51, foot[2] + 4.3]],
    [[-1.37, top[1] + .77, top[2] + 3.75], [-1.14, top[1] + .72, top[2] - 6.62],
      [-.74, foot[1], foot[2] - 5.15], [-.88, foot[1] - .51, foot[2] + 4.3]],
  ];
  const [a, b] = strut;
  paint.surface('steel').faces([...strut, [a[0], b[0], b[3], a[3]], [a[1], b[1], b[2], a[2]],
    [a[0], a[1], b[1], b[0]], [a[3], a[2], b[2], b[3]]], [0, -10, 14]);
  const casing = [[front + .05, 1.96, 1.40, y], [front - 1.27, 2.57, 2.24, y],
    [front - 4.4, 3.06, 3.07, y], [rear + 4.9, 3.02, podR, y],
    [rear + 1.9, 2.59, 2.48, y], [rear, 1.34, 1.43, y]];
  paint.profile('dark', 'underslung power pod', casing, {sides: 22, vLength: 19});
  sweep(paint, 'steel', casing, [[front - 1.04, -.92, .92, .14], [front - 4.4, -1.00, 1.00, .26],
    [rear + 4.9, -1.11, 1.11, .29], [rear + 1.9, -.77, .77, .17]], 8);
  sweep(paint, 'red', casing, [[front - 3.32, -.39, .39, .216], [front - 4.4, -.49, .49, .33],
    [rear + 4.9, -.41, .41, .37], [rear + 2.93, -.28, .28, .28]], 5);
  furnace(paint, -.72, y, front + .50, .63, .76, 1);
  furnace(paint, .72, y, front + .50, .63, .76, 1);
  for (const side of sides) {
    const x = side * 7.4;
    paint.profile('dark', 'recessed launcher bed', [
      [22.70, .89, .70, -3.2, x], [21.21, 1.14, .98, -3.2, x],
      [16.17, 1.20, 1.12, -3.2, x], [14.61, .48, .55, -3.2, x],
    ], {sides: 8, vLength: 12});
  }
}

export const createSunHawk = stepped(function* (scene, name = 'Sun-Hawk') {
  const root = new TransformNode(name, scene), paint = hullParts(scene);
  for (const part of [forebody, bridge, aftAssembly, sweptWings, wingDrives, artillery, keel]) {
    part(paint);
    yield;
  }
  yield* paint.finish(root);
  root.metadata = {
    driveSockets: [[0, 0, -46.6, 2.6], ...sides.flatMap(s => [[s * NX, NY, NB - 2.6, 2], [s * PX, PY, PB - 1.1, 1.6]])],
    brakeSockets: [[-4, 1, 44, 1], [4, 1, 44, 1]],
    maneuverBanks: [[-7.8, 0, 17, 1.4], [7.8, 0, 17, 1.4], [-10.4, 0, -14, 1.4], [10.4, 0, -14, 1.4]],
  };
  return root;
});
