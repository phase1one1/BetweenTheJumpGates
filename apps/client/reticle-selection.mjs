// Rank by screen distance from the projected gun sight, including in chase view.
export function nearestInView(items, project, sight, width, height) {
  let nearest, best = Infinity;
  for (const item of items) {
    const p = project(item);
    if (!p || p.behind || p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;
    const distance = Math.hypot(p.x - sight.x, p.y - sight.y);
    if (distance < best) {nearest = item; best = distance;}
  }
  return nearest;
}
