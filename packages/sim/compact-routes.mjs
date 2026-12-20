// The restricted systems a personal permit opens, as plain data. apps/server/restricted-systems.mjs builds the worlds from these rows
// and compact-summary.mjs reads them, so the route a pilot is told about is the route the server actually opens.
// Each row: [fromSystem, system, name, permit, portName, berth, brief]. A chain (valens_passage > vorlon_approach > vorlon_homeworld)
// lists its links in order; the first `from` is the public system where the road starts.
export const restrictedRecords=Object.freeze([
  ['valens_passage','vorlon_approach','Vorlon Approach','vorlon','Border signal station','Verification chamber','The perimeter keys its answer to the compact carried by this ship.'],
  ['vorlon_approach','vorlon_homeworld','Vorlon Homeworld','vorlon','Envoy reception point','Veiled reception','An encounter vessel waits beyond the warning perimeter. Your compact authorizes this audience.'],
  ['sigma_957','zhadum',"Z’ha’dum",'shadow','Outer landing beacon','Basalt reception','A carrier returns a coded answer from an unlit valley. Your landing clearance is personal.'],
  ['farpoint_relay','outer_veil','The Rim','haven','The Veiled Refuge','Haven reception','The relay resolves into an approach corridor visible through your technomage token.'],
  ['outer_veil','silent_archive','Ikarra','haven','Archive expedition camp','Reading alcove','A sealed survey camp accepts the token. No public carrier advertises this route.']
].map(row=>Object.freeze(row)));

// The road of one permit, in order: [{from,systemId,name,portId,portName}]. The last row is the destination ("homeworld").
export const routeOfPermit=permit=>restrictedRecords.filter(row=>row[3]===permit).map(([from,systemId,name,,portName])=>({from,systemId,name,portId:systemId+'-port',portName}));

// Where each restricted system sits on the star chart: [dx,dy] from the system its road starts at (the row's `from`), in the chart's own
// layout units (apps/client/galaxy-map.js arrange(), a 900 x 560 sheet). A road reads as a short spur from its public origin.
// Every restricted system has an entry; the chart keeps its fallback column only for a system with none.
export const restrictedChartOffsets=Object.freeze({
  vorlon_approach:Object.freeze([85,-6]),vorlon_homeworld:Object.freeze([85,0]),
  zhadum:Object.freeze([-10,59]),
  outer_veil:Object.freeze([39,-46]),silent_archive:Object.freeze([40,-50])
});
