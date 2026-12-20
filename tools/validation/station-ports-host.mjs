// Staging host for station-ports-edge.mjs (Linux Node in WSL, started by startStagingHost). Commands: dock {system} puts the joined
// pilot docked at the system's port (real sim path afterwards); where reports position, hull, last contact and the distance to the hull.
import {serveStaging} from './lib/host.mjs';
import {neighbors} from '../../packages/sim/flight.mjs';
import {stationBodies} from '../../packages/sim/station-bodies.mjs';
import {hullDistance} from '../../packages/sim/compound-sweep.mjs';
const where = (h) => {
  const p = h.pilotOf(); if (!p) return null; const w = h.worldOf(p);
  const body = stationBodies(w).find((b) => b.kind !== 'gate' && b.id !== 'gate');
  const site = w.sites.find((s) => s.kind === 'port' && !s.surface);
  return {system: w.systemId, x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), docked: !!p.docked, hull: Math.round(p.hull), speed: Math.round(p.speed || 0),
    hullDistance: body ? Math.round(hullDistance(body, p, body.boxes)) : null, siteZ: site?.z, collision: p.lastCollision ? p.lastCollision.name : null, jump: !!p.gateStage};
};
await serveStaging({
  commands: {
    async dock(cmd, h) { for (let i = 0; i < 40 && !h.pilotOf(); i++) await new Promise((r) => setTimeout(r, 250));
      if (!h.pilotOf()) { const {matchMaker} = await import('@colyseus/core'); const rooms = await matchMaker.query({}); throw new Error('no pilot joined, rooms ' + JSON.stringify(rooms.map((r) => [r.name, r.clients])) + ' (' + [...h.region.values()].map((w) => w.systemId + ':' + w.pilots.size).join(' ').slice(0, 80) + ')'); }
      const w = h.region.get(cmd.system), s = w.sites.find((x) => x.kind === 'port' && !x.surface); h.place(h.pilotOf(), cmd.system, [s.x, s.y, s.z], {portId: s.id}); return {port: s.id, neighbor: neighbors[cmd.system][0]}; },
    view(cmd, h) { const w = h.region.get(cmd.system), s = w.sites.find((x) => x.kind === 'port' && !x.surface); h.place(h.pilotOf(), cmd.system, [s.x, s.y, s.z - cmd.d], {yaw: 0}); return 'placed'; },
    where(cmd, h) { return where(h); },
  },
  view: where,
});
