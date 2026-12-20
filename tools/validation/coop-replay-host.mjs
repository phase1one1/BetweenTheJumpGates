// Staging host for coop-replay-edge.mjs: docks every pilot at 'station' and records a completed ch1-firing-line run for the first pilot.
import {serveStaging} from './lib/host.mjs';
const {missionDefinitions} = await import('../../content/missions/index.mjs');
await serveStaging({
  commands: {
    fixture(cmd, h) {
      const first = h.pilotOf();
      for (const w of h.region.values()) for (const p of w.pilots.values()) Object.assign(p, {docked: true, portId: 'station'});
      const d = missionDefinitions.find((x) => x.id === 'ch1-firing-line');
      h.region.missionGraph.runs.push({id: 'coop-fixture', definitionId: d.id, definitionVersion: d.version, definitionSnapshot: structuredClone(d), title: d.title,
        stage: 'success', members: [{id: first.legalId, paid: true}], history: []});
      h.region.missionGraph.resolved = [...new Set([...(h.region.missionGraph.resolved ?? []), d.id])];
      return 'fixture';
    },
    where(cmd, h) {
      return [...h.region.values()].flatMap((w) => [...w.pilots.values()].map((p) => w.systemId + ':' + p.name)).join(',');
    },
  },
  view: (h) => ({}),
});
