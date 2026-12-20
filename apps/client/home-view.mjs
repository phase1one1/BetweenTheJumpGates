// The living system behind the pilot menu. Pure functions: no Babylon, no DOM, no worker API.
//   chooseMenuSystem(row, worthShowing)  which system to show for the selected roster row
//   createMenuView()               a stateful filter: world snapshot -> the snapshot the menu draws
// The simulation itself runs in home-view-worker.mjs; this file is what that worker and the tests share.
// A menu view has no pilots, targets, shots, impacts or trait events, and never holds a hostile ship.
import {systemNames, systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {createRegion, tickRegion} from '../../packages/sim/regional.mjs';
import {snapshot} from '../../packages/sim/flight.mjs';
import {trafficSnapshot} from '../../packages/sim/flight-traffic.mjs';
import {createShotPlanner} from './home-shots.mjs';

export const MENU_FALLBACK_SYSTEM = 'epsilon';
/** Seconds run before the first view, and before the first view of another system: ships reach their routes on the first step, and the
 * camera needs a second of movement to see where they are going. Steps of 0.1 s fly ships the same way as live play. */
export const FIRST_SETTLE = 4, SETTLE = 1, SETTLE_STEP = 0.1;
/** A system is worth showing with this many ships, or with a port to look at. */
export const MENU_MIN_SHIPS = 2;
const HOSTILE_FACTIONS = new Set(['outlaw', 'shadow', 'raider']);
const DROPPED_CAP = 400;

/** True for a ship row that must never appear on the menu: a raider, an outlaw/Shadow/raider hull, a hostile navy ship or any aggressor. */
export function isHostileRow(ship) {
  return !ship || ship.kind === 'raider' || HOSTILE_FACTIONS.has(ship.faction) || !!ship.hostileNavy || !!ship.aggressor || !!ship.missionHostile;
}

/** The pilot's own system when it is public and `worthShowing(id)`, else Babylon 5's. */
export function chooseMenuSystem(row, worthShowing) {
  const id = row?.systemId;
  return typeof id === 'string' && Object.hasOwn(systemNames, id) && worthShowing(id) ? id : MENU_FALLBACK_SYSTEM;
}

/** The sites list with the pilot's own public port first, so the scene draws that port behind the ship. */
export function sitesForPort(sites, portId) {
  const list = Array.isArray(sites) ? sites : [];
  const own = portId && list.find(site => site.kind === 'port' && site.id === portId);
  return own ? [own, ...list.filter(site => site !== own)] : list;
}

/**
 * A filter for one menu session. build(snapshot, scenery) returns the snapshot to draw; a ship that was ever hostile stays dropped
 * until reset() (a system change). scenery: {systemId, systemName, systemProfile, portId}.
 */
export function createMenuView() {
  const dropped = new Set();
  /** The ship rows that may be shown. */
  function keep(rows) {
    return (rows ?? []).filter(ship => {
      if (dropped.has(ship.id)) return false;
      if (!isHostileRow(ship)) return true;
      if (dropped.size >= DROPPED_CAP) dropped.delete(dropped.values().next().value);
      dropped.add(ship.id);
      return false;
    });
  }
  return {
    reset() { dropped.clear(); },
    droppedCount: () => dropped.size,
    keep,
    build(snapshot, {systemId, systemName, systemProfile, portId, menuView} = {}) {
      const traffic = keep(snapshot?.traffic);
      return {
        tick: snapshot?.tick ?? 0, beltTickOffset: snapshot?.beltTickOffset ?? 0,
        pilots: [], shots: [], impacts: [], targets: [], traffic, objective: {},
        sites: sitesForPort(snapshot?.sites, portId),
        systemId, systemName, systemProfile,
        ...(menuView && {menuView}),
      };
    },
  };
}

/**
 * The simulation behind the menu: the real region with no pilots. The worker drives it; tests drive it directly.
 *   select(row, {hullId, reduced})  choose the system for a roster row (or null); a new system or hull starts a new run of shots
 *   step(dt)                        advance every system (full region: a smaller one cannot commission its traffic routes)
 *   frame()                         the filtered snapshot of the chosen system, with its running shot (menuView, home-shots.mjs)
 */
export function createMenuSim({region = createRegion()} = {}) {
  let systemId, row = null, filter, planner, key, clock = 0;
  const worth = new Map(); // decided once for each system, so the answer never changes while the menu is up
  function worthShowing(id) {
    const world = region.get(id);
    if (!world || world.privatePort) return false;
    if (!worth.has(id)) worth.set(id, world.sites.some(site => site.kind === 'port' && !site.surface) || createMenuView().keep(trafficSnapshot(world)).length >= MENU_MIN_SHIPS);
    return worth.get(id);
  }
  const sim = {
    region,
    get systemId() { return systemId; },
    select(next, {hullId, reduced = false} = {}) {
      const chosen = chooseMenuSystem(next, worthShowing), first = !planner;
      row = next ?? null;
      if (chosen !== systemId) { systemId = chosen; filter = createMenuView(); }
      const wanted = [chosen, hullId, reduced].join('|');
      if (wanted !== key) {
        key = wanted;
        planner = createShotPlanner({systemId, sites: region.get(systemId).sites, hullId, reduced});
        const until = clock + (first ? FIRST_SETTLE : SETTLE) + SETTLE_STEP / 2;
        while (clock < until) sim.step(SETTLE_STEP);
      }
      return systemId;
    },
    step(dt) {
      tickRegion(region, dt);
      clock += dt;
      if (planner?.due(clock)) planner.observe(clock, filter.keep(trafficSnapshot(region.get(systemId))));
    },
    frame() {
      const world = region.get(systemId);
      return filter.build(snapshot(world), {systemId, systemName: systemNames[systemId], systemProfile: world.profile || systemProfiles[systemId], portId: row?.portId, menuView: planner.view(clock)});
    },
  };
  return sim;
}
