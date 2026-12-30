// Dither against banding in smooth gradients: about one 8-bit step of noise, too fine to read as grain.

// Interleaved gradient noise in screen pixels, -.5 to .5. A GLSL expression, so it can be used inside any fragment's main().
export const ditherNoise='(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)';
/** A statement adding one step of dither to a vec3 or float fragment output, e.g. dithered('gl_FragColor.rgb'). */
export const dithered=target=>`${target}+=${ditherNoise}/255.;`;

/** The same noise for painting a canvas: rounds a 0..255 value at pixel (x, y) up or down by its fraction. */
export function ditherByte(value,x,y) {return Math.max(0,Math.min(255,Math.floor(value+ditherAt(x,y))));}
/** The noise itself, 0 to 1. */
export const ditherAt=(x,y)=>52.9829189*((x*.06711056+y*.00583715)%1)%1;
