// Staging host for compact-panel-edge.mjs: sets the joined pilot's real compact state (account.patrons), nothing else.
import {serveStaging} from './lib/host.mjs';
await serveStaging({
  commands: {
    hold(cmd, h) { const p = h.pilotOf(); p.account.patrons = cmd.permit === 'haven' ? {haven: true} : {compact: cmd.permit}; return 'held ' + cmd.permit; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {compact: p.account.patrons?.compact, docked: p.docked}; },
});
