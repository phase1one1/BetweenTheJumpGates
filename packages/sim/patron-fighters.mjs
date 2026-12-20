// The two patron fighters (owner 2026-12-11): the Vorlon fighter and the Shadow fighter are comparable ships at the same price,
// 6,000 cr each, each sold only to the holders of its own compact, at its own homeworld. One table drives both the sale
// (shipSales, so the compact panel lists it) and the homeworld shipyard stock (apps/server/restricted-systems.mjs).
// Pure data: no imports, so the hull modules and the server can both read it.
export const patronFighterPrice=6000;
export const patronFighters=Object.freeze([
  Object.freeze({permit:'vorlon',hullId:'vorlon-fighter',loadoutId:'vorlon-fighter-envoy',portId:'vorlon_homeworld-port',price:patronFighterPrice}),
  Object.freeze({permit:'shadow',hullId:'shadow-fighter',loadoutId:'shadow-fighter-envoy',portId:'zhadum-port',price:patronFighterPrice}),
]);
export const patronFighterOf=permit=>patronFighters.find(entry=>entry.permit===permit);
// The shipSales row for a permit's fighter; `eligibleSale` checks the permit and the port.
export const patronFighterSale=permit=>{
  const {hullId,loadoutId,price,portId}=patronFighterOf(permit);
  return {hullId,loadoutId,price,ports:[portId],permit};
};
// The yard's shipyard service for a restricted homeworld: its own fighter if it has one, otherwise no shipyard.
export const patronYardService=permit=>{const entry=patronFighterOf(permit);return entry?{stock:[entry.hullId]}:false;};
