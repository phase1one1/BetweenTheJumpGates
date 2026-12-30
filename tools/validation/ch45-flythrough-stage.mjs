// Stages a real campaign mission so that the NEXT thing a pilot does is fly into a chosen node (Linux Node; imported by ch45-flythrough-host.mjs
// and by .tmp checks). Nothing is faked: the mission is accepted through the real missionOrder, every earlier node is answered through the real
// orders (dock/travel objectives are met by placing the pilot, as the sweeps and storyboard do), and the pilot ends up undocked at the gate of
// the system of the node BEFORE the target, to fly the objective marker in. Pilot: white-star-ranger fit, Ace combat rank.
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {combatSystems} from '../../packages/sim/loadout-swap.mjs';
import {driveCapability} from '../../packages/sim/outfit-performance.mjs';
import {combatRanks} from '../../packages/sim/pilot-record.mjs';
import {arrival} from '../../packages/sim/mission-combat-flight.mjs';

export const LOADOUT = 'white-star-ranger';

const nextNodes = (node) => [node.onSuccess, ...(node.branches ?? []).map((b) => b.next), ...(node.choices ?? []).map((c) => c.next)].filter(Boolean);
/** Node ids from definition.start to target (breadth first), or null. */
export function pathTo(definition, target) {
  const queue = [[definition.start]], seen = new Set([definition.start]);
  while (queue.length) {
    const path = queue.shift(), last = path.at(-1);
    if (last === target) return path;
    for (const next of nextNodes(definition.nodes[last] ?? {})) if (definition.nodes[next] && !seen.has(next)) { seen.add(next); queue.push([...path, next]); }
  }
  return null;
}

/** Give the joined pilot the late-game ship and Ace rank (account.combatRecord.kills = 15). */
export function equipPilot(pilot, loadoutId = LOADOUT) {
  const fit = describeLoadout(loadoutId);
  if (!fit) throw new Error('unknown loadout ' + loadoutId);
  Object.assign(pilot, combatSystems(fit), driveCapability(pilot.allocation, fit.drive));
  pilot.account.credits = Math.max(pilot.account.credits ?? 0, 100000);
  (pilot.account.combatRecord ??= {}).kills = combatRanks.find((rank) => rank.name === 'Ace').kills;
  return fit;
}

/**
 * h: {region, pilotOf(), place(pilot, systemId, [x,y,z], {portId, yaw, speed})} (serveStaging's helpers).
 * Returns {run, path, entry: {systemId, nodeId, objective}}; the pilot is undocked at the gate of the entry node's system.
 */
export function stageNode(h, {missionId, nodeId, seed = {}}) {
  const definition = missionDefinitions.find((d) => d.id === missionId);
  if (!definition) throw new Error('unknown mission ' + missionId);
  const path = pathTo(definition, nodeId);
  if (!path) throw new Error('no path to node ' + nodeId);
  const pilot = h.pilotOf(), state = h.region.missionGraph ?? (advanceMissionSystem(h.region, 0, missionDefinitions), h.region.missionGraph);
  equipPilot(pilot);
  prepare(h.region, definition, pilot);
  for (const [key, value] of Object.entries(seed)) if (key.startsWith('flag:')) h.region.missionGraph.flags[key.slice(5)] = value;
  h.place(pilot, definition.contact.systemId, [0, 0, 0], {portId: definition.contact.portId});
  if (!missionOrder(h.region, pilot, {action: 'accept', missionId, offerRevision: state.worldRevision}, missionDefinitions)) throw Error('accept refused: ' + state.notice);
  const run = state.runs.at(-1), entryNode = path.at(-2) ?? path[0];
  for (let guard = 0; guard < 40 && run.node !== entryNode; guard++) {
    const node = run.definitionSnapshot.nodes[run.node], scene = sceneOf(run.definitionSnapshot, run.node), objective = node.objective;
    if (objective.type === 'dock') { h.place(pilot, objective.systemId, [0, 0, 0], {portId: objective.portId}); advanceMissionSystem(h.region, .5, missionDefinitions); continue; }
    if (objective.type === 'travel') { h.place(pilot, objective.systemId, objective.position); advanceMissionSystem(h.region, .5, missionDefinitions); continue; }
    if (!node.choices) {// a step that only waits
      const waiting = run.node;
      for (let half = 0; half < 400 && run.node === waiting; half++) advanceMissionSystem(h.region, .5, missionDefinitions);
      continue;
    }
    if (scene?.kind === 'landing') h.place(pilot, scene.systemId, [0, 0, 0], {portId: scene.portId});
    const wanted = path[path.indexOf(run.node) + 1];
    const choice = node.choices?.find((c) => c.next === wanted) ?? node.choices?.[0];
    if (!choice || !missionOrder(h.region, pilot, {action: 'choose', runId: run.id, runRevision: run.revision, choiceId: choice.id}, missionDefinitions)) throw Error('choose refused at ' + run.node + ': ' + state.notice);
  }
  if (run.node !== entryNode) throw new Error('did not reach ' + entryNode + ': ' + run.node);
  const node = run.definitionSnapshot.nodes[entryNode], objective = node.objective;
  const systemId = objective.systemId ?? node.at?.systemId ?? definition.contact.systemId;
  const gate = arrival(h.region, systemId, null), toCentre = Math.atan2(-gate.x, -gate.z);
  h.place(pilot, systemId, [gate.x, gate.y, gate.z], {yaw: toCentre, speed: gate.speed});
  Object.assign(pilot, {hull: pilot.maxHull, shield: pilot.maxShield, armor: pilot.maxArmor});
  return {run, path, entry: {systemId, nodeId: entryNode, objective: objective.type}};
}
