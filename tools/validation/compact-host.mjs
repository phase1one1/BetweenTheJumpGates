// Staging host for compact-conversation-edge.mjs (runs under Linux Node in WSL, started by startStagingHost). Args: <port> <staticRoot> <address> <controlDir>.
// Staging only: the pilot is placed at a berth and the world is set to "chapter 2 played" (resolved missions, year 2260, zone access and
// the pull a pilot would have earned). The compact scenes, offers, settlement and result are the real shipped ones.
import {serveStaging} from './lib/host.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
await serveStaging({
  commands: {
    status() {return 'ok';},
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    // The pilot is in flight a little way out from a berth.
    near(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z-(cmd.range??1200)],{yaw:0});return 'placed';},
    chapter(cmd, h) {
      const graph=h.region.missionGraph,pilot=h.pilotOf();
      for(const id of cmd.resolved??[]){if(!graph.resolved.includes(id))graph.resolved.push(id);if(!graph.completed.includes(id))graph.completed.push(id);}
      if(cmd.year)graph.year=cmd.year;
      const access=(pilot.account.consequences??={}).access??={};
      for(const zone of cmd.zones??[])(access.epsilon??=[]).includes(zone)||access.epsilon.push(zone);
      if(cmd.pull)pilot.account.pull={...cmd.pull};
      if(cmd.patrons)Object.assign(pilot.account.patrons??={},cmd.patrons);
      graph.worldRevision++;graph.revision++;
      return 'staged';
    },
  },
  view: h => {
    const p=h.pilotOf(),graph=h.region.missionGraph,run=graph?.runs?.findLast(entry=>entry.stage==='active');
    return p&&{docked:p.docked,portId:p.portId,active:run?.definitionId??null,patrons:p.account.patrons??null,pull:p.account.pull??null,year:graph?.year,credits:p.account.credits,result:p.account.missionResult?.compact?.title??p.account.missionResult?.title??null,
      completedRuns:(graph?.runs??[]).filter(entry=>entry.stage!=='active').length};
  },
});
