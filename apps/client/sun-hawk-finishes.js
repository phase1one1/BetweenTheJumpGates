import {canvasTexture} from './hull-canvas.js';
import {material} from './hull-kit.js';

const finishes = new WeakMap();
const tau = Math.PI * 2;

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// The same alloy has staggered seams, slight variation in paint thickness,
// and finer abrasion. Most of the major overlaps have real bevels in the hull.
function* paintAlloy(ctx, w, h, marked = false) {
  const random = seeded(marked ? 77 : 28), image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 64 === 0) yield;
    for (let x = 0; x < w; x++) {
      const u = x / w * tau, v = y / h * tau;
      const cloud = 11 * Math.sin(3 * u + .73 * Math.sin(2 * v)) * Math.cos(2 * v + u)
        + 5 * Math.sin(5 * v - 7 * u) * Math.sin(8 * v + 3 * u);
      const brush = 2.2 * Math.cos(63 * u + .45 * Math.cos(4 * v));
      const shade = 190 + cloud + brush + 13 * (random() - .5);
      image.data.set([shade, shade + 1, shade + 4, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  const seam = (x0, y0, x1, y1) => {
    const stroke = (style, width, dy) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + dy);
      ctx.lineTo(x1, y1 + dy);
      ctx.stroke();
    };
    stroke('#f3f4f65c', 1.25, 1.25);
    stroke('#14181d96', marked ? 1.45 : 1.7, 0);
  };
  const rows = [0, 71, 151, 213, 303, 365, 447, 512];
  for (let row = 1; row < rows.length; row++) {
    const y0 = rows[row - 1], y1 = rows[row], shift = row % 3 * 28;
    const gap = marked ? 128 : 83;
    for (let x = -gap + shift; x < w + gap; x += gap) {
      const skew = (row % 2 ? 1 : -1) * (8 + random() * 15);
      ctx.fillStyle = random() > .46 ? '#2e354324' : '#f1e8dc20';
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + gap, y0);
      ctx.lineTo(x + gap + skew, y1);
      ctx.lineTo(x + skew, y1);
      ctx.fill();
      seam(x, y0, x + skew, y1);
      if (x > 4 && x + 21 < w && random() > .35) {
        ctx.fillStyle = '#11192363';
        ctx.fillRect(x + 8, y0 + 7, 10, 2);
        ctx.fillRect(x + 20, y0 + 7, 3, 2);
      }
    }
    seam(0, y1, w, y1);
  }
  seam(0, 0, w, 0);
  for (let i = 0; i < 280; i++) {
    const x = random() * w, y = random() * h, length = 1 + random() ** 2 * 19;
    ctx.strokeStyle = i % 3 ? '#272b3340' : '#f3f3ed6a';
    ctx.lineWidth = .45 + .48 * random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length * .12, y + length);
    ctx.stroke();
  }
}

function paintFurnace(ctx, w, h) {
  const random = seeded(89), image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = 2 * x / w - 1, v = 2 * y / h - 1;
      const swirl = .6 * Math.sin(12 * u + 3.8 * Math.sin(5 * v)) * Math.sin(9 * v - .9 * u)
        + .4 * Math.cos(24 * u + 11 * v) * Math.cos(13 * v - 5 * u);
      const falloff = Math.max(0, 1 - Math.hypot(u, v) * .87);
      const hot = Math.max(0, Math.min(1, falloff * 1.27 + swirl * .25));
      image.data.set([147 + hot * 108, 25 + hot ** 1.62 * 163, 6 + hot ** 2 * 61 + random() * 7, 255],
        (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
}

// Longitudinal bands bend around hot pockets in the reactor lining. Keep the
// perimeter red so the core reads as recessed machinery through the ribs.
function* paintReactor(ctx, w, h) {
  const random = seeded(102), image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 64 === 0) yield;
    for (let x = 0; x < w; x++) {
      const u = x / w * tau, v = y / h * tau;
      const bend = .72 * Math.sin(4 * u + 3 * v) + .58 * Math.cos(6 * v - 3 * u);
      const folds = Math.abs(Math.sin(6 * u + 2 * v + 1.3 * bend));
      const pockets = .55 + .25 * Math.sin(9 * u - 5 * v + bend)
        + .14 * Math.cos(14 * v + 5 * u + 2 * bend);
      const fine = .085 * Math.sin(21 * u + 23 * v + 4 * bend) + .09 * (random() - .5);
      const heat = Math.max(0, Math.min(1, .23 + .76 * (folds * pockets + fine)));
      const charge = .82 + .18 * Math.sin(v * .5);
      image.data.set([(113 + 158 * heat) * charge, (10 + 197 * heat ** 1.86) * charge,
        (8 + 54 * heat ** 2) * charge, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function sunHawkFinishes(scene) {
  if (finishes.has(scene)) return finishes.get(scene);
  const steel = canvasTexture(scene, 'Sun-Hawk staggered alloy seams', 512, 512, paintAlloy, true);
  const oxide = canvasTexture(scene, 'Sun-Hawk worn oxide panels', 512, 512,
    (ctx, w, h) => paintAlloy(ctx, w, h, true), true);
  const fire = canvasTexture(scene, 'Sun-Hawk recessed drive fire', 128, 128, paintFurnace, false);
  const heat = canvasTexture(scene, 'Sun-Hawk exposed reactor lining', 512, 256, paintReactor, true);
  const ember = material(scene, 'Sun-Hawk hot drive throat', '#451c10', {spec: .055});
  const reactor = material(scene, 'Sun-Hawk caged power core', '#4b1a12', {spec: .038, power: 38});
  ember.emissiveTexture = fire;
  reactor.emissiveTexture = heat;
  let seconds = 0;
  const engine = scene.getEngine();
  scene.onBeforeRenderObservable.add(() => {
    seconds += Math.min(100, engine.getDeltaTime()) / 1000;
    const pulse = .068 * Math.sin(.90 * seconds) + .025 * Math.sin(1.63 * seconds);
    fire.level = .96 + pulse;
    heat.level = .90 + pulse;
  });
  const set = {
    steel: material(scene, 'Sun-Hawk battered gunmetal', '#525963', {spec: .123, power: 34, texture: steel}),
    plate: material(scene, 'Sun-Hawk forged armor', '#6b7078', {spec: .145, power: 39, texture: steel}),
    dark: material(scene, 'Sun-Hawk recessed machinery', '#272a31', {spec: .087, power: 36, texture: steel}),
    red: material(scene, 'Sun-Hawk crimson armor', '#8b1c23', {spec: .114, power: 42, texture: oxide}),
    crimson: material(scene, 'Sun-Hawk crimson edge', '#a22b2f', {spec: .141, power: 42, texture: oxide}),
    bronze: material(scene, 'Sun-Hawk heat-stained brass', '#9c723d', {spec: .124, power: 39, texture: oxide}),
    canopy: material(scene, 'Sun-Hawk armored canopy', '#182630', {spec: .165, power: 49}),
    cyan: material(scene, 'Sun-Hawk bridge glazing', '#225666', {spec: .16, power: 55, emissive: [.19, .52, .65]}),
    ember,
    reactor,
  };
  finishes.set(scene, set);
  return set;
}
