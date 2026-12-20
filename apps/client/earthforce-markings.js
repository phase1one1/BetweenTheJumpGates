// EarthForce hull markings shared by the canon Earth ships (omega.js, hyperion.js, artemis.js). Painters draw into a 2D canvas
// context inside an atlas cell [x, y, w, h] given in canvas pixels; the caller maps the cell onto the hull.

// Blank name plate: mid grey with a dark frame and a dark band inside; never white. A hull class is not a ship name,
// so the plate carries no lettering.
export function paintNamePlate(ctx,[px,py,pw,ph]){
  ctx.fillStyle='#8c8c8c';ctx.fillRect(px,py,pw,ph);ctx.strokeStyle='#1c1c1e';ctx.lineWidth=7;ctx.strokeRect(px+3.5,py+3.5,pw-7,ph-7);
  ctx.fillStyle='#38393c';ctx.fillRect(px+28,py+22,pw-56,20);
}

// EarthForce emblem (Starfury schematic insignia): a horizontally stretched hexagram, the union of a down triangle
// (base v=.28, apex v=1.5) and an up triangle (base v=.72, apex v=-.5), with the top and bottom points cut flat at v=0
// and v=1 (the small hex cap). Sharp points left and right with a notch between them; blue-violet fill, thick gold
// outline, gold inner edges on the lower notch triangles, and two gold bars from the centre to the right point.
// Units: emblem height (2.2 wide x 1 tall), centred in the cell; sx, sy are canvas pixels per unit.
export function paintEarthForceEmblem(ctx,[ex,ey,ew,eh],sx=92,sy=100){
  const P=(u,v)=>[ex+ew/2+u*sx,ey+(eh-sy)/2+v*sy];
  const path=pts=>{ctx.beginPath();pts.forEach(([u,v],i)=>ctx[i?'lineTo':'moveTo'](...P(u,v)));};
  const outline=[[-1.1,.28],[-.703,.28],[-.451,0],[.451,0],[.703,.28],[1.1,.28],[.902,.5],[1.1,.72],[.703,.72],
    [.451,1],[-.451,1],[-.703,.72],[-1.1,.72],[-.902,.5]];
  path(outline);ctx.closePath();ctx.fillStyle='#4a3f9a';ctx.fill();
  ctx.strokeStyle='#e0c040';ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=7;
  for(const seg of [[[-.902,.5],[-.703,.72]],[[.902,.5],[.703,.72]]]){path(seg);ctx.stroke();}
  // Two bars, thin and well apart so they stay two lines at decal size.
  ctx.lineWidth=6;for(const v of [.36,.64]){path([[.04,v],[.78,v]]);ctx.stroke();}
  ctx.lineJoin='miter';ctx.lineWidth=9;path(outline);ctx.closePath();ctx.stroke();
}
