// How a burning drive is drawn. Every hull uses the same rule, fed by its nozzle diameter and by how far its stern sits from
// its centre. The flame here is only a picture: the zone that burns ships is plumeLength and plumeWidth in drive-plume.mjs.
const clamp01=v=>Math.max(0,Math.min(1,v));
const smooth=(from,to,v)=>{const t=clamp01((v-from)/(to-from));return t*t*(3-2*t);};

// The gas fills this share of the plume mesh. The rest of the width is its soft glow.
export const PLUME_GAS=.6;

/** 0 for a fighter or shuttle, 1 for a battleship. `anchors` are the hull's nozzles, [x, y, z, diameter]. */
export const driveHeft=anchors=>smooth(12,110,anchors.reduce((far,[,,z])=>Math.max(far,Math.abs(z)),0));

/** A heavy ship shows more of its flame at low throttle. Off and full thrust stay where they are. */
export const flameLevel=(level,heft)=>level>0?level**(1-.4*heft):0;

/** A ship that sails dark (traffic field `unlit`) banks its drives: this share of the flame and of its light is left, and no point of light far off. */
export const DARK_DRIVE=.05;

/** Width of the gas in metres. `flame` comes from flameLevel, `surge` is the overdrive level. */
export const flameWidth=(diameter,flame,surge,heft)=>diameter*(.95+.55*flame)*(1+.25*surge)*(1+.22*heft);

export const flameLength=(diameter,flame,surge,reverse,heft)=>
  diameter*(1.2+(reverse?16:11)*flame)*(1+(1.1-.4*heft)*surge)*(1+.75*heft);

// The change from the distant point of light to the plume. `pixel` is the size of one pixel in metres at the ship, on a
// 720-line screen. Both are drawn while the nozzle grows from 1.5 to 8 pixels. The plume is gone before the range at which
// plumes stop being drawn (about 2.6 m a pixel), so that switch never shows.
export const plumeShare=(diameter,pixel)=>Math.min(smooth(1.5,5.5,diameter/pixel),1-smooth(1.3,2.5,pixel));
export const pointShare=(diameter,pixel)=>Math.max(1-smooth(3,8,diameter/pixel),smooth(1.3,2.5,pixel));
