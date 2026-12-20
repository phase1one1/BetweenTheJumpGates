// Staging host for ch45-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Stages a real chapter 4/5 mission to a chosen node (ch45-flythrough-stage.mjs) and reports the live fight: pilot, every mission group's
// ships (position, health, who they are hunting) and the designation state. It flies nothing: the browser's bot flies the pilot.
// Commands: stage {missionId, nodeId}, report.
import {serveStaging} from './lib/host.mjs';
import {stageNode} from './ch45-flythrough-stage.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

let run = null, entry = null;
const round = (n) => Math.round(n);
const view = (h) => {
  if (!h.region || !run) return null;
  const p = h.pilotOf();
  const groups = {};
  for (const [group, record] of Object.entries(run.groups ?? {})) {
    const ships = findMissionEntities(h.region, run, group);
    groups[group] = ships.map((s) => ({id: s.id, hull: s.hullId, x: round(s.x), y: round(s.y), z: round(s.z), hp: round(s.hull), max: round(s.maxHull),
      dead: !!s.destroyed || s.hull <= 0, off: !!s.disabled, target: s.npcTarget ?? null, atk: s.missionAttackGroup ?? null, aggr: s.aggressor ?? null, mark: round(s.designatedSeconds ?? 0), hostile: !!s.missionHostile}));
    void record;
  }
  const node = run.definitionSnapshot?.nodes?.[run.node];
  return {node: run.node, stage: run.stage, entry, designation: node?.designation ?? null, objective: node?.objective?.type ?? null, battle: run.battle ?? null, lock: run.designationLocks ?? null, marks: run.designations ?? null,
    pilot: p && {x: round(p.x), y: round(p.y), z: round(p.z), yaw: +p.yaw.toFixed(2), speed: round(p.speed), hull: round(p.hull), shield: round(p.shield), pd: p.input?.pdTarget ?? '', loadout: p.loadoutId}, groups};
};
await serveStaging({
  view,
  commands: {
    stage(cmd, h) {
      const staged = stageNode(h, {missionId: cmd.missionId, nodeId: cmd.nodeId, seed: cmd.seed ?? {}});
      run = staged.run; entry = staged.entry;
      return 'staged ' + staged.path.join('>') + ' entry ' + entry.nodeId;
    },
    report() { return 'report'; },
  },
});
