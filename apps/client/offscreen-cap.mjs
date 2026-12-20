import {roleTag} from './mission-roles.mjs';

// Off-screen edge markers crowd the screen in a big fleet battle (chapter 4.3, ~20 hulls). This pure selector says which
// off-screen role cues keep their edge arrow; the rest fold into one "+N off-screen" count.
export const OFFSCREEN_HOSTILE_CAP = 3;

// Same margins as flight-contact-hud place(): a point is off-screen when it is behind or outside the inner safe area.
export function isOffscreen(point, width, height) {
  if (!point) return false;
  const left = Math.min(104, width * .24), top = Math.min(112, height * .24);
  return Boolean(point.behind || point.x < left || point.x > width - left || point.y < top || point.y > height - top);
}

// items: [{id, offscreen, hostile, meters}]. priorityIds: ids that always keep their marker (objective, designated
// ships in the pilot's-mark-first order, the selected contact). Returns {show:Set<id>, hidden:number, hiddenIds:Set<id>}.
// On-screen items and priority items always show. Of the remaining off-screen items: if there are no more than `cap`,
// all show (ordinary flights look the same); otherwise only the `cap` nearest hostiles show.
export function selectOffscreenCues(items, priorityIds = [], cap = OFFSCREEN_HOSTILE_CAP) {
  const priority = new Set(priorityIds);
  const show = new Set(), rest = [];
  for (const item of items) {
    if (!item.offscreen || item.keep || priority.has(item.id)) show.add(item.id);// keep: a ward the pilot protects (4.3's crippled flagship)
    else rest.push(item);
  }
  if (rest.length <= cap) for (const item of rest) show.add(item.id);
  else {
    const near = rest.filter(item => item.hostile).sort((a, b) => a.meters - b.meters || String(a.id).localeCompare(String(b.id)));
    for (const item of near.slice(0, cap)) show.add(item.id);
  }
  const hiddenIds = new Set(items.filter(item => !show.has(item.id)).map(item => item.id));
  return { show, hidden: hiddenIds.size, hiddenIds };
}

export const offscreenCountText = hidden => hidden > 0 ? `+${hidden} off-screen` : '';

// A repeated role and name keeps its full label on the nearest on-screen ship, or the nearest
// edge arrow if the whole group is off screen. Priority contacts and wards keep theirs too.
export function secondaryRoleIds(shown, show, priority, roleCount) {
  const secondary = new Set();
  if (roleCount <= 5) return secondary;
  const nearest = new Map();
  for (const item of shown) {
    if (!item.point || !show.has(item.id)) continue;
    const key = roleTag(item.ship) + ' ' + item.ship.name;
    const previous = nearest.get(key);
    const preferred = !previous || (previous.offscreen !== item.offscreen ? previous.offscreen : item.meters < previous.meters);
    if (preferred) nearest.set(key, item);
    const other = preferred ? previous : item;
    if (other && !priority.includes(other.id) && !other.ship.wardState) secondary.add(other.id);
  }
  return secondary;
}
