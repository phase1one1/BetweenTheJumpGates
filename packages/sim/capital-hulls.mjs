// Shared tactical scale for the exterior, collision hull and weapon sockets.
const capitals=new Set(['omega','omega-hybrid','nova','gquan','octurion','sharlin']);
// Capitals whose model, boxes and mounts are already authored in game metres (the Nova, 264 m: the Omega's 176 units x 1.5).
const builtAtGameScale=new Set(['nova']);
export const isCapitalHull=id=>capitals.has(id);
// Capital class factor: the one figure behind capital reactors, formations and the large-hull gate slots.
export const capitalClassScale=id=>capitals.has(id)?1.5:1;
// Legacy design units to base metres. Some models and mounts already use metres.
export const capitalScale=id=>capitals.has(id)&&!builtAtGameScale.has(id)?1.5:1;

// Apply once, after resolving each asset's design units. This is spatial only.
const cruisers=new Set(['vorchan','hyperion','tloth','tinashi']);
// Cruisers already authored in game metres: no spatial scale.
const metreCruisers=new Set(['gallery-carrier']);
/** Hulls with parts that can be shot out (capital-parts.mjs): every capital and cruiser. */
export const hasPartsHull=id=>capitals.has(id)||cruisers.has(id)||metreCruisers.has(id);
export const hullSpatialScale=id=>id==='white-star'?1.4:cruisers.has(id)?1.35:capitals.has(id)?1.3:1;
export const hullOffset=(id,offset)=>offset.map(coordinate=>coordinate*hullSpatialScale(id));
