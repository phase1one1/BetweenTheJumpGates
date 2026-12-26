// Staging host for the chapter checks (tools/validation/chapterN-edge.mjs), under Linux Node in WSL, started by startStagingHost.
// Args: <port> <staticRoot> <address> <controlDir>.
// The missions, offers, venues, scenes, settlement and reward record are the real shipped ones; nothing is redefined. Staging only:
// it moves the pilot (dock, near), loads cargo a player would have bought (give), and completes the current fight node by putting the
// ward at its destination with the pilot beside it (finish). The fights themselves are flown in the sim sweeps
// (mission-combat-autoplay.test.mjs) with the bot and the human model.
import {serveStaging} from './lib/host.mjs';
import {findMissionEntities,wardGateHop} from '../../packages/sim/mission-scenarios.mjs';
import {leafObjectives} from '../../packages/sim/mission-detection.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {definitions,landWard,prepare} from '../../packages/sim/mission-autoplay-support.mjs';

const site=(h,systemId,siteId)=>h.region.get(systemId).sites.find(entry=>entry.id===siteId);
const active=h=>h.region.missionGraph?.runs?.find(run=>run.stage==='active');
await serveStaging({
  commands: {
    status() {return 'ok';},
    // Dock the pilot at a berth (a place the player already reached).
    dock(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    // Place the pilot in flight a little way out from a berth, so the check flies the last stretch and docks through the real controls.
    near(cmd, h) {const s=site(h,cmd.systemId,cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z-(cmd.range??1200)],{yaw:0});return 'placed';},
    // Place the pilot in flight at a point (a rendezvous the player flew to).
    point(cmd, h) {h.place(h.pilotOf(),cmd.systemId,cmd.position,{yaw:Math.PI});return 'placed';},
    // Where a system's gate stands (a check flies to it).
    gateOf(cmd, h) {const {x,y,z}=h.region.get(cmd.systemId).gate;return {x,y,z};},
    // Any docked scene of any mission: meet the mission's requirements, accept it through the real order, then move the run to the node and
    // dock the pilot there. The server projects the scene and takes the answer as usual. An earlier active run is dropped first, unless cmd.keep.
    scene(cmd, h) {
      const definition=definitions.find(entry=>entry.id===cmd.missionId),node=definition?.nodes[cmd.node],pilot=h.pilotOf();
      // A scene without `at` opens on landing: the berth is the one that the docking before it names.
      const at=node?.at??Object.values(definition?.nodes??{}).find(entry=>entry.onSuccess===cmd.node&&entry.objective?.type==='dock')?.objective;
      if(!node||!at)throw Error('no docked scene '+cmd.missionId+'/'+cmd.node);
      const graph=prepare(h.region,definition,pilot);
      graph.year=definition.requirements?.minYear??2258;// scenes may be staged out of story order
      Object.assign(graph.flags,cmd.flags);// earlier answers a gated voice looks at
      if(!cmd.keep){graph.runs=graph.runs.filter(run=>run.stage!=='active');delete pilot.account.missionCargo;}// the dropped run's shipment goes with it
      graph.resolved=graph.resolved.filter(id=>id!==definition.id);graph.completed=graph.completed.filter(id=>id!==definition.id);
      const offer=definition.contact,from=site(h,offer.systemId,offer.portId);
      h.place(pilot,offer.systemId,[from.x,from.y,from.z],{portId:offer.portId});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},definitions))throw Error(String(h.region.missionGraph.notice));
      const run=h.region.missionGraph.runs.find(entry=>entry.stage==='active'&&entry.definitionSnapshot.id===definition.id);
      if(run.node!==cmd.node){run.node=cmd.node;run.history.push({node:cmd.node,at:0});run.revision++;graph.revision++;}
      const berth=site(h,at.systemId,at.portId);
      h.place(pilot,at.systemId,[berth.x,berth.y,berth.z],{portId:at.portId});
      return run.node;
    },
    // Commodity cargo a player would have mined or bought (supply objectives).
    give(cmd, h) {const a=h.pilotOf().account;(a.commodityCargo??={})[cmd.commodityId]=(a.commodityCargo[cmd.commodityId]??0)+cmd.quantity;return 'given';},
    // Stage a completed local waypoint or fight. Ward and destroy objectives keep their normal completion rules.
    finish(cmd, h) {
      const run=active(h);if(!run)throw Error('no active run');
      const node=run.definitionSnapshot.nodes[run.node],pilot=h.pilotOf();
      for(const item of leafObjectives(node.objective)){
        if(item.type==='travel')h.place(pilot,item.systemId,item.position,{yaw:Math.PI});
        if(item.type==='wait'&&item.position){h.place(pilot,item.systemId,item.position,{yaw:Math.PI});run.holdSeconds=item.seconds;}// the place held for as long as it asks
        if(item.type==='escort'){
          for(const ship of findMissionEntities(h.region,run,item.group)){
            landWard(ship,item.destination);
            // This command stages an already completed fight. ward-gate-crossing.test exercises the physical jump.
            if(wardGateHop(run.definitionSnapshot,run.node,item))ship.missionGateDone=true;
          }
          h.place(pilot,item.systemId,[item.destination[0]+60,item.destination[1],item.destination[2]],{yaw:0});
        }
        if(['destroy','down'].includes(item.type))for(const ship of findMissionEntities(h.region,run,item.group)){ship.hull=0;ship.destroyed=true;}
        if(item.type==='disable')for(const ship of findMissionEntities(h.region,run,item.group))Object.assign(ship,{disabled:true,hull:Math.max(1,ship.maxHull*.08),shield:0,boardingState:'disabled'});
        // A step that waits for a shown count (mission-counter.mjs): the count as a pilot who held on would have it.
        const counted=(item.until?.any??[item.until]).find(test=>test?.counter)?.counter;
        if(counted&&run.counters?.[counted.id]){run.counters[counted.id].value=counted.atLeast;run.elapsed=Math.max(run.elapsed,item.seconds??0);}
      }
      return run.node;
    },
    // The earlier chapter as already played (chapterN-edge.mjs starts at chapter N): its missions resolved and completed, the year it
    // ends in, and the zone access it granted. Pull comes from choices made by the check unless a downstream route needs a seeded lead.
    chapter(cmd, h) {
      const graph=h.region.missionGraph;
      for(const id of cmd.resolved??[]){if(!graph.resolved.includes(id))graph.resolved.push(id);if(!graph.completed.includes(id))graph.completed.push(id);}
      if(cmd.year)graph.year=cmd.year;
      if(cmd.flags)Object.assign(graph.flags??={},cmd.flags);
      const consequences=h.pilotOf().account.consequences??={};const access=consequences.access??={};
      for(const zone of cmd.zones??[])(access.epsilon??=[]).includes(zone)||access.epsilon.push(zone);
      if(cmd.pull)Object.assign(h.pilotOf().account.pull??={},cmd.pull);
      // The patron the pilot signed in an earlier chapter ({compact:'vorlon'}); a later chapter's route scenes read it.
      if(cmd.patrons)Object.assign(h.pilotOf().account.patrons??={},cmd.patrons);
      graph.worldRevision++;graph.revision++;
      return 'chapter staged';
    },
  },
  view: h => {
    const p=h.pilotOf(),run=active(h),graph=h.region.missionGraph;
    return p&&{docked:p.docked,portId:p.portId,node:run?.node??null,mission:run?.definitionId??null,year:graph?.year,flags:Object.fromEntries(Object.entries(graph?.flags??{}).filter(([k])=>/^(ch\d|side|canon)\./.test(k))),
      pull:p.account.pull??null,result:p.account.missionResult??null,access:p.account.consequences?.access??null,patrons:p.account.patrons??null};
  },
});
