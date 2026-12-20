import {roleColors} from './mission-roles.mjs';
const palette={disabled:'#a5adb5',wing:'#98f1ff',friend:'#5cf2a0',ship:'#c5d7ce',hostile:'#ff9288',station:'#90dcd3',gate:'#ffd48d',planet:'#b3bef6',ore:'#e4bd8c',site:'#ffcf6e'};
export const radarRange=6000;

// The flight frame uses +Z forward and positive roll lowers the right wing.
// A contact is a point inside the unit sphere around the ship: x starboard, y up, z ahead. Distance is compressed with a square root, so
// docking traffic and remote landmarks both stay readable, and the point moves smoothly all the way through the ship's own position.
export function radarContact(pilot,track,range=radarRange) {
  const dx=track.x-pilot.x,dy=track.y-pilot.y,dz=track.z-pilot.z;
  if (![dx,dy,dz].every(Number.isFinite)) return;
  const heading=pilot.yaw ?? 0, climb=pilot.pitch ?? 0, bank=pilot.roll ?? 0;
  const along=dx*Math.sin(heading)+dz*Math.cos(heading);
  const right=dx*Math.cos(heading)-dz*Math.sin(heading);
  const up=dy*Math.cos(climb)-along*Math.sin(climb);
  const forward=along*Math.cos(climb)+dy*Math.sin(climb);
  const side=right*Math.cos(bank)-up*Math.sin(bank);
  const height=right*Math.sin(bank)+up*Math.cos(bank);
  const distance=Math.hypot(dx,dy,dz);
  const far=distance>range;
  if (far && !track.fixed && !track.selected) return;
  if (!(distance>1e-9)) return {x:0,y:0,z:0,far:false,ahead:false};
  const scale=(far ? 1 : Math.sqrt(distance/range))/distance;
  return {x:side*scale,y:height*scale,z:forward*scale,far,ahead:forward>0};
}

// Canvas geometry: the canvas is 352 px and is shown at about 57% (flight.css), so marks and lines are sized for that. The globe is seen from
// behind and above, orthographic: screen x = x, screen up = y cos(tilt) + z sin(tilt).
const CENTER=176,RADIUS=152,TILT=.78,SIN=Math.sin(TILT),COS=Math.cos(TILT),UNIT=1.05;
const LANDMARKS=new Set(['station','gate','site','planet','ore']);

function symbol(c,x,y,type,solid) {
  const u=UNIT;
  c.beginPath();
  if(type==='station') c.rect(x-6*u,y-6*u,12*u,12*u);
  else if(type==='gate') c.arc(x,y,7*u,0,Math.PI*2); // a gate is always a ring; ahead of the ship it holds a solid core
  else if(type==='site') {c.arc(x,y,6*u,0,Math.PI*2);c.moveTo(x-9*u,y);c.lineTo(x+9*u,y);c.moveTo(x,y-9*u);c.lineTo(x,y+9*u);}
  else if(type==='planet') {
    c.arc(x,y,8*u,0,Math.PI*2);
    c.moveTo(x-11*u,y+5*u);c.lineTo(x+11*u,y-5*u);
  } else if(type==='ore'){
    c.moveTo(x-4*u,y-3*u);c.lineTo(x+2*u,y-5*u);c.lineTo(x+5*u,y+u);c.lineTo(x+u,y+5*u);c.lineTo(x-5*u,y+2*u);c.closePath();
  } else if(type==='hostile') {
    c.moveTo(x,y-7*u);c.lineTo(x+7*u,y+6*u);c.lineTo(x-7*u,y+6*u);c.closePath();
  } else if(type==='wing' || type==='friend') {
    c.moveTo(x,y-7*u);c.lineTo(x+7*u,y);c.lineTo(x,y+7*u);c.lineTo(x-7*u,y);c.closePath();
  } else c.arc(x,y,4*u,0,Math.PI*2);
  if(type==='gate' && solid) {c.stroke();c.beginPath();c.arc(x,y,3.5*u,0,Math.PI*2);c.fill();return;}
  if(solid && type!=='site' && type!=='planet') c.fill();
  else if(solid) {c.save();c.globalAlpha*=.55;c.fill();c.restore();} // a site or planet keeps its cross and its tilted ring readable
  c.stroke();
}

// Draw order: dim neutral traffic first, then landmarks, then everything the pilot cares about, the selected contact last.
function drawClass(track) {
  if(track.selected) return 3;
  if(LANDMARKS.has(track.type)) return 1;
  if(track.type==='ship' && !track.role && !track.marked && !track.surveyed && !track.battle) return 0;
  return 2;
}

// `range` is the scope's reach in metres: the zone shortens it on a hyperspace lane (hyper.zone.radarRange times radarRange).
export function drawRadarScope(c,pilot,tracks,range=radarRange) {
  const x0=CENTER,y0=CENTER,R=RADIUS,flat=R*SIN;
  c.save();
  c.lineWidth=2.5;
  // The globe, the level disc's forward half shaded, its two rings, and the faint abeam ring.
  c.fillStyle='#0a171b';c.strokeStyle='#61878a';
  c.beginPath();c.arc(x0,y0,R,0,Math.PI*2);c.fill();c.stroke();
  c.fillStyle='#17363b';
  c.beginPath();c.ellipse(x0,y0,R,flat,0,Math.PI,Math.PI*2);c.closePath();c.fill();
  c.strokeStyle='#2b474b';c.lineWidth=2;
  c.beginPath();c.ellipse(x0,y0,R,flat,0,0,Math.PI);c.stroke();
  c.beginPath();c.ellipse(x0,y0,R,R*COS,0,0,Math.PI*2);c.stroke();
  c.strokeStyle='#61878a';c.lineWidth=2.5;
  c.beginPath();c.ellipse(x0,y0,R,flat,0,Math.PI,Math.PI*2);c.stroke();
  // The ship, and a line out to the nose ring on the front of the level ring.
  const noseY=y0-flat;
  c.strokeStyle='#8fb3b0';c.lineWidth=2;
  c.beginPath();c.moveTo(x0,y0-9);c.lineTo(x0,noseY+6);c.stroke();
  c.beginPath();c.arc(x0,noseY,5,0,Math.PI*2);c.stroke();
  c.fillStyle='#deefeb';
  c.beginPath();c.moveTo(x0,y0-8);c.lineTo(x0+7,y0+6);c.lineTo(x0-7,y0+6);c.closePath();c.fill();
  for(let pass=0;pass<4;pass++) for(let i=0;i<tracks.length;i++) {
    const track=tracks[i];
    if(drawClass(track)!==pass) continue;
    const point=radarContact(pilot,track,range);
    if(!point) continue;
    const x=x0+point.x*R,y=y0-(point.y*COS+point.z*SIN)*R,foot=y0-point.z*SIN*R;
    const dim=pass===0;
    const color=track.type==='disabled' ? palette.disabled : roleColors[track.role] ?? palette[track.type] ?? palette.ship;
    c.fillStyle=c.strokeStyle=color;
    const alpha=(dim ? .55 : 1)*(point.far ? .6 : 1);
    if(!dim) {
      // Height stem down to the mark's foot on the level disc.
      // The stem stops at the mark's edge (so it never runs through a hollow mark) and the foot ring fades in with the height: no jump at zero.
      const span=Math.abs(foot-y),edge=Math.min(span,10),end=foot>y ? y+edge : y-edge;
      c.globalAlpha=alpha*.7;c.lineWidth=2;
      if(span>edge) {c.beginPath();c.moveTo(x,foot);c.lineTo(x,end);c.stroke();}
      c.globalAlpha=alpha*.7*Math.min(1,span/14);
      c.beginPath();c.ellipse(x,foot,5,2.5,0,0,Math.PI*2);c.stroke();
    }
    if(track.selected) {
      c.globalAlpha=alpha*.55;c.lineWidth=1.5;
      c.beginPath();c.moveTo(x0,y0);c.lineTo(x,y);c.stroke();
    }
    c.globalAlpha=alpha;c.lineWidth=2.6;
    if(dim) {
      c.beginPath();c.arc(x,y,point.ahead ? 3.5 : 3,0,Math.PI*2);
      if(point.ahead) c.fill();
      c.stroke();
    } else symbol(c,x,y,track.type,point.ahead);
    if(track.battle) {
      c.save();c.globalAlpha=.7;c.strokeStyle='#ffd49b';c.lineWidth=2;
      c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.stroke();c.restore();
    }
    if(track.marked) {
      // Unique scanner mark: a ring (gold for a champion captain, violet for an unidentified dark contact).
      c.save();c.globalAlpha=1;c.strokeStyle=track.marked==='listeningArray' ? '#c7a6ff' : '#ffd479';c.lineWidth=2.4;
      c.beginPath();c.arc(x,y,15,0,Math.PI*2);c.stroke();
      c.beginPath();c.arc(x,y,19,0,Math.PI*2);c.setLineDash([3,4]);c.stroke();
      c.restore();
    }
    if(track.surveyed) {
      c.globalAlpha=1;c.strokeStyle='#58e6a0';c.lineWidth=2.4;
      c.beginPath();c.arc(x,y,15,0,Math.PI*2);c.stroke();
    }
    if(track.selected) {
      // Corner bracket: four short L-shaped corners around the mark.
      const half=15,arm=7;
      c.globalAlpha=1;c.strokeStyle=track.type==='disabled'?palette.disabled:'#fff4d4';c.lineWidth=2.7;
      c.beginPath();
      for(const sx of [-1,1]) for(const sy of [-1,1]) {
        c.moveTo(x+sx*half,y+sy*(half-arm));c.lineTo(x+sx*half,y+sy*half);c.lineTo(x+sx*(half-arm),y+sy*half);
      }
      c.stroke();
    }
  }
  c.restore();
}
