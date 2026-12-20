export function authorizedLocation(account,permit) {
  return !permit || (permit==='haven' ? account?.patrons?.haven===true : account?.patrons?.compact===permit);
}
// The homeworld roads close when the ancients leave (spec, Into the Fire; owner plan 2026-12-11). 4.1 sets the graph flag
// `canon.ancientsDeparted`; from then on the Vorlon and Shadow roads are closed to everyone. The haven road is unaffected.
// authorizedLocation stays the permit rule (it also gates patron gear sales and use, which stay usable); travel asks both.
export const ANCIENTS_DEPARTED_FLAG='canon.ancientsDeparted';
export const patronsDeparted=graph=>graph?.flags?.[ANCIENTS_DEPARTED_FLAG]===true;
export function patronRoadOpen(graph,permit) {
  return !((permit==='vorlon'||permit==='shadow') && patronsDeparted(graph));
}
// May this pilot travel into (or be listed a route to) a system with this permit? `graph` is region.missionGraph.
export function travelAuthorized(graph,account,permit) {
  return authorizedLocation(account,permit) && patronRoadOpen(graph,permit);
}
