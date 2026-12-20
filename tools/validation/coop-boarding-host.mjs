// Staging host for coop-boarding-edge.mjs: puts every joined pilot beside New Harbor's disabled harbor-pirate. Real sim paths only; the roll is forced.
import {serveStaging} from './lib/host.mjs';
import {resolvePrizeDamage} from '../../packages/sim/boarding.mjs';
let world, target;
const report = (h) => {
  if (!world) return null;
  const all = [...world.targets, ...world.traffic, ...(world.ambientTraffic ?? []), ...(world.raiders ?? [])];
  return {state: target.boardingState, hull: Math.round(target.hull), destroyed: !!target.destroyed, inWorld: all.includes(target), boardingPilotId: target.boardingPilotId,
    pilots: [...world.pilots.values()].map((p) => p.name + ':' + (p.docked ? 'docked' : 'flying') + ':' + Math.round(p.speed))};
};
await serveStaging({
  commands: {
    stage(cmd, h) {
      world = h.region.get(cmd.wave ? 'epsilon' : 'new_harbor');
      // cmd.wave: a real ship of Epsilon's fleets (cargo hull first), disabled by the real damage path; otherwise the authored harbor-pirate.
      target = cmd.wave ? [...world.fleetWaves.flatMap((w) => w.members), ...world.traffic, ...(world.ambientTraffic ?? [])].filter((c) => c.hull > 0 && !c.destroyed && c.hullId && !c.account)
        .sort((x, y) => Number(y.hullId === 'cargo') - Number(x.hullId === 'cargo'))[0] : world.targets.find((t) => t.boardable);
      globalThis.stagedId = target.id;
      const pilots = [...h.region.values()].flatMap((w) => [...w.pilots.values()]).filter((p) => p.account);
      pilots.forEach((p, i) => h.place(p, world.systemId, [target.x + 40 * i, target.y, target.z - 55 - 25 * i]));
      const before = target.hull; target.hull = target.hp = target.maxHull * .1;
      if (!resolvePrizeDamage(world, target, before)) throw new Error('not disabled');
      world.randomPrize = () => (cmd.fail ? .999 : 0);
      return target.id;
    },
    report: (cmd, h) => 'report',
  },
  view: (h) => report(h),
});
