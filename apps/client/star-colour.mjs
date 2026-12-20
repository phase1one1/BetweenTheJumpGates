// Star appearance from its configured temperature, radius and distance (content/systems/system-bodies.json).

/** Blackbody colour as sRGB 0..1 (Tanner Helland's fit), for a surface temperature in kelvin. */
export function blackbodyRgb(kelvin) {
  const t=Math.min(40000,Math.max(1000,kelvin))/100;
  let r,g,b;
  if(t<=66) {
    r=255;
    g=99.4708025861*Math.log(t)-161.1195681661;
    b=t<=19?0:138.5177312231*Math.log(t-10)-305.0447927307;
  } else {
    r=329.698727446*Math.pow(t-60,-0.1332047592);
    g=288.1221695283*Math.pow(t-60,-0.0755148492);
    b=255;
  }
  return [r,g,b].map(v=>Math.min(255,Math.max(0,v))/255);
}

/** Mix a colour toward white (amount 0..1). */
export const toward=(rgb,white,amount)=>rgb.map(v=>v+(white-v)*amount);

/** Key light intensity: dim dwarfs and bright giants differ a little (never dark, never harsh). Sol is the base. */
export function keyIntensity(luminosity,base=2.1) {
  return base*Math.min(1.2,Math.max(0.8,Math.pow(Math.max(luminosity,1e-6),0.1)));
}

/** Drawn angular diameter in degrees: the true angle, widened so every star reads as a disc and none fills the sky. */
export function skyDiameterDegrees(trueDegrees) {
  return Math.min(6,Math.max(0.6,trueDegrees*3));
}
