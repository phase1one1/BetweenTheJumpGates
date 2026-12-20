import {hullSpatialScale} from '../../packages/sim/capital-hulls.mjs';

// Broad regions survive the loss of the full paint texture at 20–80 px.
// Work in builder coordinates (+Z forward), only while baking each shared
// middle model. The standard body material still supplies the illumination.
const whiteScale=hullSpatialScale('white-star'),shadowScale=hullSpatialScale('shadow-vessel');
const ramp=x=>Math.max(0,Math.min(1,x));

function pearl(colours,x,z,nz){
  x=Math.abs(x)/whiteScale;
  z/=whiteScale;
  // Silver cranial dome and wing pods flank a swept violet saddle.
  const violet=ramp(1-Math.abs(z+7.5-x*.85)/9)*ramp((14-x)*.45);
  const leading=ramp((nz-.12)*1.8);
  colours.push(.78-.39*violet+.10*leading,.77-.46*violet+.16*leading,.94-.15*violet+.06*leading,1);
}

function membrane(colours,x,z,nz){
  x=Math.abs(x)/shadowScale;
  z/=shadowScale;
  // Keep the carapace black. Pick out the long paired forks in cold
  // silver so the slender limbs don't disappear against a planet.
  const fork=ramp((x-16)/24);
  const rim=ramp((nz-.2)*1.6)*(.45+.55*fork);
  const silver=.065*fork+.19*rim+.055*ramp((z-43)/13);
  colours.push(.105+.85*silver,.117+.94*silver,.15+silver,1);
}

export function distantPaint(materialName){
  if(materialName==='White Star pearl hull with violet growth')return pearl;
  if(materialName==='shadow membrane')return membrane;
  return null;
}
