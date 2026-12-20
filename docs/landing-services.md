# Landing services

The arrival screen opens the destination's news edition. The local directory lists each available counter by function and each social venue by name. A restricted landing exposes the news edition. Port and regional state determine what a pilot can see and where an order can execute.

## Author a port

1. Define the berth ID, system, approach, kind and services in the starter or regional port files. For galaxy ports, use the existing profile builder. Keep berth IDs stable because orders, parked ships and mission claims use them. The arrival uses the destination artwork. Record the source and review for new artwork alongside the relevant assets.
2. Add campaign or local copy to `content/systems/port-bulletins.json` where needed. The edition builder prioritizes campaign history and advisories, then selects reports from routes visible to this pilot. Leave undiscovered destinations and private mission outcomes out of shared copy.
3. Give a social venue a unique name under `services.bar`. Its venue record defines an art ID, scene description, set brief and resident conversations. Each contact declares a name, role, species, appearance and a normalized `[x,y]` hotspot measured from the top-left of the finished plate. The venue builder includes the cast in the brief. Frame the resident and the tools of their occupation together. Open the finished scene at laptop and narrow widths and check that its marker is on the right person. Use the [television still reference index](../assets/source/species-reference.md) for makeup and wardrobe.
4. Add a market for a Trading post. Set its profile in `content/systems/commodities.json`, then add local quotes for special goods. A quote supplies the buy price, sell price and initial stock. Each good defines mass, volume and occupied hold units. Purchases consume shared stock and hold space. Sales replenish stock. The server calculates the total for the requested quantity and checks the stock shown in the quote.
5. Add a hangar for a Shipyard or Outfitter. Each section accepts `false` to close it or an object with a `stock` array of IDs. Existing hangars with an omitted section use the full eligible catalog. For a broker-only berth, set `outfitter` to `false`. For a workshop-only berth, set `shipyard` to `false`. Faction vendor and commission rules still apply. Repair, rearm and predefined refit prices are independent optional fields.
6. Connect a Mission computer through the existing mission service and destination-specific handlers. Preserve each pilot's credits, awards, passengers, pending claims and cargo when adding services.

### Resident assignments

The server builds the proposals for each resident from the pilot's current berth, account and campaign stage. Local commissions use the berth and reading site in `packages/sim/galaxy-sortie.mjs`. Starter and restricted berths with additional readings use the authored records in `apps/server/social-assignments.mjs`. Give each reading a title, waypoint, action, short briefing and credit reward. Distinct descriptions help pilots recognize the work from the resident, the local chart and the flight display.

A sole resident speaks for their venue by default. In a multi-resident venue, set each quest giver's `assignments.offerIds` to the local offer IDs they handle or use `assignments.categories` for broader `side` and `story` coverage. An exact ID takes precedence over a category. Describe the work in `assignments.role` so the generated art brief describes the same resident's role.

For story material, tie the introduction to its authored chapter and dispatch berth in `packages/sim/spine-content.mjs`. Use the same chapter, contract, faction or passenger action used elsewhere in the game so prerequisites and payouts apply from either entry point. The server looks up the current offer and action by ID when a pilot replies. Restricted contacts and commissions require the pilot's own clearance.

### Flying a resident assignment with a wingmate

At the berth, each pilot who wants the field fee can speak to the offering resident and accept the reading. Open the Journal with **N** and select the assignment. Open the star chart with **M** and follow the marked objective. Fly to the named landmark, enter the stated radius and use the reading action. Press **Esc** to free the pointer when selecting flight-HUD actions. The Journal then names the berth, venue and resident for filing. Both pilots can file their own reading. A pilot flying escort can follow the shared destination without taking the assignment. Private jobs require each pilot to earn the destination clearance.

Civil faction commissions award licenses to the pilot who files each report. The field prompt lists the requirements for each approach, including speed, fees and any second observation point. For a personal investigation, the contact names a lead and then an evidence destination. Sharing the finding posts a local news item. Filing privately keeps the finding between the pilot and the contact.

### Stock examples

| Berth | Shipyard | Outfitter |
|---|---|---|
| Babylon 5 | Broad civilian selection including the three reward-warrant hulls | All three civilian primary guns and all three shield models |
| New Harbor | Meridian, Frontier, Lantern and Swift for freight, passengers and dispatches | Lumen emitter, civilian screen and rapid-cycle screen |
| Vega Drillworks | Gantry salvage tender and Frontier hauler | Survey lance, rapid-cycle screen and escort screen |
| Epsilon III | Survey stores and telemetry operate without a hangar | No workshop |

Shipyard stock refers to hull IDs. Outfitter catalog entries in `packages/sim/outfit-catalog.json` define prices, faction and port availability, fit requirements, stats, rarity and image paths. Explicit dealer lists take priority over legacy station stock. The server validates fit, compact and funds on purchase.

### Fleet and trade-in behavior

Buying an additional ship charges its catalog price and parks a new, fully equipped hull at the current berth. Boarding switches the active ship with that parking space. Each ship retains its fit, hull condition and ammunition. The pilot carries account cargo and auxiliary loot. Booked passengers and excess cargo block switching and trade-ins. Trading in the active ship applies a condition-adjusted allowance and retains condition fractions and available ammunition on the replacement. The UI shows the net price before purchase.

## Review a content change

Public plates live in `apps/client/social/<artId>.jpg`. Restricted venue definitions and plates live in `apps/server/private-social-venues.mjs` and `apps/server/social-art/`. The host issues a berth-scoped URL to the docked, entitled pilot. Keep private location identifiers out of the public art folder. Social assignment bindings project each resident's available story or side-job actions. Selecting a conversation topic displays dialogue. Accepting a job separately sends its action to the host, which checks the berth and mission state.

Exercise the destination and at least one contrasting port. Open the news and a named venue, choose a resident and topic, compare a local commodity and complete a quoted trade. At a hangar, buy and board a parked ship, trade in a hull, install a compatible component, and check funds, cargo, ammo and resulting equipment. Test a refused order under an unavailable service or license. Verify the active and parked configuration after reopening an isolated save. For arrival and social art, review framing, text contrast, keyboard navigation and the return to flight in the browser. Record observed results and unresolved visual or usability checks in the project status.
